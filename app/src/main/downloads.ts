// Downloads go to the Downloads folder (or the folder from config) without a dialog, unless downloads.ask is on. Nothing is opened automatically.
import { app, type BaseWindow, type DownloadItem, type Session } from 'electron'
import { existsSync, mkdirSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { Toast } from '../shared/types.ts'

export function uniquePath(dir: string, name: string): string {
  const ext = extname(name)
  const stem = basename(name, ext)
  let p = join(dir, name)
  for (let i = 1; existsSync(p); i++) p = join(dir, `${stem} (${i})${ext}`)
  return p
}

// Running downloads by toast id, so the toast's pause button can reach them.
const running = new Map<string, { item: DownloadItem; push: () => void }>()

// Pauses a running download or resumes a paused one. Returns the new state (true = paused), or undefined when nothing can change.
export function togglePause(id: string): boolean | undefined {
  const r = running.get(id)
  if (!r || r.item.getState() !== 'progressing') return undefined
  if (r.item.isPaused()) { if (!r.item.canResume()) return undefined; r.item.resume(); r.push(); return false }
  r.item.pause()
  r.push()
  return true
}

export type Download = { name: string; path: string; ts: number }
export type DownloadOpts = { dir: () => string; ask: () => boolean; parent: () => BaseWindow | undefined }

// The configured folder when it exists or can be made, else the system's Downloads folder.
export function targetDir(configured: string): string {
  if (configured) {
    try { mkdirSync(configured, { recursive: true }); return configured } catch { /* unusable folder: fall back */ }
  }
  return app.getPath('downloads')
}

// A name from a server is untrusted: no path, no reserved characters, no trailing dots or spaces.
export function safeName(raw: string): string {
  const n = basename(raw).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '')
  return n || 'download'
}

export function setupDownloads(ses: Session, send: (t: Toast) => void, remember: (id: string, path: string) => void, record?: (d: Download) => void, opts?: DownloadOpts): void {
  let n = 0
  ses.on('will-download', (_e, item: DownloadItem) => {
    const id = `dl${++n}`
    const dir = targetDir(opts?.dir() ?? '')
    const suggested = uniquePath(dir, safeName(item.getFilename()))
    if (opts?.ask()) item.setSaveDialogOptions({ defaultPath: suggested, title: 'Download speichern' }) // no save path set: the engine shows its dialog
    else item.setSavePath(suggested)
    let name = basename(suggested)
    const progress = () => item.getTotalBytes() > 0 ? item.getReceivedBytes() / item.getTotalBytes() : undefined
    const push = () => send({ id, text: item.isPaused() ? `${name} (pausiert)` : name, progress: progress() ?? 0, pausable: true, paused: item.isPaused() })
    running.set(id, { item, push })
    send({ id, text: name, progress: 0, pausable: true })
    item.on('updated', () => { name = basename(item.getSavePath() || suggested); push() })
    item.once('done', (_ev, state) => {
      running.delete(id)
      const target = item.getSavePath() || suggested
      name = basename(target)
      if (state === 'completed') { remember(id, target); record?.({ name, path: target, ts: Date.now() }); send({ id, text: name, done: true, ok: true }) }
      else if (state === 'cancelled') send({ id, text: `${name}: abgebrochen`, done: true, ok: false })
      else send({ id, text: `${name}: fehlgeschlagen`, done: true, ok: false })
    })
  })
}
