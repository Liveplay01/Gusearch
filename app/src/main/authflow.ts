// chrome.identity.launchWebAuthFlow, which Electron does not have. Claude for Chrome keeps its access token in memory
// only and signs in again through this after every start; without it, it was signed out each time.
import { BrowserWindow, type Event, type Session } from 'electron'

export type AuthFlow = { url?: string; interactive?: boolean; abortOnLoadForNonInteractive?: boolean; timeoutMsForNonInteractive?: number }

/**
 * Loads the sign-in page with the cookies of `ses` and resolves with the address it redirects to under `back`.
 * The window stays hidden unless the flow is interactive. Error messages are Chrome's own: extensions read them.
 */
export function webAuthFlow(ses: Session, back: string, o: AuthFlow, opened: (wcId: number) => void = () => {}): Promise<string> {
  const url = String(o.url ?? '')
  if (!/^https?:\/\//i.test(url)) return Promise.reject(new Error('Authorization page could not be loaded.'))
  return new Promise((resolve, reject) => {
    const win = new BrowserWindow({ show: false, width: 500, height: 700, autoHideMenuBar: true, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false } })
    win.setMenu(null)
    const wc = win.webContents
    opened(wc.id)
    wc.setWindowOpenHandler(() => ({ action: 'deny' }))
    let timer: NodeJS.Timeout | undefined
    let done = false
    const end = (result: string | Error): void => {
      if (done) return
      done = true
      clearTimeout(timer)
      if (typeof result === 'string') resolve(result); else reject(result)
      if (!win.isDestroyed()) win.destroy()
    }
    const watch = (e: Event, to: string): void => {
      if (!to.startsWith(back)) return
      e.preventDefault() // the address does not exist; it only carries the answer
      end(to)
    }
    wc.on('will-redirect', (e, to) => watch(e, to))
    wc.on('will-navigate', (e, to) => watch(e, to))
    wc.on('did-fail-load', (_e, code, _d, _u, main) => { if (main && code !== -3) end(new Error('Authorization page could not be loaded.')) })
    win.on('closed', () => end(new Error('The user did not approve access.')))
    wc.on('did-finish-load', () => {
      if (o.interactive) win.show()
      else if (o.abortOnLoadForNonInteractive !== false) end(new Error('User interaction required.'))
    })
    if (!o.interactive) timer = setTimeout(() => end(new Error('User interaction required.')), Math.min(Math.max(o.timeoutMsForNonInteractive ?? 30_000, 1000), 60_000))
    void wc.loadURL(url).catch(() => {}) // did-fail-load answers; a prevented redirect rejects here too
  })
}
