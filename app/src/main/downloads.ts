// Downloads go to the Downloads folder without a dialog. Nothing is opened automatically.
import { app, type DownloadItem, type Session } from 'electron'
import { existsSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { Toast } from '../shared/types.ts'

function uniquePath(dir: string, name: string): string {
  const ext = extname(name)
  const stem = basename(name, ext)
  let p = join(dir, name)
  for (let i = 1; existsSync(p); i++) p = join(dir, `${stem} (${i})${ext}`)
  return p
}

export function setupDownloads(ses: Session, send: (t: Toast) => void, remember: (id: string, path: string) => void): void {
  let n = 0
  ses.on('will-download', (_e, item: DownloadItem) => {
    const id = `dl${++n}`
    const target = uniquePath(app.getPath('downloads'), basename(item.getFilename()) || 'download')
    item.setSavePath(target)
    const name = basename(target)
    const progress = () => item.getTotalBytes() > 0 ? item.getReceivedBytes() / item.getTotalBytes() : undefined
    send({ id, text: name, progress: 0 })
    item.on('updated', () => send({ id, text: name, progress: progress() }))
    item.once('done', (_ev, state) => {
      if (state === 'completed') { remember(id, target); send({ id, text: name, done: true, ok: true }) }
      else send({ id, text: `${name}: abgebrochen`, done: true, ok: false })
    })
  })
}
