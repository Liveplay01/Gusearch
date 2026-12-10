// Tab manager: one WebContentsView per awake tab. Blank and sleeping tabs own no renderer at all.
import { Menu, WebContentsView, clipboard, type BaseWindow, type Session, type WebContents } from 'electron'
import { nextActiveAfterClose, shouldSleep } from '../core/tabs.ts'
import { resolveInput } from '../core/address.ts'
import type { TabInfo, TabsState, FindState } from '../shared/types.ts'

type Tab = {
  id: number
  url: string
  title: string
  view: WebContentsView | null
  lastActive: number
  loading: boolean
  audible: boolean
}

export type Rect = { x: number; y: number; width: number; height: number }

export type TabHost = {
  win: BaseWindow
  ses: Session
  ui: WebContentsView
  engine: () => { template: string; httpsUpgrade: boolean }
  sleepAfterMinutes: () => number
  onChange: () => void
  onFind: (f: Partial<FindState>) => void
  onVisit: (url: string, title: string) => void
  onTitle: (url: string, title: string) => void
  onKey: (input: Electron.Input, source: WebContents) => boolean
  onFullscreen: (on: boolean) => void
  isBookmarked: (url: string) => boolean
  settingsOpen: () => boolean
}

const BLANK = 'about:blank'

export class TabManager {
  private tabs = new Map<number, Tab>()
  private order: number[] = []
  private nextId = 1
  active: number | null = null
  private closed: { url: string; title: string }[] = []
  private rect: Rect = { x: 248, y: 48, width: 800, height: 600 }
  private fullscreen = false

  constructor(private h: TabHost) {}

  // ───── state ─────
  private info(t: Tab): TabInfo {
    return { id: t.id, url: t.url, title: t.title, sleeping: !t.view && t.url !== BLANK, audible: t.audible, loading: t.loading }
  }

  state(): TabsState {
    const t = this.current()
    const wc = t?.view?.webContents
    return {
      active: this.active,
      tabs: this.order.map((id) => this.info(this.tabs.get(id)!)),
      canBack: !!wc && wc.navigationHistory.canGoBack(),
      canForward: !!wc && wc.navigationHistory.canGoForward(),
      bookmarked: !!t && this.h.isBookmarked(t.url),
      zoom: wc ? Math.round(wc.getZoomFactor() * 100) : 100,
    }
  }

  list(): TabInfo[] {
    return this.order.map((id) => this.info(this.tabs.get(id)!))
  }

  current(): Tab | undefined {
    return this.active === null ? undefined : this.tabs.get(this.active)
  }

  currentWc(): WebContents | undefined {
    return this.current()?.view?.webContents
  }

  snapshot(): { tabs: { url: string; title: string }[]; active: number } {
    return {
      tabs: this.order.map((id) => ({ url: this.tabs.get(id)!.url, title: this.tabs.get(id)!.title })),
      active: this.active === null ? 0 : Math.max(0, this.order.indexOf(this.active)),
    }
  }

  awakeCount(): number {
    return [...this.tabs.values()].filter((t) => t.view).length
  }

  // ───── layout ─────
  setRect(r: Rect): void {
    this.rect = r
    this.layout()
  }

  setFullscreen(on: boolean): void {
    this.fullscreen = on
    this.layout()
  }

  layout(): void {
    const t = this.current()
    if (!t?.view) return
    if (this.fullscreen) {
      const [w, h] = this.h.win.getContentSize()
      t.view.setBounds({ x: 0, y: 0, width: w, height: h })
      t.view.setBorderRadius(0)
    } else {
      t.view.setBounds(this.rect)
      t.view.setBorderRadius(16)
    }
  }

  private showsPage(t: Tab | undefined): boolean {
    return !!t?.view && t.url !== BLANK && !this.h.settingsOpen()
  }

  // Page on top of UI (normal browsing). The UI view goes on top again only while the command bar is open.
  syncVisibility(): void {
    for (const t of this.tabs.values()) t.view?.setVisible(t.id === this.active && this.showsPage(t))
    const cur = this.current()
    if (cur?.view && this.showsPage(cur)) {
      this.h.win.contentView.addChildView(cur.view)
      this.layout()
    }
  }

