// Context menus drawn by the shell instead of Windows. Every `Menu.popup()` in the app goes through here: the template is
// flattened into plain data, the shell view is raised over the page and draws it (ui/menu.ts), and the pick comes back as an id.
import { BaseWindow, Menu, webContents, screen, type MenuItem, type WebContents, type WebContentsView } from 'electron'
import type { MenuNode } from '../shared/types.ts'

export type MenuHost = {
  win: BaseWindow
  ui: WebContentsView
  /** Puts the shell view above the page so it can draw and catch the mouse. */
  raise: () => void
  /** Back to normal stacking; the page gets its focus back. */
  lower: () => void
}

type Pending = { items: Map<number, MenuItem>; focus: WebContents | undefined; done: (() => void) | undefined }
let pending: Pending | null = null
let host: (() => MenuHost | null) | null = null

const ACCEL: Record<string, string> = { commandorcontrol: 'Strg', cmdorctrl: 'Strg', control: 'Strg', ctrl: 'Strg', shift: 'Umschalt', alt: 'Alt', option: 'Alt', delete: 'Entf', return: 'Enter', escape: 'Esc', plus: '+', space: 'Leertaste' }
const accelLabel = (a: string): string => a.split('+').map((p) => ACCEL[p.toLowerCase()] ?? p).join('+')

function flatten(items: readonly MenuItem[], into: Map<number, MenuItem>): MenuNode[] {
  const out: MenuNode[] = []
  for (const it of items) {
    if (!it.visible) continue
    if (it.type === 'separator') { if (out.length && out[out.length - 1]!.type !== 'separator') out.push({ id: 0, type: 'separator', label: '', enabled: false, checked: false }); continue }
    const id = into.size + 1
    into.set(id, it)
    const sub = it.submenu ? flatten(it.submenu.items, into) : undefined
    const tile = it.id?.startsWith('tile:') ? it.id.slice(5) : ''
    out.push({
      ...(tile ? { tile, sub: it.sublabel } : {}),
      id, type: sub ? 'submenu' : it.type === 'radio' || it.type === 'checkbox' ? it.type : 'normal',
      label: it.label.replace(/&(&)|&(?=\S)/g, '$1'), enabled: it.enabled && (!sub || sub.length > 0), checked: it.checked,
      ...(it.accelerator && !sub ? { accel: accelLabel(String(it.accelerator)) } : {}),
      ...(sub ? { submenu: sub } : {}),
    })
  }
  while (out.length && out[out.length - 1]!.type === 'separator') out.pop()
  return out
}

/** The shell answered: run the picked item (or nothing when null), then tell the opener the menu is closed. */
export function menuPicked(id: number | null): void {
  const p = pending
  if (!p) return
  pending = null
  const lower = () => { if (!pending && !asks.size) host?.()?.lower() } // a question or a newer menu keeps the shell on top
  if (id === null) setTimeout(lower, 120) // dismissed: the menu fades out first (--dur-exit)
  else lower()
  const item = id === null ? undefined : p.items.get(id)
  // Role items (copy, paste ...) act on the page that had focus before the shell took it.
  if (item?.enabled) (item.click as unknown as (e: unknown, w: undefined, wc: WebContents | undefined) => void)({}, undefined, p.focus)
  p.done?.()
}

type AskOptions = { message: string; detail?: string; type?: string; buttons?: string[]; defaultId?: number; cancelId?: number; title?: string; noLink?: boolean }
const asks = new Map<number, (response: number) => void>()
let askSeq = 0

/** A question drawn by the shell (ui/ask.ts) instead of a Windows message box. Same options and answer as dialog.showMessageBox. */
export function askBox(o: AskOptions): Promise<{ response: number }> {
  const h = host?.()
  const buttons = o.buttons?.length ? o.buttons : ['OK']
  const cancelId = o.cancelId ?? 0
  if (!h || h.ui.webContents.isDestroyed()) return Promise.resolve({ response: cancelId })
  menuPicked(null)
  const id = ++askSeq
  return new Promise((resolve) => {
    const gone = (): void => { if (asks.delete(id)) resolve({ response: cancelId }) } // the window closed under the question
    asks.set(id, (response) => { h.ui.webContents.removeListener('destroyed', gone); resolve({ response }) })
    h.ui.webContents.once('destroyed', gone)
    h.raise()
    h.ui.webContents.send('ask:show', { id, message: o.message, detail: o.detail ?? '', buttons, defaultId: o.defaultId ?? 0, cancelId })
  })
}

export function askPicked(id: number, response: number): void {
  const done = asks.get(id)
  if (!done) return
  asks.delete(id)
  if (!asks.size) host?.()?.lower()
  done(response)
}

/** Call once at start. `getHost` returns the main window's shell, or null for windows that keep the native menu. */
export function installMenus(getHost: () => MenuHost | null): void {
  host = getHost
  const proto = Menu.prototype as unknown as { popup: (this: Menu, o?: Electron.PopupOptions) => void }
  const native = proto.popup
  proto.popup = function (this: Menu, o: Electron.PopupOptions = {}): void {
    const h = getHost()
    const target = o.window ?? BaseWindow.getAllWindows().find((w) => w.isFocused())
    if (!h || h.ui.webContents.isDestroyed() || (target && target !== h.win)) return native.call(this, o)
    menuPicked(null) // a menu that is still open gives way to this one
    const items = new Map<number, MenuItem>()
    const nodes = flatten(this.items, items)
    if (!nodes.length) { o.callback?.(); return }
    pending = { items, focus: webContents.getFocusedWebContents() ?? undefined, done: o.callback }
    const c = h.win.getContentBounds()
    const cur = screen.getCursorScreenPoint()
    const z = h.ui.webContents.getZoomFactor() || 1
    h.raise()
    h.ui.webContents.send('menu:show', { x: (o.x ?? cur.x - c.x) / z, y: (o.y ?? cur.y - c.y) / z, items: nodes })
  }
}
