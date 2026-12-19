// Chrome extensions (Manifest V3) through electron-chrome-extensions. Installing is always a user click; updates only
// when the person asks, or switches automatic ones on. A switched-off extension is moved out of the loading folder.
// The libraries start only when there is an extension: they put a preload into every frame and service worker of the
// session, which every page would pay for without ever using it.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserWindow, ipcMain, Menu, screen, type BaseWindow, type Input, type MenuItem, type Session, type WebContents } from 'electron'
import { parseExtensionId } from '../core/extid.ts'
import { fitRect } from '../core/geometry.ts'
import { matches, parseAccel } from '../core/keys.ts'
import { SCROLLBAR_CSS } from '../core/scrollbar.ts'
import type { ElectronChromeExtensions } from 'electron-chrome-extensions'
import type { ExtDetails, ExtInfo } from '../shared/types.ts'

export type ExtHost = {
  window: () => BaseWindow
  /** Zoom of the shell: a toolbar button reports its place in zoomed pixels. */
  zoom: () => number
  createTab: (url: string, active: boolean) => WebContents
  selectTab: (wc: WebContents) => void
  removeTab: (wc: WebContents) => void
}

const library = () => require('electron-chrome-extensions') as typeof import('electron-chrome-extensions')
const store = () => require('electron-chrome-web-store') as typeof import('electron-chrome-web-store')

const ID = /^[a-p]{32}$/
// An extension window appears the way a popover does: from the button, quickly, without a bounce.
const POP_IN = `matchMedia('(prefers-reduced-motion: reduce)').matches || document.body?.animate(
  [{ opacity: 0, transform: 'translateY(-6px) scale(.97)', transformOrigin: 'top center' }, { opacity: 1, transform: 'none', transformOrigin: 'top center' }], { duration: 180, easing: 'cubic-bezier(.23,1,.32,1)' })`

type Manifest = {
  action?: unknown; browser_action?: unknown; permissions?: unknown; host_permissions?: unknown; homepage_url?: string
  options_page?: string; options_ui?: { page?: string }
  commands?: Record<string, { suggested_key?: string | Record<string, string>; description?: string }>
}
const suggested = (c: { suggested_key?: string | Record<string, string> }): string =>
  typeof c.suggested_key === 'string' ? c.suggested_key : c.suggested_key?.windows ?? c.suggested_key?.default ?? ''
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

export class Extensions {
  private api: ElectronChromeExtensions | undefined
  private tabs = new Map<WebContents, BaseWindow>() // remembered so a library started later knows the open tabs
  private selected: WebContents | undefined
  private popups = new Map<WebContents, { win: BrowserWindow; from?: { x: number; y: number }; moved: boolean }>()
  private dir: string
  private offDir: string
  private ses: Session
  private host: ExtHost

  constructor(ses: Session, profileDir: string, host: ExtHost) {
    this.ses = ses
    this.host = host
    this.dir = join(profileDir, 'extensions')
    this.offDir = join(profileDir, 'extensions-off')
    // Serves the toolbar icons. Always and now: a page only sees protocol handlers that existed when it loaded,
    // so registering it at the first install would leave the open window without icons.
    library().ElectronChromeExtensions.handleCRXProtocol(ses)
    ipcMain.on('popup:drag', (e, phase: unknown) => this.drag(e.sender, phase))
    if (existsSync(this.dir) && readdirSync(this.dir).length) this.start()
  }

  private start(): void {
    if (this.api) return
    const { ElectronChromeExtensions } = library()
    const { host } = this
    this.api = new ElectronChromeExtensions({
      session: this.ses,
      createTab: async (d) => [host.createTab(d.url ?? 'about:blank', d.active !== false), host.window() as never],
      selectTab: (wc: WebContents) => { if (!this.telling) host.selectTab(wc) },
      removeTab: host.removeTab,
      createWindow: async (d) => this.createWindow(d) as never,
    })
    this.api.on('browser-action-popup-created', (popup: unknown) => this.dress(popup as Popup))
    this.tell((api) => {
      for (const [wc, win] of this.tabs) api.addTab(wc, win as never)
      if (this.selected && !this.selected.isDestroyed()) api.selectTab(this.selected)
    })
  }

