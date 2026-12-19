// Downloads go to the Downloads folder (or the folder from config) without a dialog, unless downloads.ask is on. Nothing is opened automatically.
import { app, BaseWindow, type DownloadItem, type Session } from 'electron'
import { existsSync, mkdirSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { Toast } from '../shared/types.ts'
import { safeName } from '../core/filename.ts'
import { taskbarProgress } from '../core/progress.ts'
import { kindFolder } from '../core/downloadsort.ts'

export function uniquePath(dir: string, name: string): string {
  const ext = extname(name)
  const stem = basename(name, ext)
  let p = join(dir, name)
  for (let i = 1; existsSync(p); i++) p = join(dir, `${stem} (${i})${ext}`)
  return p
}

// Running downloads by toast id, so the toast's pause button can reach them.
const running = new Map<string, { item: DownloadItem; push: () => void }>()
let n = 0 // one count for every session: the shell keys its download list by id

// Pauses a running download or resumes a paused one. Returns the new state (true = paused), or undefined when nothing can change.
export function togglePause(id: string): boolean | undefined {
  const r = running.get(id)
  if (!r || r.item.getState() !== 'progressing') return undefined
  if (r.item.isPaused()) { if (!r.item.canResume()) return undefined; r.item.resume(); r.push(); return false }
  r.item.pause()
  r.push()
  return true
}

export function cancelDownload(id: string): void { running.get(id)?.item.cancel() }
export const runningDownloads = (): number => running.size

// The same progress on the taskbar icon of every window: it shows while Gusearch is minimised.
function taskbar(): void {
  const p = taskbarProgress([...running.values()].map(({ item }) => ({ got: item.getReceivedBytes(), total: item.getTotalBytes(), paused: item.isPaused() })))
  for (const w of BaseWindow.getAllWindows()) w.setProgressBar(p.value, { mode: p.mode })
}

export type Download = { name: string; path: string; ts: number; from?: { url: string; title: string } } // the page it was started on
export type DownloadOpts = { dir: () => string; ask: () => boolean; sort?: () => boolean; parent: () => BaseWindow | undefined; retry?: (id: string, run: () => void) => void }

// The configured folder when it exists or can be made, else the system's Downloads folder.
export function targetDir(configured: string): string {
  if (configured) {
    try { mkdirSync(configured, { recursive: true }); return configured } catch { /* unusable folder: fall back */ }
  }
  return app.getPath('downloads')
}

export { safeName }

export function setupDownloads(ses: Session, send: (t: Toast) => void, remember: (id: string, path: string) => void, record?: (d: Download) => void, opts?: DownloadOpts): void {
  ses.on('will-download', (_e, item: DownloadItem, wc) => {
    const page = wc && !wc.isDestroyed() ? wc.getURL() : ''
    // a private tab's session keeps nothing on disk: its page addresses must not end up there either
    const from = !ses.isPersistent() ? undefined : /^https?:/i.test(page) ? { url: page, title: wc!.getTitle() } : { url: item.getURL(), title: '' }
    const id = `dl${++n}`
    const base = targetDir(opts?.dir() ?? '')
    const fileName = safeName(item.getFilename())
    let dir = base
    if (opts?.sort?.() && !opts.ask()) { // sorted by kind: Bilder, Dokumente … inside the target folder
      try { dir = join(base, kindFolder(fileName)); mkdirSync(dir, { recursive: true }) } catch { dir = base }
    }
    const suggested = uniquePath(dir, fileName)
    if (opts?.ask()) item.setSaveDialogOptions({ defaultPath: suggested, title: 'Download speichern' }) // no save path set: the engine shows its dialog
    else item.setSavePath(suggested)
    let name = basename(suggested)
    const progress = () => item.getTotalBytes() > 0 ? item.getReceivedBytes() / item.getTotalBytes() : undefined
    const push = () => { taskbar(); send({ id, text: item.isPaused() ? `${name} (pausiert)` : name, progress: progress() ?? 0, pausable: true, cancellable: true, paused: item.isPaused(), speed: item.isPaused() ? undefined : item.getCurrentBytesPerSecond() }) }
    running.set(id, { item, push })
    taskbar()
    send({ id, text: name, progress: 0, pausable: true, cancellable: true })
    item.on('updated', () => { name = basename(item.getSavePath() || suggested); push() })
    item.once('done', (_ev, state) => {
      running.delete(id)
      taskbar()
      const target = item.getSavePath() || suggested
      name = basename(target)
      if (state === 'completed') { remember(id, target); record?.({ name, path: target, ts: Date.now(), from }); send({ id, text: name, done: true, ok: true }) }
      else if (state === 'cancelled') send({ id, text: `${name}: abgebrochen`, done: true, ok: false })
      else {
        const url = item.getURL()
        const again = opts?.retry && /^https?:/i.test(url)
        if (again) opts.retry!(id, () => ses.downloadURL(url))
        send({ id, text: `${name}: fehlgeschlagen`, done: true, ok: false, ...(again ? { open: 'Erneut versuchen' } : {}) })
      }
    })
  })
}
