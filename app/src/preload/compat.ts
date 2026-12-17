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

// Electron can only say yes or no to "may this site notify / use the camera / see the location", so "not asked yet" reads as
// "denied" and the site never asks.
contextBridge.executeInMainWorld({
  func: (undecided: (name: string) => boolean) => {
    if (typeof Notification !== 'undefined') {
      const native = Object.getOwnPropertyDescriptor(Notification, 'permission')!.get!
      Object.defineProperty(Notification, 'permission', { get: () => { const p = native.call(Notification); return p === 'denied' && undecided('notifications') ? 'default' : p }, configurable: true })
    }
    if (typeof PermissionStatus === 'undefined') return
    const state = Object.getOwnPropertyDescriptor(PermissionStatus.prototype, 'state')!.get!
    const query = Permissions.prototype.query
    Permissions.prototype.query = async function (this: Permissions, d: PermissionDescriptor) {
      const s: PermissionStatus = await query.call(this, d)
      const name: string = d.name
      if (['notifications', 'geolocation', 'camera', 'microphone'].includes(name)) Object.defineProperty(s, 'state', { get: () => { const v = state.call(s); return v === 'denied' && undecided(name) ? 'prompt' : v }, configurable: true })
      return s
    }
  },
  args: [(name: string) => ipcRenderer.sendSync('perm:undecided', name) === true], // asked only when a page reads the value
})

// Saving into a file: the engine answers "denied" at once, so each way of writing first waits for the person's answer.
contextBridge.executeInMainWorld({
  func: (ask: () => Promise<boolean>) => {
    if (typeof FileSystemHandle === 'undefined') return
    type Method = (this: unknown, ...a: any[]) => Promise<any>
    const first = (proto: object, name: string, writes: (args: any[]) => boolean) => {
      const native = (proto as Record<string, Method>)[name]
      if (!native) return
      ;(proto as Record<string, Method>)[name] = async function (this: unknown, ...a: any[]) {
        if (writes(a)) await ask()
        return native.apply(this, a)
      }
    }
    const always = () => true, creating = (a: any[]) => !!a[1]?.create
    first(FileSystemHandle.prototype, 'requestPermission', (a) => a[0]?.mode === 'readwrite')
    first(FileSystemFileHandle.prototype, 'createWritable', always)
    first(FileSystemDirectoryHandle.prototype, 'getFileHandle', creating)
    first(FileSystemDirectoryHandle.prototype, 'getDirectoryHandle', creating)
    first(FileSystemDirectoryHandle.prototype, 'removeEntry', always)
    // "Not asked yet" must not read as "denied", or the page gives up without asking.
    const handle = FileSystemHandle.prototype as unknown as Record<string, Method>
    const query = handle.queryPermission!
    handle.queryPermission = async function (this: unknown, ...a: any[]) {
      const v = await query.apply(this, a)
      return v === 'denied' && a[0]?.mode === 'readwrite' ? 'prompt' : v
    }
  },
  args: [() => ipcRenderer.invoke('files:ask') as Promise<boolean>],
})

// Electron has no window.prompt(): it throws. The page waits, as in any browser, while the app asks (main.ts).
contextBridge.executeInMainWorld({
  func: (ask: (message: string, value: string) => string | null) => {
    window.prompt = (message?: string, value?: string) => ask(String(message ?? ''), String(value ?? ''))
  },
  args: [(message: string, value: string) => ipcRenderer.sendSync('page:prompt', message, value) as string | null],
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
