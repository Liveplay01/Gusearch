// Tab manager: one WebContentsView per awake tab. Blank and sleeping tabs own no renderer at all.
import { Menu, WebContentsView, clipboard, type BaseWindow, type Session, type WebContents } from 'electron'
import { nextActiveAfterClose, shouldSleep } from '../core/tabs.ts'
import { resolveInput } from '../core/address.ts'
import { friendlyError } from '../core/errors.ts'
import type { TabInfo, TabsState, FindState } from '../shared/types.ts'

type Tab = {
  id: number
  url: string
  title: string
  view: WebContentsView | null
  lastActive: number
  loading: boolean
  audible: boolean
  spaceId: string
  pinId?: string
  priv: boolean
  keepAwake?: boolean
  error?: { title: string; hint: string }
}

export type Rect = { x: number; y: number; width: number; height: number }

export type TabHost = {
  win: BaseWindow
  sessionFor: (priv: boolean) => Session
  spaceId: () => string
  onPrivateEmpty?: () => void
  onClosed?: (title: string) => void // a normal tab was closed: the shell offers to undo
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
  blockedCount?: (wcId: number) => number
  onMainNavigation?: (wcId: number) => void
  onFavicon?: (wc: WebContents, urls: string[], priv: boolean) => void
  onPageReady?: (wc: WebContents) => void
  onViewCreated?: (wc: WebContents) => void
  onActivated?: (wc: WebContents) => void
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
  private lastBySpace = new Map<string, number>()
  private pair: [number, number] | null = null // split view: two tabs side by side

  private h: TabHost

  constructor(h: TabHost) {
    this.h = h
  }

  // ───── state ─────
  private info(t: Tab): TabInfo {
    return { id: t.id, url: t.url, title: t.title, sleeping: !t.view && t.url !== BLANK, audible: t.audible, loading: t.loading, spaceId: t.spaceId, pinId: t.pinId, priv: t.priv, keepAwake: t.keepAwake, error: t.error }
  }

  state(): Omit<TabsState, 'spaces' | 'pins' | 'space'> {
    const t = this.current()
    const wc = t?.view?.webContents
    return {
      active: this.active,
      tabs: this.order.map((id) => this.info(this.tabs.get(id)!)),
      canBack: !!wc && wc.navigationHistory.canGoBack(),
      canForward: !!wc && wc.navigationHistory.canGoForward(),
      bookmarked: !!t && this.h.isBookmarked(t.url),
      zoom: wc ? Math.round(wc.getZoomFactor() * 100) : 100,
      blocked: wc ? this.h.blockedCount?.(wc.id) ?? 0 : 0,
      split: this.pair,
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

  // Private tabs never reach the disk.
  snapshot(): { tabs: { url: string; title: string; spaceId: string; pinId?: string }[]; active: number } {
    const kept = this.order.filter((id) => !this.tabs.get(id)!.priv)
    return {
      tabs: kept.map((id) => { const t = this.tabs.get(id)!; return { url: t.url, title: t.title, spaceId: t.spaceId, pinId: t.pinId } }),
      active: this.active === null ? 0 : Math.max(0, kept.indexOf(this.active)),
    }
  }

  private inSpace(spaceId: string): number[] {
    return this.order.filter((id) => this.tabs.get(id)!.spaceId === spaceId)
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
      const [w = 0, h = 0] = this.h.win.getContentSize()
      t.view.setBounds({ x: 0, y: 0, width: w, height: h })
      t.view.setBorderRadius(0)
      return
    }
    if (this.pair && this.pair.includes(t.id)) {
      const gap = 8
      const half = Math.floor((this.rect.width - gap) / 2)
      this.pair.forEach((id, i) => {
        const v = this.tabs.get(id)?.view
        if (!v) return
        v.setBounds({ x: this.rect.x + (i === 0 ? 0 : half + gap), y: this.rect.y, width: i === 0 ? half : this.rect.width - half - gap, height: this.rect.height })
        v.setBorderRadius(16)
      })
      return
    }
    t.view.setBounds(this.rect)
    t.view.setBorderRadius(16)
  }

  private showsPage(t: Tab | undefined): boolean {
    return !!t?.view && t.url !== BLANK && !t.error && !this.h.settingsOpen()
  }

  // Page on top of UI (normal browsing). The UI view goes on top again only while the command bar is open.
  syncVisibility(): void {
    const shown = this.pair && this.active !== null && this.pair.includes(this.active) ? this.pair : this.active !== null ? [this.active] : []
    for (const t of this.tabs.values()) t.view?.setVisible(shown.includes(t.id) && this.showsPage(t))
    for (const id of shown) {
      const t = this.tabs.get(id)
      if (t?.view && this.showsPage(t)) this.h.win.contentView.addChildView(t.view)
    }
    this.layout()
  }

  // ───── create / activate / close ─────
  private makeView(t: Tab): void {
    const view = new WebContentsView({
      webPreferences: { session: this.h.sessionFor(t.priv), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
    })
    t.view = view
    const wc = view.webContents
    const sync = () => this.h.onChange()

    wc.setWindowOpenHandler(({ url }) => {
      if (/^https?:/i.test(url)) this.create(url, true)
      return { action: 'deny' }
    })
    wc.on('page-title-updated', (_e, title) => { t.title = title; if (!t.priv) this.h.onTitle(t.url, title); sync() })
    wc.on('did-start-navigation', (d) => {
      if (!d.isMainFrame || d.isSameDocument) return
      this.h.onMainNavigation?.(wc.id)
      if (t.error) { t.error = undefined; if (t.id === this.active) this.syncVisibility() }
    })
    wc.on('did-fail-load', (_e, code, desc, failedUrl, isMainFrame) => {
      if (!isMainFrame || code === -3) return // -3 = aborted by a newer navigation or by the user
      if (/^https?:/i.test(failedUrl)) t.url = failedUrl
      t.error = friendlyError(desc)
      t.loading = false
      if (t.id === this.active) this.syncVisibility()
      sync()
    })
    wc.on('page-favicon-updated', (_e, urls) => this.h.onFavicon?.(wc, urls, t.priv))
    wc.on('focus', () => { if (this.pair?.includes(t.id) && this.active !== t.id) { this.active = t.id; this.lastBySpace.set(t.spaceId, t.id); this.h.onChange() } })
    wc.on('dom-ready', () => this.h.onPageReady?.(wc))
    wc.on('did-start-loading', () => { t.loading = true; sync() })
    wc.on('did-stop-loading', () => { t.loading = false; sync() })
    wc.on('did-navigate', (_e, url) => { t.url = url; if (!t.priv) this.h.onVisit(url, t.title)
      sync() })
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
    if (!t.priv) this.h.onViewCreated?.(wc) // extensions stay out of private tabs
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

  create(input: string = BLANK, focus = true, title = '', o: { priv?: boolean; spaceId?: string; pinId?: string } = {}): number {
    const t: Tab = { id: this.nextId++, url: BLANK, title, view: null, lastActive: Date.now(), loading: false, audible: false, spaceId: o.spaceId ?? this.current()?.spaceId ?? this.h.spaceId(), pinId: o.pinId, priv: !!o.priv }
    this.tabs.set(t.id, t)
    this.order.push(t.id)
    if (input !== BLANK) t.url = this.resolve(input)
    if (focus) this.activate(t.id)
    else this.h.onChange()
    return t.id
  }

  // Restore a tab as sleeping: no view, no renderer, until it is activated.
  createSleeping(url: string, title: string, spaceId: string, pinId?: string): number {
    const t: Tab = { id: this.nextId++, url, title, view: null, lastActive: 0, loading: false, audible: false, spaceId, pinId, priv: false }
    this.tabs.set(t.id, t)
    this.order.push(t.id)
    return t.id
  }

  // For extensions: they need a live WebContents even for a tab that opens in the background.
  ensureView(id: number): WebContents {
    const t = this.tabs.get(id)!
    if (!t.view) {
      this.makeView(t)
      t.view!.webContents.loadURL(t.url === BLANK ? BLANK : t.url).catch(() => {})
    }
    return t.view!.webContents
  }

  private idByWc(wc: WebContents): number | undefined {
    for (const t of this.tabs.values()) if (t.view?.webContents === wc) return t.id
    return undefined
  }

  activateByWc(wc: WebContents): void { const id = this.idByWc(wc); if (id !== undefined) this.activate(id) }
  closeByWc(wc: WebContents): void { const id = this.idByWc(wc); if (id !== undefined) this.close(id) }

  private resolve(input: string): string {
    const e = this.h.engine()
    return resolveInput(input, e.template, e.httpsUpgrade)?.url ?? BLANK
  }

  activate(id: number): void {
    const t = this.tabs.get(id)
    if (!t) return
    const prev = this.current()
    if (prev && prev !== t) prev.lastActive = Date.now()
    if (this.pair && !this.pair.includes(id)) this.pair = null // leaving the pair ends the split
    this.active = id
    this.lastBySpace.set(t.spaceId, id)
    t.lastActive = Date.now()
    if (t.url !== BLANK && !t.view) {
      this.makeView(t)
      t.view!.webContents.loadURL(t.url).catch(() => {})
    }
    this.h.onFind({ open: false, active: 0, total: 0 })
    if (t.view) this.h.onActivated?.(t.view.webContents)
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
    if (t.url !== BLANK && !t.priv) { this.closed.push({ url: t.url, title: t.title }); this.h.onClosed?.(t.title) }
    if (this.closed.length > 20) this.closed.shift()
    const next = nextActiveAfterClose(this.inSpace(t.spaceId), id, this.active)
    this.order = this.order.filter((x) => x !== id)
    this.tabs.delete(id)
    if (this.pair?.includes(id)) this.pair = null
    this.destroyView(t)
    this.lastBySpace.delete(t.spaceId)
    if (next === null) { this.active = null; this.create(BLANK, true, '', { spaceId: t.spaceId }) }
    else if (this.active === id || this.active !== next) this.activate(next)
    else this.h.onChange()
    if (t.priv && ![...this.tabs.values()].some((x) => x.priv)) this.h.onPrivateEmpty?.()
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
      if (shouldSleep({ active: t.id === this.active || !!this.pair?.includes(t.id), audible: t.audible, loading: t.loading, lastActive: t.lastActive, awake: !!t.view, keepAwake: t.keepAwake }, now, this.h.sleepAfterMinutes())) {
        if (this.sleep(t.id)) n++
      }
    }
    return n
  }

  cycle(dir: 1 | -1): void {
    const cur = this.current()
    if (!cur) return
    const ids = this.inSpace(cur.spaceId)
    if (ids.length < 2) return
    this.activate(ids[(ids.indexOf(cur.id) + dir + ids.length) % ids.length]!)
  }

  // Switching space = activating that space's last tab; an empty space gets a blank tab.
  setSpace(spaceId: string): void {
    const ids = this.inSpace(spaceId)
    const last = this.lastBySpace.get(spaceId)
    const pick = last !== undefined && ids.includes(last) ? last : ids.find((i) => !this.tabs.get(i)!.priv) ?? ids[0]
    if (pick !== undefined) this.activate(pick)
    else this.create(BLANK, true, '', { spaceId })
  }

  moveSpace(from: string, to: string): void {
    for (const t of this.tabs.values()) if (t.spaceId === from) t.spaceId = to
    this.lastBySpace.delete(from)
  }

  // Drag and drop in the sidebar: put a tab in front of another, or at the end.
  move(id: number, beforeId: number | null): void {
    if (!this.tabs.has(id) || id === beforeId) return
    const rest = this.order.filter((x) => x !== id)
    const at = beforeId === null ? rest.length : rest.indexOf(beforeId)
    if (at < 0) return
    rest.splice(at, 0, id)
    this.order = rest
    this.h.onChange()
  }

  // Ctrl+1..8 pick that tab of the current space, Ctrl+9 the last. Pinned tabs have their own grid and are skipped.
  selectNth(n: number): void {
    const cur = this.current()
    if (!cur) return
    const ids = this.inSpace(cur.spaceId).filter((i) => !this.tabs.get(i)!.pinId)
    const id = n >= 9 ? ids[ids.length - 1] : ids[n - 1]
    if (id !== undefined) this.activate(id)
  }

  moveTab(id: number, spaceId: string): void {
    const t = this.tabs.get(id)
    if (!t || t.spaceId === spaceId) return
    t.spaceId = spaceId
    if (this.active === id) this.lastBySpace.set(spaceId, id) // the active tab drags the view into its new space
    this.h.onChange()
  }

  // After a remote change removed spaces or pins: tabs fall back to the first space and lose pins that no longer exist.
  reconcile(spaceIds: string[], pinIds: string[]): void {
    for (const t of this.tabs.values()) {
      if (!spaceIds.includes(t.spaceId)) t.spaceId = spaceIds[0]!
      if (t.pinId && !pinIds.includes(t.pinId)) t.pinId = undefined
    }
    this.h.onChange()
  }

  tabForPin(pinId: string): number | undefined {
    for (const t of this.tabs.values()) if (t.pinId === pinId) return t.id
    return undefined
  }

  setKeepAwake(id: number, on: boolean): void {
    const t = this.tabs.get(id)
    if (t) { t.keepAwake = on; this.h.onChange() }
  }

  setPin(id: number, pinId: string | undefined): void {
    const t = this.tabs.get(id)
    if (t) { t.pinId = pinId; this.h.onChange() }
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
  // Split view: the active tab plus its neighbour in the same space. Returns false when there is no second tab.
  toggleSplit(): boolean {
    if (this.pair) { this.pair = null; this.syncVisibility(); this.h.onChange(); return true }
    const cur = this.current()
    if (!cur) return false
    const ids = this.inSpace(cur.spaceId).filter((i) => !this.tabs.get(i)!.priv === !cur.priv)
    if (ids.length < 2) return false
    const other = ids[(ids.indexOf(cur.id) + 1) % ids.length]!
    this.pair = [cur.id, other]
    this.ensureView(other)
    this.syncVisibility()
    this.h.onChange()
    return true
  }

  focusPage(): void { this.currentWc()?.focus() }
}
