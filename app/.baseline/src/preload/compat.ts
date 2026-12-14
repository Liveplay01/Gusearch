// Registered as a frame preload on every session: two answers Chromium gets wrong that only the page's own world can fix.
import { contextBridge, ipcRenderer } from 'electron'
import { signInUa } from '../core/signin.ts'

// A sign-in popup is already loading before the app can swap its user agent. Tabs get the native swap and are left alone.
if (signInUa(location.href, navigator.userAgent)) { // only asks whether this is the sign-in host
  contextBridge.executeInMainWorld({
    func: (ua: string) => { if (navigator.userAgent !== ua) Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ua, configurable: true }) },
    args: [ipcRenderer.sendSync('signin:ua') as string],
  })
}

// Electron can only say yes or no to "may this site notify", so "not asked yet" reads as "denied" and the site never asks.
contextBridge.executeInMainWorld({
  func: (undecided: () => boolean) => {
    if (typeof Notification === 'undefined') return
    const native = Object.getOwnPropertyDescriptor(Notification, 'permission')!.get!
    Object.defineProperty(Notification, 'permission', { get: () => { const p = native.call(Notification); return p === 'denied' && undecided() ? 'default' : p }, configurable: true })
    const state = Object.getOwnPropertyDescriptor(PermissionStatus.prototype, 'state')!.get!
    const query = Permissions.prototype.query
    Permissions.prototype.query = async function (this: Permissions, d: PermissionDescriptor) {
      const s: PermissionStatus = await query.call(this, d)
      if (d.name === 'notifications') Object.defineProperty(s, 'state', { get: () => { const v = state.call(s); return v === 'denied' && undecided() ? 'prompt' : v }, configurable: true })
      return s
    }
  },
  args: [() => ipcRenderer.sendSync('notify:undecided') === true], // asked only when a page reads the value
})

// Extension popups have no title bar: the top strip, where nothing can be clicked, drags the window (main/extensions.ts).
if (location.protocol === 'chrome-extension:') {
  const CONTROL = 'a, button, input, select, textarea, label, summary, [role=button], [role=tab], [role=menuitem], [contenteditable], [tabindex]:not([tabindex="-1"])'
  addEventListener('pointerdown', (e) => {
    const t = e.composedPath()[0]
    if (!e.isTrusted || e.button !== 0 || e.clientY > 56 || !(t instanceof Element) || t.closest(CONTROL)) return
    const send = (phase: string) => ipcRenderer.send('popup:drag', phase) // main reads the cursor itself
    const move = () => send('move')
    const up = () => { removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); send('end') }
    t.setPointerCapture(e.pointerId)
    send('start')
    addEventListener('pointermove', move, true)
    addEventListener('pointerup', up, true)
  }, true)
}
