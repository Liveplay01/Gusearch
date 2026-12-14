// The page of a note tab. It exists so Claude for Chrome can work on notes: extensions only see real web pages. It is
// answered here, inside the app, for this one view: nothing listens on a port and nothing goes to the network.
import { WebContentsView, type Session } from 'electron'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { NOTE_PAGE } from '../core/address.ts'

let html: string | undefined // the whole page in one file (build.mjs)

export function makeNotePage(ses: Session, id: string): WebContentsView {
  const view = new WebContentsView({ webPreferences: { session: ses, preload: join(__dirname, 'note-preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false } })
  void load(view, NOTE_PAGE + encodeURIComponent(id)).catch((e) => console.warn('note page:', e))
  return view
}

async function load(view: WebContentsView, url: string): Promise<void> {
  const wc = view.webContents
  await wc.loadURL('about:blank')
  html ??= readFileSync(join(__dirname, 'ui', 'note.html'), 'utf8')
  const body = Buffer.from(html).toString('base64')
  const answer = (_e: unknown, method: string, p: { requestId: string }): void => {
    if (method === 'Fetch.requestPaused') void wc.debugger.sendCommand('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'text/html; charset=utf-8' }], body }).catch(() => {})
  }
  // The debugger is let go right after: Claude attaches its own to this page.
  wc.debugger.attach('1.3')
  wc.debugger.on('message', answer)
  try {
    await wc.debugger.sendCommand('Fetch.enable', { patterns: [{ urlPattern: `${NOTE_PAGE}*`, resourceType: 'Document' }] })
    await wc.loadURL(url)
    wc.navigationHistory.clear()
  } finally {
    wc.debugger.off('message', answer)
    if (wc.debugger.isAttached()) wc.debugger.detach()
  }
}