  // Telling the library about a tab must not switch tabs: it calls selectTab on its own for any tab added while it
  // knows no active one (the last active page was closed or put to sleep). Only an extension's request may switch.
  private telling = false
  private tell(say: (api: NonNullable<Extensions['api']>) => void): void {
    if (!this.api) return
    this.telling = true
    try { say(this.api) } finally { this.telling = false }
  }

  // chrome.windows.create: unlock prompts, pop-outs, pairing pages. A normal window the person can move and close.
  private createWindow(d: { url?: string | string[]; width?: number; height?: number; left?: number; top?: number; focused?: boolean }): BrowserWindow {
    const at = this.host.window().getBounds()
    const width = d.width ?? 420, height = d.height ?? 640
    const want = { x: d.left ?? Math.round(at.x + (at.width - width) / 2), y: d.top ?? Math.round(at.y + (at.height - height) / 2), width, height }
    const win = new BrowserWindow({
      ...fitRect(want, screen.getDisplayMatching(at).workArea), show: false, fullscreenable: false, autoHideMenuBar: true,
      webPreferences: { session: this.ses, sandbox: true, contextIsolation: true, nodeIntegration: false },
    })
    win.setMenu(null)
    const wc = win.webContents
    this.tell((api) => api.addTab(wc, win as never))
    wc.on('dom-ready', () => { void wc.insertCSS(SCROLLBAR_CSS, { cssOrigin: 'user' }).catch(() => {}) })
    win.once('ready-to-show', () => { if (d.focused === false) win.showInactive(); else win.show(); void wc.executeJavaScript(POP_IN).catch(() => {}) })
    const url = [d.url].flat()[0]
    if (url) void wc.loadURL(url).catch(() => {})
    return win
  }

  // The library's popup opens at a fixed place, may stick out of the screen and cannot be moved.
  private dress(popup: Popup): void {
    const win = popup.browserWindow
    if (!win || !popup.parent) return
    const k = this.host.zoom()
    const a = popup.anchorRect
    popup.anchorRect = { x: a.x * k, y: a.y * k, width: a.width * k, height: a.height * k }
    const [w = 0, h = 0] = popup.parent.getContentSize()
    const middle = popup.anchorRect.x + popup.anchorRect.width / 2
    const state = { win, moved: false } as { win: BrowserWindow; from?: { x: number; y: number }; moved: boolean }
    const wc = win.webContents
    this.popups.set(wc, state)
    wc.once('destroyed', () => this.popups.delete(wc))
    // Under its button (above one at the bottom), growing towards the middle of the window, and always on the screen.
    // The library's own sum is off in a window without a title bar.
    popup.updatePosition = () => {
      if (win.isDestroyed() || !popup.parent || popup.parent.isDestroyed()) return
      const at = popup.parent.getContentBounds(), r = popup.anchorRect, b = win.getBounds()
      const x = r.x + r.width / 2 < at.width / 2 ? at.x + r.x : at.x + r.x + r.width - b.width
      const y = r.y > at.height / 2 ? at.y + r.y - b.height - 5 : at.y + r.y + r.height + 5
      const next = fitRect(state.moved ? b : { ...b, x, y }, screen.getDisplayMatching(at).workArea)
      if (next.x !== b.x || next.y !== b.y || next.width !== b.width || next.height !== b.height) win.setBounds(next)
    }
    popup.on('resized', popup.updatePosition)
    win.setMovable(true)
    win.once('show', () => { void wc.executeJavaScript(POP_IN).catch(() => {}) })
    wc.on('dom-ready', () => { void wc.insertCSS(SCROLLBAR_CSS, { cssOrigin: 'user' }).catch(() => {}) })
    // The library shows a popup once Chromium reports its preferred size. That report does not always come, and the
    // popup then stays invisible: measure the page ourselves, again while the extension is still drawing itself.
    // shortcut: a popup smaller than 320x480 gets that much when the report never comes; measure its content if one looks empty.
    let measured = false
    wc.on('preferred-size-changed', () => { measured = true })
    wc.once('did-finish-load', () => {
      for (const [n, wait] of [250, 900, 2200].entries()) setTimeout(() => {
        if (measured || win.isDestroyed()) return
        void wc.executeJavaScript('[document.body.scrollWidth, document.body.scrollHeight]').then(([w, h]: number[]) => {
          if (measured || win.isDestroyed()) return
          const now = win.isVisible() ? win.getBounds() : { width: 360, height: 480 }
          popup.setSize({ width: Math.max(now.width, w ?? 0), height: Math.max(now.height, h ?? 0) })
          popup.updatePosition()
          if (n === 0 && !win.isVisible()) popup.show()
        }).catch(() => {})
      }, wait)
    })
  }

