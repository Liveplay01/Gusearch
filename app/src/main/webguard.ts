// Everything the shell does for a page that the engine does not: header policy, screen-share picker, login dialog.
import { deriveAccent } from '../core/color.ts'
import { BaseWindow, Menu, WebContentsView, desktopCapturer, nativeTheme, type DesktopCapturerSource, type Session } from 'electron'
import { signInUa } from '../core/signin.ts'
import { isThirdParty } from '../core/urltools.ts'

type HeaderOpts = { engineUa: string; gpc: () => boolean; blockThirdPartyCookies: (top: string) => boolean }

// One listener per session (Electron keeps only one per event; the blocker owns onBeforeRequest and onHeadersReceived).
export function setupHeaders(s: Session, o: HeaderOpts): void {
  s.webRequest.onBeforeSendHeaders({ urls: ['http://*/*', 'https://*/*'] }, (d, cb) => {
    const h = d.requestHeaders
    const ua = signInUa(d.url, o.engineUa)
    if (ua) h['User-Agent'] = ua
    if (o.gpc()) h['Sec-GPC'] = '1' // Global Privacy Control: a legal opt-out signal in several jurisdictions
    // No cookies to a site other than the one in the address bar. Top-level navigations always carry theirs, so logins and redirects keep working.
    // Not for sites of the same owner (urltools.ts), nor where the blocker is switched off for the page.
    if (d.resourceType !== 'mainFrame' && h.Cookie) {
      const top = d.webContents && !d.webContents.isDestroyed() ? d.webContents.getURL() : ''
      if (top && isThirdParty(d.url, top) && o.blockThirdPartyCookies(top)) delete h.Cookie
    }
    cb({ requestHeaders: h })
  })
}

// getDisplayMedia needs an answer from the host app: a plain menu of screens and windows, the chosen one is shared.
export function setupScreenShare(s: Session): void {
  s.setDisplayMediaRequestHandler((request, callback) => {
    void desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } }).then((sources: DesktopCapturerSource[]) => {
      if (!sources.length) return callback({})
      let chosen = false
      const pick = (src: DesktopCapturerSource) => {
        chosen = true
        callback({ video: src, ...(request.audioRequested && process.platform === 'win32' ? { audio: 'loopback' as const } : {}) })
      }
      const screens = sources.filter((x) => x.id.startsWith('screen:'))
      const windows = sources.filter((x) => !x.id.startsWith('screen:'))
      const menu = Menu.buildFromTemplate([
        { label: 'Bildschirm oder Fenster teilen', enabled: false },
        { type: 'separator' },
        ...screens.map((x) => ({ label: x.name, click: () => pick(x) })),
        ...(windows.length ? [{ type: 'separator' as const }] : []),
        ...windows.slice(0, 20).map((x) => ({ label: x.name.length > 60 ? x.name.slice(0, 60) + '…' : x.name, click: () => pick(x) })),
      ])
      menu.popup({ callback: () => setTimeout(() => { if (!chosen) callback({}) }, 150) })
    }).catch(() => callback({}))
  }, { useSystemPicker: false })
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

// HTTP login (basic auth): a small window with two fields.
export function askCredentials(parent: BaseWindow, host: string, realm: string, isProxy: boolean, secure: boolean): Promise<{ username: string; password: string } | null> {
  return formWindow(parent, 'Anmeldung', 330, `<h1>${isProxy ? 'Proxy-Anmeldung' : 'Anmeldung erforderlich'}</h1>
<p>${esc(host)} verlangt Benutzername und Passwort${realm ? ` („${esc(realm)}“)` : ''}. ${secure ? '' : ' Die Verbindung ist nicht verschlüsselt.'}</p>
<label for="u">Benutzername</label><input id="u" name="u" autocomplete="off" autofocus>
<label for="p">Passwort</label><input id="p" name="p" type="password" autocomplete="off">
<div class="row"><a href="https://gus-auth.invalid/cancel">Abbrechen</a><button>Anmelden</button></div>`)
    .then((q) => q && { username: q.get('u') ?? '', password: q.get('p') ?? '' })
}