  // ───── create / activate / close ─────
  private makeView(t: Tab): void {
    const view = new WebContentsView({
      webPreferences: { session: this.h.ses, sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
    })
    t.view = view
    const wc = view.webContents
    const sync = () => this.h.onChange()

    wc.setWindowOpenHandler(({ url }) => {
      if (/^https?:/i.test(url)) this.create(url, true)
      return { action: 'deny' }
    })
    wc.on('page-title-updated', (_e, title) => { t.title = title; this.h.onTitle(t.url, title); sync() })
    wc.on('did-start-loading', () => { t.loading = true; sync() })
    wc.on('did-stop-loading', () => { t.loading = false; sync() })
    wc.on('did-navigate', (_e, url) => { t.url = url; this.h.onVisit(url, t.title); sync() })
    wc.on('did-navigate-in-page', (_e, url) => { t.url = url; sync() })
    wc.on('audio-state-changed', () => { t.audible = wc.isCurrentlyAudible(); sync() })
    wc.on('zoom-changed', sync)
    wc.on('found-in-page', (_e, r) => this.h.onFind({ active: r.activeMatchOrdinal, total: r.matches }))
    wc.on('before-input-event', (e, input) => {
      if (input.type === 'keyDown' && this.h.onKey(input, wc)) e.preventDefault()
    })
    wc.on('enter-html-full-screen', () => this.h.onFullscreen(true))
    wc.on('leave-html-full-screen', () => this.h.onFullscreen(false))
    wc.on('context-menu', (_e, p) => this.contextMenu(wc, p))
    this.h.win.contentView.addChildView(view)
    view.setVisible(false)
  }

  private contextMenu(wc: WebContents, p: Electron.ContextMenuParams): void {
    const items: Electron.MenuItemConstructorOptions[] = []
    if (p.linkURL) {
      items.push(
        { label: 'Link in neuem Tab öffnen', click: () => this.create(p.linkURL, false) },
        { label: 'Link-Adresse kopieren', click: () => clipboard.writeText(p.linkURL) },
        { type: 'separator' },
      )
    }
    if (p.isEditable) {
      items.push({ label: 'Ausschneiden', role: 'cut' }, { label: 'Kopieren', role: 'copy' }, { label: 'Einfügen', role: 'paste' }, { type: 'separator' })
    } else if (p.selectionText) {
      items.push({ label: 'Kopieren', role: 'copy' }, { type: 'separator' })
    }
    items.push(
      { label: 'Zurück', enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
      { label: 'Vor', enabled: wc.navigationHistory.canGoForward(), click: () => wc.navigationHistory.goForward() },
      { label: 'Neu laden', click: () => wc.reload() },
    )
    Menu.buildFromTemplate(items).popup()
  }

  create(input: string = BLANK, focus = true, title = ''): number {
    const t: Tab = { id: this.nextId++, url: BLANK, title, view: null, lastActive: Date.now(), loading: false, audible: false }
    this.tabs.set(t.id, t)
    this.order.push(t.id)
    if (input !== BLANK) t.url = this.resolve(input)
    if (focus) this.activate(t.id)
    else this.h.onChange()
    return t.id
  }

  // Restore a tab as sleeping: no view, no renderer, until it is activated.
  createSleeping(url: string, title: string): number {
    const t: Tab = { id: this.nextId++, url, title, view: null, lastActive: 0, loading: false, audible: false }
    this.tabs.set(t.id, t)
    this.order.push(t.id)
    return t.id
  }

  private resolve(input: string): string {
    const e = this.h.engine()
    return resolveInput(input, e.template, e.httpsUpgrade)?.url ?? BLANK
  }

  activate(id: number): void {
    const t = this.tabs.get(id)
    if (!t) return
    const prev = this.current()
    if (prev && prev !== t) prev.lastActive = Date.now()
    this.active = id
    t.lastActive = Date.now()
    if (t.url !== BLANK && !t.view) {
      this.makeView(t)
      t.view!.webContents.loadURL(t.url).catch(() => {})
    }
    this.h.onFind({ open: false, active: 0, total: 0 })
    this.syncVisibility()
    this.h.onChange()
  }

  navigate(input: string, id: number | null = this.active): void {
    const t = id === null ? undefined : this.tabs.get(id)
    if (!t) { this.create(input, true); return }
    const url = this.resolve(input)
    if (url === BLANK) return
    t.url = url
    t.lastActive = Date.now()
    if (!t.view) { this.makeView(t); t.view!.webContents.loadURL(url).catch(() => {}) }
    else t.view.webContents.loadURL(url).catch(() => {})
    if (id === this.active) this.syncVisibility()
    this.h.onChange()
  }

  close(id: number): void {
    const t = this.tabs.get(id)
    if (!t) return
    if (t.url !== BLANK) this.closed.push({ url: t.url, title: t.title })
    if (this.closed.length > 20) this.closed.shift()
    const next = nextActiveAfterClose(this.order, id, this.active)
    this.order = this.order.filter((x) => x !== id)
    this.tabs.delete(id)
    this.destroyView(t)
    if (next === null) { this.active = null; this.create(BLANK, true); return }
    if (this.active === id || this.active !== next) this.activate(next)
    else this.h.onChange()
  }

  reopen(): void {
    const c = this.closed.pop()
    if (c) this.create(c.url, true, c.title)
  }

  private destroyView(t: Tab): void {
    if (!t.view) return
    this.h.win.contentView.removeChildView(t.view)
    t.view.webContents.close()
    t.view = null
  }

  sleep(id: number): boolean {
    const t = this.tabs.get(id)
    if (!t?.view || id === this.active) return false
    this.destroyView(t)
    t.loading = false
    t.audible = false
    this.h.onChange()
    return true
  }

  // Called once a minute. shortcut: fixed one-minute scan, not event-driven; fine until timers show up in profiling.
  sleepIdle(now = Date.now()): number {
    let n = 0
    for (const t of this.tabs.values()) {
      if (shouldSleep({ active: t.id === this.active, audible: t.audible, loading: t.loading, lastActive: t.lastActive, awake: !!t.view }, now, this.h.sleepAfterMinutes())) {
        if (this.sleep(t.id)) n++
      }
    }
    return n
  }

  cycle(dir: 1 | -1): void {
    if (this.active === null || this.order.length < 2) return
    const i = this.order.indexOf(this.active)
    this.activate(this.order[(i + dir + this.order.length) % this.order.length]!)
  }

  // ───── page commands ─────
  back(): void { this.currentWc()?.navigationHistory.goBack() }
  forward(): void { this.currentWc()?.navigationHistory.goForward() }
  reload(): void { this.currentWc()?.reload() }
  stop(): void { this.currentWc()?.stop() }
  zoom(dir: 1 | -1 | 0): void {
    const wc = this.currentWc()
    if (!wc) return
    wc.setZoomLevel(dir === 0 ? 0 : Math.max(-3, Math.min(5, wc.getZoomLevel() + dir * 0.5)))
    this.h.onChange()
  }
  find(text: string, forward = true, next = false): void {
    const wc = this.currentWc()
    if (!wc || !text) return
    wc.findInPage(text, { forward, findNext: next })
  }
  stopFind(): void { this.currentWc()?.stopFindInPage('clearSelection') }
  focusPage(): void { this.currentWc()?.focus() }
}