  // preload/compat.ts reports a drag on the header of a popup.
  private drag(wc: WebContents, phase: unknown): void {
    const p = this.popups.get(wc)
    if (!p || p.win.isDestroyed()) return
    const at = screen.getCursorScreenPoint()
    if (phase === 'start') { const [wx = 0, wy = 0] = p.win.getPosition(); p.from = { x: wx - at.x, y: wy - at.y }; return }
    if (!p.from) return
    p.moved = true
    p.win.setBounds(fitRect({ ...p.win.getBounds(), x: p.from.x + at.x, y: p.from.y + at.y }, screen.getDisplayNearestPoint(at).workArea, 0))
    if (phase === 'end') p.from = undefined
  }

  /** A key press in a page: true when it was an extension's own shortcut (Chrome's suggested key). */
  command(input: Input, wc: WebContents): boolean {
    if (!this.api || input.type !== 'keyDown' || (!input.control && !input.alt) || wc.session !== this.ses) return false
    const e = { key: input.key, ctrl: input.control, shift: input.shift, alt: input.alt, meta: input.meta }
    for (const x of this.ses.extensions.getAllExtensions()) {
      for (const [name, c] of Object.entries((x.manifest as Manifest).commands ?? {})) {
        const accel = parseAccel(suggested(c))
        if (!accel || !matches(accel, e)) continue
        // The library has no public call for this; both members are stable in the pinned version.
        const inner = this.api as unknown as Inner
        if (name === '_execute_action' || name === '_execute_browser_action') {
          const width = this.host.window().getContentBounds().width / this.host.zoom()
          inner.api.browserAction.activateClick({ eventType: 'click', extensionId: x.id, tabId: wc.id, anchorRect: { x: width - 64, y: 0, width: 32, height: 40 } })
        } else inner.ctx.router.sendEvent(x.id, 'commands.onCommand', name, inner.ctx.store.tabDetailsCache.get(wc.id))
        return true
      }
    }
    return false
  }

  /** What extensions add to the right-click menu of a page ("Bitwarden > Auto-fill"). */
  menuItems(wc: WebContents, params: Electron.ContextMenuParams): MenuItem[] {
    if (!this.api || wc.session !== this.ses) return []
    return this.api.getContextMenuItems(wc, params)
  }

  /** The window of a tab extensions know about. */
  windowOf(wc: WebContents): BaseWindow | undefined { return this.tabs.get(wc) }

  addTab(wc: WebContents, win: BaseWindow): void {
    if (wc.session !== this.ses) return // private tabs and isolated spaces: the library rejects a foreign session
    this.tabs.set(wc, win)
    wc.once('destroyed', () => this.tabs.delete(wc))
    this.tell((api) => api.addTab(wc, win as never))
  }

  selectTab(wc: WebContents): void {
    if (wc.session !== this.ses) return
    this.selected = wc
    this.tell((api) => api.selectTab(wc))
  }

  load(): Promise<unknown> | undefined {
    if (!this.api) return // nothing installed: nothing to load, nothing to redraw
    return store().loadAllExtensions(this.ses, this.dir, { allowUnpacked: false })
  }

  private off(): ExtInfo[] {
    if (!existsSync(this.offDir)) return []
    return readdirSync(this.offDir).filter((id) => ID.test(id)).map((id) => {
      try {
        const m = JSON.parse(readFileSync(join(this.offDir, id, 'gusearch.json'), 'utf8')) as Partial<ExtInfo>
        return { id, name: String(m.name ?? id), version: String(m.version ?? ''), action: m.action === true, enabled: false, builtin: false }
      } catch { return { id, name: id, version: '', action: false, enabled: false, builtin: false } }
    })
  }