// window.prompt() of a page: one field. null = cancelled.
export function askText(parent: BaseWindow, heading: string, message: string, value: string, cancel: string): Promise<string | null> {
  return formWindow(parent, heading, 280, `<h1>${esc(heading)}</h1>
<p class="msg">${esc(message)}</p>
<input name="v" aria-label="${esc(heading)}" value="${esc(value)}" autocomplete="off" autofocus>
<div class="row"><a href="https://gus-auth.invalid/cancel">${esc(cancel)}</a><button>OK</button></div>`)
    .then((q) => q && (q.get('v') ?? ''))
}

/** The person's accent and corner shape for the dialogs below; main.ts keeps it current. */
export const formLook = { accent: '#E8651A', round: 1 }

// A small modal window with one form. The answer comes back as a navigation to a .invalid host, which is stopped before any request.
function formWindow(parent: BaseWindow, title: string, height: number, form: string): Promise<URLSearchParams | null> {
  return new Promise((resolve) => {
    const dark = nativeTheme.shouldUseDarkColors
    const [bg, fg, mut, line, field] = dark ? ['#17140f', '#ede8e0', '#9b948a', '#3a352e', '#221e18'] : ['#f6f6f7', '#1d1d1f', '#6b665e', '#d8d4cc', '#ffffff']
    const html = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action https://gus-auth.invalid">
<style>html{background:${bg};color:${fg};font:14px system-ui,sans-serif}body{margin:20px}h1{font-size:15px;margin:0 0 4px}p{margin:0 0 14px;color:${mut};font-size:12.5px;overflow-wrap:anywhere}
label{display:block;font-size:12px;color:${mut};margin:10px 0 4px}input{box-sizing:border-box;width:100%;padding:8px 10px;border:1px solid ${line};border-radius:${8 * formLook.round}px;background:${field};color:${fg};font:inherit}
input:focus{outline:2px solid ${formLook.accent};outline-offset:-1px}.row{display:flex;gap:8px;justify-content:flex-end;margin-top:18px}
button,a{font:inherit;padding:7px 14px;border-radius:${formLook.round < 1 ? 10 * formLook.round : 999}px;border:1px solid ${line};background:transparent;color:${fg};text-decoration:none;cursor:pointer;transition:transform .15s cubic-bezier(.22,1,.36,1),filter .15s}button{background:${formLook.accent};border-color:${formLook.accent};color:${deriveAccent(formLook.accent, dark).ink}}button:hover{filter:brightness(1.08)}button:active,a:active{transform:scale(.95)}input{transition:border-color .15s}
.msg{white-space:pre-wrap;max-height:88px;overflow:auto}
@keyframes in{from{opacity:0;transform:translateY(8px)}}form{animation:in .4s cubic-bezier(.22,1,.36,1)}@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}</style>
<form action="https://gus-auth.invalid/submit">${form}</form>`
    const w = new BaseWindow({ parent, modal: true, width: 400, height, resizable: false, minimizable: false, maximizable: false, fullscreenable: false, show: false, title, autoHideMenuBar: true, backgroundColor: bg })
    w.setMenuBarVisibility(false)
    const view = new WebContentsView({ webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false, partition: 'gusearch-auth' } })
    w.contentView.addChildView(view)
    const fit = () => { const [cw = 0, ch = 0] = w.getContentSize(); view.setBounds({ x: 0, y: 0, width: cw, height: ch }) }
    fit()
    w.on('resize', fit)
    let done = false
    const finish = (v: URLSearchParams | null) => {
      if (done) return
      done = true
      resolve(v)
      if (!w.isDestroyed()) w.close()
    }
    const wc = view.webContents
    wc.setWindowOpenHandler(() => ({ action: 'deny' }))
    wc.on('will-navigate', (e, url) => {
      e.preventDefault()
      if (url.startsWith('https://gus-auth.invalid/submit')) finish(new URL(url).searchParams)
      else if (url.startsWith('https://gus-auth.invalid/cancel')) finish(null)
    })
    wc.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'Escape') { e.preventDefault(); finish(null) } })
    w.on('closed', () => { finish(null); if (!wc.isDestroyed()) wc.close() }) // a BaseWindow does not take its view's page with it
    void wc.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).then(() => { if (!done) { w.show(); wc.focus(); void wc.executeJavaScript('document.querySelector("input").select()').catch(() => {}) } })
  })
}