  list(): ExtInfo[] {
    const on = this.ses.extensions.getAllExtensions().map((e) => {
      const m = e.manifest as Manifest
      return { id: e.id, name: e.name, version: e.version, action: !!(m.action ?? m.browser_action), enabled: true, builtin: false }
    })
    return [...on, ...this.off().filter((o) => !on.some((x) => x.id === o.id))].sort((a, b) => a.name.localeCompare(b.name))
  }

  details(id: string): ExtDetails | null {
    const e = this.ses.extensions.getExtension(id)
    if (!e) return null
    const m = e.manifest as Manifest
    return {
      permissions: strings(m.permissions),
      sites: strings(m.host_permissions),
      shortcuts: Object.entries(m.commands ?? {}).flatMap(([name, c]) => (suggested(c) ? [{ key: suggested(c), what: c.description && !c.description.startsWith('__MSG_') ? c.description : name.replace(/^_execute_(browser_)?action$/, 'Fenster öffnen').replace(/[_-]/g, ' ') }] : [])),
      options: !!(m.options_page ?? m.options_ui?.page),
    }
  }

  optionsUrl(id: string): string | null {
    const m = this.ses.extensions.getExtension(id)?.manifest as Manifest | undefined
    const page = m?.options_page ?? m?.options_ui?.page
    return page ? new URL(page, `chrome-extension://${id}/`).href : null
  }

  async setEnabled(id: string, on: boolean): Promise<boolean> {
    if (!ID.test(id)) return false
    const here = join(this.dir, id), away = join(this.offDir, id)
    try {
      if (!on) {
        const info = this.list().find((e) => e.id === id && e.enabled)
        if (!info) return false
        this.ses.extensions.removeExtension(id)
        mkdirSync(this.offDir, { recursive: true })
        rmSync(away, { recursive: true, force: true })
        renameSync(here, away)
        writeFileSync(join(away, 'gusearch.json'), JSON.stringify(info))
      } else {
        if (!existsSync(away)) return false
        rmSync(join(away, 'gusearch.json'), { force: true })
        mkdirSync(this.dir, { recursive: true })
        renameSync(away, here)
        this.start()
        await this.load()
      }
      return true
    } catch (e) {
      console.error('extension switch:', e)
      return false
    }
  }

  /** Asks Google for newer versions. Returns how many changed. */
  async update(): Promise<number> {
    if (!this.api) return 0
    const before = new Map(this.ses.extensions.getAllExtensions().map((e) => [e.id, e.version]))
    await store().updateExtensions(this.ses)
    return this.ses.extensions.getAllExtensions().filter((e) => before.get(e.id) !== e.version).length
  }

  async install(input: string): Promise<{ ok: boolean; error?: string }> {
    const id = parseExtensionId(input)
    if (!id) return { ok: false, error: 'Keine gültige Erweiterungs-ID (32 Buchstaben a–p) oder Store-Adresse' }
    try {
      this.start()
      rmSync(join(this.offDir, id), { recursive: true, force: true }) // installing again switches it on
      await store().installExtension(id, { session: this.ses, extensionsPath: this.dir })
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message.split('\n')[0] : 'Installation fehlgeschlagen' }
    }
  }

  async remove(id: string): Promise<void> {
    if (!ID.test(id)) return
    rmSync(join(this.offDir, id), { recursive: true, force: true })
    if (this.api) await store().uninstallExtension(id, { session: this.ses, extensionsPath: this.dir })
  }
}

type Rect = { x: number; y: number; width: number; height: number }
type Popup = {
  browserWindow?: BrowserWindow; parent?: BrowserWindow; anchorRect: Rect; alignment?: string
  updatePosition: () => void; setSize: (s: { width: number; height: number }) => void; show: () => void; on: (event: 'resized', f: () => void) => void
}
type Inner = {
  api: { browserAction: { activateClick: (d: { eventType: string; extensionId: string; tabId: number; anchorRect: Rect }) => void } }
  ctx: { router: { sendEvent: (id: string, event: string, ...a: unknown[]) => void }; store: { tabDetailsCache: Map<number, unknown> } }
}
