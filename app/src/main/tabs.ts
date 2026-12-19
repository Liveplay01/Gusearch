// Tab manager: one WebContentsView per awake tab. Blank and sleeping tabs own no renderer at all.
import { Menu, WebContentsView, clipboard, dialog, shell, type BaseWindow, type Session, type WebContents } from 'electron'
import { classifyScheme, schemeName } from '../core/protocols.ts'
import { shouldTranslatePage, siteOf, textFragmentUrl } from '../core/urltools.ts'
import { planMenu, selectionKind, selectionResult, type Section } from '../core/contextmenu.ts'
import type { TidyTab } from '../core/tidy.ts'
import { needsTrim, idleMinutes, nextActiveAfterClose, shouldSleep } from '../core/tabs.ts'
import { isOwnPage, NOTE_PAGE, noteIdOf, noteUrl, resolveInput, SETTINGS_URL } from '../core/address.ts'
import { cleanUrl } from '../core/cleanlink.ts'
import { applyRewrite, type Rewrite } from '../core/rewrite.ts'
import { popupAllowed } from '../core/popups.ts'
import { mailUrl } from '../core/mail.ts'
import type { Keyword } from '../core/keywords.ts'
import { isAccent } from '../core/color.ts'
import { cleanGroupName, groupAfterDrop, moveRun, nextGroupColor, nextGroupId, parseGroups, placeInGroup, type TabGroup } from '../core/groups.ts'
import { friendlyError } from '../core/errors.ts'
import { bypassFor } from '../core/certs.ts'
import { WINDOW_RADIUS } from '../core/geometry.ts'
import { translate } from '../ui/i18n.ts'
import { AUTO_PIP_ENTER, AUTO_PIP_EXIT, INDEX_TEXT, PIP, linkStatusScript, mediaScript } from './pagescripts.ts'
import type { TabInfo, TabsState, FindState } from '../shared/types.ts'
import { fadeStage, quietTitle, trailOf, type Step } from '../core/calm.ts'
import { throttle } from '../core/throttle.ts'

type Tab = {
  id: number
  url: string
  title: string
  typedNavigation?: string
  restarting?: boolean // its process was ended on purpose (reloadHung)
  customTitle?: string
  content?: string
  view: WebContentsView | null
  lastActive: number
  lastInput?: number // last click or key press inside the page: a window it opens later needs one
  prevInput?: number // lastInput as it was when the current navigation began (a navigation clears lastInput)
  lastShift?: number // last Shift+click inside the page: opens links in Peek
  loading: boolean
  audible: boolean
  mediaPaused?: boolean
  muted?: boolean
  spaceId: string
  pinId?: string
  groupId?: string
  priv: boolean
  keepAwake?: boolean
  pdf?: boolean // shows our PDF view
  fromLink?: boolean // opened from a link: it loads at once and never falls asleep by itself
  trimmedFor?: number // lastActive at the time its caches were dropped (once per stay in the background)
  themeColor?: string // <meta name="theme-color"> of the page, for accent_from_page
  error?: TabInfo['error']
  trail?: Step[] // the way here: what the tab that opened this one had seen
}

const siteOfUrl = (u: string): string => { try { return siteOf(new URL(u).hostname) } catch { return '' } }

export type Rect = { x: number; y: number; width: number; height: number }

export type TabHost = {
  win: BaseWindow
  sessionFor: (priv: boolean, spaceId: string, pinId?: string) => Session
  spaceId: () => string
  onPrivateEmpty?: () => void
  onClosed?: (title: string) => void // a normal tab was closed: the shell offers to undo
  ui: WebContentsView
  engine: (spaceId?: string) => { template: string; httpsUpgrade: boolean; keywords?: Keyword[] }
  cleanLinks?: () => boolean // strip tracking parameters from links
  rewrites?: () => Rewrite[] // [[rewrites]]: a website that always opens as another one
  blockPopups?: () => boolean // pages may open a window only right after a click or key press
  mailTemplate?: () => string // webmail address for mailto: links, empty = the system's mail app
  autoTranslate?: () => boolean
  translateTarget?: () => 'de' | 'en'
  translationUrl?: (url: string, target: 'de' | 'en') => string
  closeAfterHours?: () => number // 0 = tabs are never closed for being idle
  autoPip?: () => boolean
  mouseGestures?: () => boolean
  focusBlock?: (url: string) => string | null // focus timer: a hint when the address is closed right now
  motion?: () => boolean // false: fast mode or the system asks for less motion
  pinLinksPeek?: () => boolean // links from a pinned tab to another website open as a Peek
  gesture?: (strokes: string[]) => string | null // what the strokes do (action, command or a built-in), null = nothing
  runGesture?: (id: string) => void
  onOpenCommand?: () => void
  onContextHighlight?: (wc: WebContents, text: string, write: boolean) => void
  onContextTask?: (wc: WebContents, text: string) => void
  onImage?: (wc: WebContents, what: 'note' | 'ocr', src: string) => void
  onVideoNote?: (wc: WebContents) => void
  sourceKnown?: (url: string) => boolean // a local file that was downloaded or captured here
  onPageClick?: (wc: WebContents, x: number, y: number) => void
  onPopupBlocked?: () => void
  /** Entries extensions add to a page's right-click menu. */
  extensionMenu?: (wc: WebContents, p: Electron.ContextMenuParams) => Electron.MenuItem[]
  /** The side panel: the width the person chose (window pixels), and the width it got (null: not on screen). */
  panelWidth?: () => number
  onSidePanel?: (width: number | null) => void
  say?: (text: string) => void // a short confirmation in the toast: copying says so
  print?: (wc: WebContents) => void
  onHung?: (id: number, hung: boolean) => void // the page stopped answering, or answers again
  confirmLeave?: () => Promise<boolean> // "leave this page?" drawn by the shell
  autoSleep?: () => boolean
  sleepPinned?: () => boolean // pinned tabs and essentials sleep on their own only when asked for
  priv?: boolean // a private window: every tab of it is private
  openPrivate?: (url: string) => void // a normal window hands private tabs to the private one
  sleepAfterMinutes: (spaceId: string) => number
  backgroundSleepMinutes?: () => number // shorter sleep time while no window of the browser has the focus
  keepAwakeFor?: (url: string) => boolean // persistent website exception, in addition to the one-tab switch
  memoryPressure?: () => boolean // the system is short of RAM: background tabs drop their caches
  onChange: () => void
  onFind: (f: Partial<FindState>) => void
  onVisit: (url: string, title: string, typed?: boolean) => void
  onTitle: (url: string, title: string) => void
  onKey: (input: Electron.Input, source: WebContents) => boolean
  onFullscreen: (on: boolean) => void
  isBookmarked: (url: string) => boolean
  noteCount?: (url: string) => number
  settingsOpen: () => boolean
  restack?: () => void // views that float above the page go back on top
  cardRadius?: () => number // corners of the floating preview card, from appearance.tab_radius
  onPageArea?: (area: Rect, panel: boolean) => void // where the page is now; panel: a side panel borders it on the right
  unsafeCert?: (url: string) => boolean // the page came with a bad certificate the person let through
  blockedCount?: (wcId: number) => number
  claudeMark?: (wcId: number) => TabInfo['claude']
  notePage?: (id: string) => WebContentsView | undefined // a note tab as a page of its own; undefined: the shell draws it
  onMainNavigation?: (wcId: number) => void
  onFavicon?: (wc: WebContents, urls: string[], priv: boolean) => void
  onPageReady?: (wc: WebContents) => Promise<boolean> | void // true: the page is now our PDF view
  onViewCreated?: (wc: WebContents) => void
  onActivated?: (wc: WebContents) => void
  onLeave?: (id: number, wc: WebContents) => void // the tab in front is about to be left: a moment to take its picture
  onExternal?: (url: string) => void // a link wants another app (zoommtg:, steam: …): the shell asks first
  onLinkHover?: (url: string, session: Electron.Session) => void // connect before the click
  onUrl?: (url: string, wc: WebContents) => void // every address a tab arrives at, also without a page load (single-page sites)
  spellcheck?: () => boolean // opt-in: the dictionaries come from a download
  readLater?: (url: string, title: string) => void
  pause?: (url: string) => { wait: number; hint: string } | null // a breath before a chosen website
  quietTitles?: () => boolean
  fade?: () => boolean
  onFaded?: (url: string, title: string) => void // closed for being idle: remembered for "Heute"
  onCreated?: (id: number, spaceId: string) => void // a new page tab, for the running intent
  runAction?: (action: string) => void // a shortcut action of the shell (bookmark, save_page …), for the context menu
  runCommand?: (id: string) => void // a command of the palette (reader, translate …), for the context menu
}

const BLANK = 'about:blank'
const ownExtensionPage = (url: string, from: string): boolean => url.startsWith('chrome-extension://') && from.startsWith(url.slice(0, url.indexOf('/', 19) + 1))
const PAGE_RADIUS = WINDOW_RADIUS // the floating preview card; a tab page is square here, main/corners.ts rounds the side facing the tabs
const hasPage = (url: string): boolean => url !== BLANK && !isOwnPage(url) // only these ever get a renderer of their own

let nextTabId = 1 // one counter for all windows: thumbnails and permission prompts are keyed by tab id

export class TabManager {
  private tabs = new Map<number, Tab>()
  private groups: TabGroup[] = []
  private order: number[] = []
  active: number | null = null
  private space: string | null = null // the space in front while no tab is selected ("Neuer Tab" is highlighted instead)
  private closed: { url: string; title: string }[] = []
  private rect: Rect = { x: 248, y: 48, width: 800, height: 600 }
  private fullscreen = false
  private lastBySpace = new Map<string, number>()
  private pair: [number, number] | null = null // split view: two tabs side by side
  private splitRatio = 0.5
  private mediaId: number | null = null // the tab the sidebar's mini player controls
  private suppressMenuUntil = 0
  // A loading page fires a handful of events within milliseconds: the window needs one update per frame, not one per event.
  private readonly syncSoon = throttle(() => this.h.onChange(), 16)
  private beforeSettings: number | null = null // the tab the settings were opened from
  private translating = new WeakSet<WebContents>()

  private h: TabHost

  constructor(h: TabHost) {
    this.h = h
  }

  // ───── state ─────
  private skew = 0 // only test runs move the clock
  private faded = ''

  private ageOf(t: Tab): { age?: 1 | 2 | 3 } {
    if (!this.h.fade?.() || t.pinId || t.keepAwake || t.audible || t.id === this.active || this.pair?.includes(t.id)) return {}
    const age = fadeStage(t.lastActive, Date.now() + this.skew, this.h.closeAfterHours?.() ?? 0)
    return age ? { age } : {}
  }

  /** Redraws only when a tab moved on to the next shade. */
  refade(now = Date.now()): void {
    this.skew = now - Date.now()
    const next = [...this.tabs.values()].map((t) => this.ageOf(t).age ?? 0).join('')
    if (next === this.faded) return
    this.faded = next
    this.h.onChange()
  }

  private history(t: Tab): Step[] {
    const h = t.view?.webContents.navigationHistory
    return h ? h.getAllEntries().slice(0, h.getActiveIndex() + 1).map((e) => ({ url: e.url, title: e.title || e.url })) : []
  }

  /** How this page was reached, oldest first. */
  trail(id: number): Step[] {
    const t = this.tabs.get(id)
    return t ? trailOf(t.trail ?? [], this.history(t)) : []
  }

  /** "Doch nicht": back to the page before, or away with a tab that has none. */
  decline(id: number): void {
    const t = this.tabs.get(id)
    if (t?.error?.bypass !== 'breathe') return
    const before = t.view?.webContents.getURL() ?? ''
    if (!/^https?:/i.test(before) || before === t.url) { this.close(id, true); return }
    t.error = undefined
    t.url = before
    this.syncVisibility()
    this.h.onChange()
  }

  /** "Weiter": the pause is over, the address loads. */
  resume(id: number): void {
    const t = this.tabs.get(id)
    if (t?.error?.bypass === 'breathe') this.navigate(t.url, id)
  }

  urlOf(id: number): string { return this.tabs.get(id)?.url ?? '' }

  private info(t: Tab): TabInfo {
    const wc = t.view?.webContents, claude = wc && this.h.claudeMark?.(wc.id)
    return { ...(claude ? { claude } : {}), ...(t.view && noteIdOf(t.url) !== null ? { paged: true as const } : {}), ...(t.view && t.pdf ? { pdf: true as const } : {}), id: t.id, url: t.url, title: this.h.quietTitles?.() ? quietTitle(t.title) : t.title, ...this.ageOf(t), ...(t.customTitle ? { customTitle: t.customTitle } : {}), sleeping: !t.view && hasPage(t.url), audible: t.audible, muted: t.muted, loading: t.loading, spaceId: t.spaceId, pinId: t.pinId, ...(t.groupId ? { groupId: t.groupId } : {}), priv: t.priv, keepAwake: t.keepAwake, ...(this.h.unsafeCert?.(t.url) ? { unsafeCert: true } : {}), ...(t.themeColor ? { themeColor: t.themeColor } : {}), error: t.error }
  }

  state(): Omit<TabsState, 'spaces' | 'pins' | 'space' | 'priv'> {
    const t = this.current()
    const wc = t?.view?.webContents
    const m = this.mediaId === null ? undefined : this.tabs.get(this.mediaId)
    return {
      media: m?.view && m.id !== this.active && !this.pair?.includes(m.id) ? { id: m.id, playing: !m.mediaPaused } : null, // only for a page that is out of sight
      active: this.active,
      tabs: this.order.map((id) => this.info(this.tabs.get(id)!)),
      groups: this.groups,
      canBack: !!wc && wc.navigationHistory.canGoBack(),
      canForward: !!wc && wc.navigationHistory.canGoForward(),
      bookmarked: !!t && this.h.isBookmarked(t.url),
      notes: t ? this.h.noteCount?.(t.url) ?? 0 : 0,
      zoom: wc ? Math.round(wc.getZoomFactor() * 100) : 100,
      blocked: wc ? this.h.blockedCount?.(wc.id) ?? 0 : 0,
      split: this.pair,
      splitRatio: this.splitRatio,
      peekUrl: this.peekView?.url ?? null,
    }
  }

  contentMap(): Record<number, string> {
    const out: Record<number, string> = {}
    for (const t of this.tabs.values()) if (t.content) out[t.id] = t.content
    return out
  }

  list(): TabInfo[] {
    return this.order.map((id) => this.info(this.tabs.get(id)!))
  }

  current(): Tab | undefined {
    return this.active === null ? undefined : this.tabs.get(this.active)
  }

  // The space in front, also when no tab is open in it.
  currentSpace(fallback: string): string {
    return this.current()?.spaceId ?? this.space ?? fallback
  }

  // "Neuer Tab" instead of a tab: nothing is selected, the start page shows, the next address opens a tab of its own.
  deselect(): void {
    const prev = this.current()
    if (prev) { prev.lastActive = Date.now(); this.space = prev.spaceId }
    this.closePeek()
    this.pair = null
    this.active = null
    this.h.onFind({ open: false, active: 0, total: 0 })
    this.syncVisibility()
    this.h.onChange()
  }

  /** The notebook and the margin notes beside the document in this tab (PDF: always, picture: once unfolded). */
  setBeside(wc: WebContents, on: boolean): void {
    const t = [...this.tabs.values()].find((x) => x.view?.webContents === wc)
    if (!t || !!t.pdf === on) return
    t.pdf = on || undefined
    this.h.onChange()
  }

  currentWc(): WebContents | undefined {
    return this.current()?.view?.webContents
  }

  wcOf(id: number): WebContents | undefined {
    return this.tabs.get(id)?.view?.webContents
  }

  // Private tabs never reach the disk.
  snapshot(): { tabs: { url: string; title: string; customTitle?: string; spaceId: string; pinId?: string; groupId?: string; lastActive: number }[]; groups: TabGroup[]; active: number } {
    const kept = this.order.filter((id) => !this.tabs.get(id)!.priv)
    return {
      tabs: kept.map((id) => { const t = this.tabs.get(id)!; return { url: t.url, title: t.title, ...(t.customTitle ? { customTitle: t.customTitle } : {}), spaceId: t.spaceId, pinId: t.pinId, ...(t.groupId ? { groupId: t.groupId } : {}), lastActive: t.lastActive } }),
      groups: this.groups.filter((g) => kept.some((id) => this.tabs.get(id)!.groupId === g.id)),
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

  /** Ends full screen, the window's (F11) and a page's (video): something else is about to come to the front. */
  endFullscreen(): void {
    if (!this.fullscreen && !this.h.win.isFullScreen()) return
    if (this.fullscreen) void this.current()?.view?.webContents.executeJavaScript('document.exitFullscreen()', true).catch(() => {})
    this.h.onFullscreen(false)
  }

  // An extension's side panel (main/claude.ts): it takes the right of the page area while its tab is in front.
  private side: { view: WebContentsView; shows: (wcId: number) => boolean } | null = null
  private sideWidth: number | null = null // chosen by dragging in this session; else the saved one
  private sideShown: number | null = null
  setSideWidth(width: number): void {
    this.sideWidth = width
    this.layout()
  }
  private reportSide(width: number | null): void {
    if (width === this.sideShown) return
    this.sideShown = width
    this.h.onSidePanel?.(width)
  }
  setSide(side: TabManager['side']): void {
    if (this.h.win.isDestroyed()) return // the panel's tab goes away after its window
    if (this.side) this.h.win.contentView.removeChildView(this.side.view)
    this.side = side
    this.layout()
  }

  /** Places or hides the side panel and returns the area left for the page. */
  private placeSide(t: Tab | undefined): Rect {
    const s = this.side
    if (!s) { this.reportSide(null); return this.rect }
    if (this.fullscreen || !t?.view || !this.showsPage(t) || !s.shows(t.view.webContents.id)) { this.h.win.contentView.removeChildView(s.view); this.reportSide(null); return this.rect }
    const want = this.sideWidth ?? this.h.panelWidth?.() ?? 400
    const width = Math.round(Math.max(Math.min(280, this.rect.width / 2), Math.min(want, this.rect.width - 360))) // the page keeps 360
    this.reportSide(width)
    this.h.win.contentView.addChildView(s.view)
    s.view.setBounds({ x: this.rect.x + this.rect.width - width, y: this.rect.y, width, height: this.rect.height })
    return { ...this.rect, width: this.rect.width - width - 8 }
  }

  layout(): void {
    if (this.h.win.isDestroyed()) return
    this.layoutPeek()
    const t = this.current()
    const rect = this.placeSide(t)
    const split = !!t && !!this.pair?.includes(t.id) // the two halves span the whole area
    if (!this.fullscreen) this.h.onPageArea?.(split ? this.rect : rect, !split && rect.width < this.rect.width)
    this.park()
    if (!t?.view) return
    if (this.fullscreen) {
      const [w = 0, h = 0] = this.h.win.getContentSize()
      t.view.setBounds({ x: 0, y: 0, width: w, height: h })
      t.view.setBorderRadius(0)
      return
    }
    if (this.pair && this.pair.includes(t.id)) {
      const gap = 8
      const left = Math.floor((this.rect.width - gap) * this.splitRatio)
      this.pair.forEach((id, i) => {
        const v = this.tabs.get(id)?.view
        if (!v) return
        v.setBounds({ x: this.rect.x + (i === 0 ? 0 : left + gap), y: this.rect.y, width: i === 0 ? left : this.rect.width - left - gap, height: this.rect.height })
        v.setBorderRadius(0)
      })
      return
    }
    t.view.setBounds(rect)
    t.view.setBorderRadius(0)
  }

  private driven(t: Tab): boolean { const wc = t.view?.webContents; return !!wc && this.h.claudeMark?.(wc.id) === 'working' }

  private shownTabs(): number[] { return this.pair && this.active !== null && this.pair.includes(this.active) ? this.pair : this.active !== null ? [this.active] : [] }

  // A view that is not in the window draws nothing, and Claude takes pictures of the tabs it drives. Those are kept
  // in the window, beyond its right edge. Runs on every layout: a wider window must not bring them into sight.
  private park(): void {
    const shown = this.shownTabs(), [beyond = 0] = this.h.win.getContentSize()
    for (const t of this.tabs.values()) {
      if (!t.view || (shown.includes(t.id) && this.showsPage(t))) continue
      const keep = this.driven(t)
      t.view.setVisible(keep)
      if (!keep) { this.h.win.contentView.removeChildView(t.view); continue }
      t.view.setBounds({ x: beyond, y: 0, width: this.rect.width, height: this.rect.height })
      this.h.win.contentView.addChildView(t.view)
    }
  }

  private showsPage(t: Tab | undefined): boolean {
    return !!t?.view && t.url !== BLANK && !t.error && !this.h.settingsOpen()
  }

  // Page on top of UI (normal browsing). The UI view goes on top again only while the command bar is open.
  syncVisibility(): void {
    const shown = this.shownTabs()
    for (const t of this.tabs.values()) {
      if (t.view && shown.includes(t.id) && this.showsPage(t)) t.view.setVisible(true) // the others: park(), from layout()
    }
    for (const id of shown) {
      const t = this.tabs.get(id)
      if (t?.view && this.showsPage(t)) this.h.win.contentView.addChildView(t.view)
    }
    if (this.peekView) this.h.win.contentView.addChildView(this.peekView.view) // the preview stays on top of the page
    this.h.restack?.()
    this.layout()
  }

  // ───── create / activate / close ─────
  // A script popup (sign-in, payment) needs window.opener and window.close(): Chromium's own child becomes the tab.
  private adoptPopup(opener: Tab, url: string, child?: WebContents): WebContents {
    const id = this.create(BLANK, false, '', { priv: opener.priv, spaceId: opener.spaceId, afterTabId: opener.id })
    const t = this.tabs.get(id)!
    t.url = url
    this.makeView(t, child)
    const view = t.view!
    const wc = view.webContents
    wc.once('destroyed', () => {
      if (t.view !== view) return // closed or put to sleep by us
      this.h.win.contentView.removeChildView(view)
      t.view = null
      if (this.active === id && this.tabs.has(opener.id)) this.activate(opener.id)
      this.close(id, true)
    })
    if (!child) wc.loadURL(url).catch(() => {}) // noopener: Chromium made no child to adopt
    this.activate(id)
    return wc
  }

  private makeNoteView(t: Tab): void {
    const id = noteIdOf(t.url)
    const view = id === null || t.priv ? undefined : this.h.notePage?.(id)
    if (!view) return
    t.view = view
    const wc = view.webContents
    wc.on('before-input-event', (e, input) => { if (input.type === 'keyDown' && this.h.onKey(input, wc)) e.preventDefault() })
    // Claude navigating away from a note: the tab becomes an ordinary one.
    wc.on('did-navigate', (_e, url) => { if (t.view === view && url !== 'about:blank' && !url.startsWith(NOTE_PAGE)) this.navigate(url, t.id) })
    this.h.onViewCreated?.(wc)
  }

  private makeView(t: Tab, popup?: WebContents): void {
    const view = new WebContentsView({
      ...(popup ? { webContents: popup } : {}),
      // Electron lets pages play sound without a click by default. Chrome's rule (needs a click or key press first) keeps background tabs quiet and idle.
      webPreferences: { session: this.h.sessionFor(t.priv, t.spaceId, t.pinId), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: true, autoplayPolicy: 'document-user-activation-required' }, // the session decides whether the checker runs at all
    })
    t.view = view
    const wc = view.webContents
    if (t.muted) wc.setAudioMuted(true)
    const sync = () => this.syncSoon()

    let gesture: { x: number; y: number; dirs: string[] } | null = null
    wc.on('input-event', (_e, ev) => {
      if (ev.type === 'mouseDown' || ev.type === 'keyDown' || ev.type === 'rawKeyDown' || ev.type === 'touchStart') t.lastInput = Date.now()
      if (ev.type === 'mouseDown') {
        const me = ev as Electron.MouseInputEvent
        if (me.modifiers?.includes('shift')) t.lastShift = Date.now()
        if (me.button === 'right' && this.h.mouseGestures?.()) {
          gesture = { x: me.globalX ?? me.x ?? 0, y: me.globalY ?? me.y ?? 0, dirs: [] }
        }
      } else if (ev.type === 'mouseMove' && gesture) {
        const me = ev as Electron.MouseInputEvent
        const nx = me.globalX ?? me.x ?? 0
        const ny = me.globalY ?? me.y ?? 0
        const dx = nx - gesture.x
        const dy = ny - gesture.y
        if (Math.hypot(dx, dy) >= 28) {
          const d = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U')
          if (gesture.dirs[gesture.dirs.length - 1] !== d) gesture.dirs.push(d)
          gesture.x = nx; gesture.y = ny
        }
      } else if (ev.type === 'mouseUp' && gesture) {
        const g = gesture
        gesture = null
        if (g.dirs.length) {
          this.suppressMenuUntil = Date.now() + 300
          const id = this.h.gesture?.(g.dirs) ?? null
          if (id === 'scroll_top') void wc.executeJavaScript('window.scrollTo({top:0,behavior:"smooth"})', true).catch(() => {})
          else if (id === 'scroll_bottom') void wc.executeJavaScript('window.scrollTo({top:document.documentElement.scrollHeight,behavior:"smooth"})', true).catch(() => {})
          else if (id) { if (id === 'focus_bar') this.deselect(); this.h.runGesture?.(id) }
        }
      }
    })
    wc.setWindowOpenHandler(({ url, disposition }) => {
      if (/^mailto:/i.test(url)) { this.openMail(url); return { action: 'deny' } }
      if (ownExtensionPage(url, wc.getURL())) { this.create(url, true, '', { afterTabId: t.id, raw: true }); return { action: 'deny' } }
      if (!/^https?:/i.test(url)) { this.externalFrom(url, Math.max(t.lastInput ?? 0, t.prevInput ?? 0)); return { action: 'deny' } }
      if (Date.now() - (t.lastShift ?? 0) < 600) { t.lastShift = 0; this.peek(url); return { action: 'deny' } }
      if (this.h.blockPopups?.() && !popupAllowed(t.lastInput ?? 0, Date.now())) { this.h.onPopupBlocked?.(); return { action: 'deny' } }
      t.lastInput = 0 // one window per gesture
      if (disposition === 'new-window') return { action: 'allow', createWindow: (o) => this.adoptPopup(t, url, (o as { webContents?: WebContents }).webContents) }
      if (t.pinId && this.h.pinLinksPeek?.() && siteOfUrl(url) !== siteOfUrl(t.url)) { this.peek(url); return { action: 'deny' } } // a pin stays where it is; strangers get a quiet preview
      this.create(this.clean(url), disposition !== 'background-tab', '', { afterTabId: t.id, link: true }) // middle click (and Ctrl+click) stays here
      return { action: 'deny' }
    })
    wc.on('will-navigate', (e) => {
      if (/^mailto:/i.test(e.url)) { e.preventDefault(); this.openMail(e.url); return }
      if (classifyScheme(e.url) === 'ask') { e.preventDefault(); this.externalFrom(e.url, Math.max(t.lastInput ?? 0, t.prevInput ?? 0)); return }
      if (Date.now() - (t.lastShift ?? 0) < 600 && /^https?:/i.test(e.url)) {
        t.lastShift = 0; e.preventDefault(); this.peek(e.url); return
      }
      const c = this.clean(e.url)
      if (c !== e.url) { e.preventDefault(); wc.loadURL(c).catch(() => {}) }
    })
    wc.on('page-title-updated', (_e, title) => { t.title = title; if (!t.priv) this.h.onTitle(t.url, title); sync() })
    wc.on('did-start-navigation', (d) => {
      if (!d.isMainFrame || d.isSameDocument) return
      t.prevInput = t.lastInput
      t.lastInput = 0 // a click belongs to the page it was made on: the next page must be clicked again before it may open a window
      t.content = undefined
      if (t.themeColor) { t.themeColor = undefined; sync() } // the next page brings its own colour, or none
      this.h.onMainNavigation?.(wc.id)
      // Stopping from inside this event takes the whole browser down (Electron): one tick later.
      const halt = (): void => { setImmediate(() => { if (!wc.isDestroyed()) wc.stop() }) }
      const closed = this.h.focusBlock?.(d.url) ?? null
      if (closed) { // the focus timer is running and this website is on its list
        halt()
        t.error = { title: 'Fokus: diese Seite ist gerade zu', hint: closed }
        t.loading = false
        if (t.id === this.active) this.syncVisibility()
        sync()
        return
      }
      const breath = this.h.pause?.(d.url)
      if (breath) {
        halt()
        t.url = d.url
        t.error = { title: 'Kurz durchatmen', hint: breath.hint, bypass: 'breathe', wait: breath.wait }
        t.loading = false
        if (t.id === this.active) this.syncVisibility()
        sync()
        return
      }
      if (t.error) { t.error = undefined; if (t.id === this.active) this.syncVisibility() }
    })
    wc.on('did-fail-load', (_e, code, desc, failedUrl, isMainFrame) => {
      if (!isMainFrame || code === -3) return // -3 = aborted by a newer navigation or by the user
      if (classifyScheme(failedUrl) === 'ask') { this.externalFrom(failedUrl, t.prevInput ?? 0); return } // "Open in the app" links: no app, no error page
      if (/^https?:/i.test(failedUrl)) t.url = failedUrl
      t.error = { ...friendlyError(desc), bypass: bypassFor(desc, failedUrl) }
      t.loading = false
      if (t.id === this.active) this.syncVisibility()
      sync()
    })
    wc.on('did-change-theme-color', (_e, color) => { t.themeColor = typeof color === 'string' && color.length < 40 ? color : undefined; sync() })
    wc.on('page-favicon-updated', (_e, urls) => this.h.onFavicon?.(wc, urls, t.priv))
    wc.on('focus', () => { if (this.pair?.includes(t.id) && this.active !== t.id) { this.active = t.id; this.lastBySpace.set(t.spaceId, t.id); this.h.onChange() } })
    wc.on('dom-ready', () => {
      if (t.pdf) { t.pdf = undefined; sync() }
      void this.h.onPageReady?.(wc)?.then((pdf) => { if (pdf && t.view === view) { t.pdf = true; sync() } })
      this.maybeAutoTranslate(wc)
    })
    wc.on('did-start-loading', () => { t.loading = true; sync() })
    wc.on('did-stop-loading', () => {
      t.loading = false
      if (t.url !== BLANK && !t.error) {
        void wc.executeJavaScript(INDEX_TEXT, true).then((txt) => {
          if (typeof txt === 'string' && txt) t.content = txt
        }).catch(() => {})
      }
      sync()
    })
    wc.on('did-navigate', (_e, url) => {
      const typed = t.typedNavigation === url
      t.typedNavigation = undefined
      t.url = url
      this.h.onUrl?.(url, wc)
      if (!t.priv) this.h.onVisit(url, t.title, typed)
      if (this.mediaId === t.id) this.mediaId = null // a new page: the old player's media is gone
      sync() })
    wc.on('did-navigate-in-page', (_e, url) => { this.leave = null; t.url = url; this.h.onUrl?.(url, wc); sync() })
    wc.on('audio-state-changed', () => { t.audible = wc.isCurrentlyAudible(); if (t.audible) void this.probeMedia(t, false); sync() })
    const media = () => { if (this.mediaId === t.id) void this.probeMedia(t, false) }
    wc.on('media-paused', media)
    wc.on('media-started-playing', media)
    wc.on('zoom-changed', (_e, dir) => this.zoomOf(wc, dir === 'in' ? 1 : -1)) // Ctrl + mouse wheel; the engine leaves the zooming to us
    wc.on('update-target-url', (_e, url) => { if (url && !t.priv) this.h.onLinkHover?.(this.clean(url), wc.session); void wc.executeJavaScript(linkStatusScript(url)).catch(() => {}) }) // the address under the mouse, like in every browser
    let hung = false
    const answers = (): void => { if (hung) { hung = false; this.h.onHung?.(t.id, false) } }
    wc.on('unresponsive', () => { hung = true; this.h.onHung?.(t.id, true) })
    wc.on('responsive', answers)
    wc.once('destroyed', answers)
    wc.on('render-process-gone', (_e, d) => {
      answers()
      if (t.restarting) { t.restarting = false; setImmediate(() => { if (!wc.isDestroyed()) wc.reload() }); return } // ended on purpose by reloadHung(); a reload asked for before the process is gone gets lost
      if (d.reason === 'clean-exit') return
      t.error = { title: 'Dieser Tab ist abgestürzt', hint: d.reason === 'oom' ? 'Ihm ging der Speicher aus. Lade ihn neu oder schließe andere Tabs.' : 'Sein Prozess wurde beendet. Neu laden holt die Seite zurück.' }
      t.loading = false
      if (t.id === this.active) this.syncVisibility()
      sync()
    })
    // A page that asks "leave this page?" would otherwise block the navigation without a word.
    wc.on('will-prevent-unload', (e) => {
      const leave = this.leave?.wc === wc ? this.leave : null
      this.leave = null
      if (leave?.agreed) { e.preventDefault(); return } // preventDefault = ignore the page's objection
      if (leave && this.h.confirmLeave) { // the page stays for now; after a yes the same step is taken again
        void this.h.confirmLeave().then((ok) => {
          if (!ok || wc.isDestroyed()) return
          this.leave = { ...leave, agreed: true }
          leave.again()
        })
        return
      }
      // Started by the page itself (a link, a form): only a box that waits can still let it through.
      const r = dialog.showMessageBoxSync(this.h.win as never, { type: 'question', buttons: ['Seite verlassen', 'Bleiben'], defaultId: 1, cancelId: 1, title: 'Seite verlassen?', message: 'Diese Seite fragt, ob du sie verlassen willst.', detail: 'Nicht gespeicherte Änderungen können verloren gehen.' })
      if (r === 0) e.preventDefault() // preventDefault = ignore the page's objection
    })
    wc.on('found-in-page', (_e, r) => this.h.onFind({ active: r.activeMatchOrdinal, total: r.matches }))
    wc.on('before-mouse-event', (_e, m) => { if (m.type === 'mouseDown' && m.button === 'left') { this.leave = null; this.h.onPageClick?.(wc, m.x, m.y) } })
    wc.on('before-input-event', (e, input) => {
      if (input.type !== 'keyDown') return
      this.leave = null // what the page does from here is its own doing; our own shortcuts set it again
      if (this.h.onKey(input, wc)) e.preventDefault()
    })
    wc.on('enter-html-full-screen', () => this.h.onFullscreen(true))
    wc.on('leave-html-full-screen', () => this.h.onFullscreen(false))
    wc.on('context-menu', (_e, p) => this.contextMenu(wc, p))
    this.h.win.contentView.addChildView(view)
    view.setVisible(false)
    if (!t.priv) this.h.onViewCreated?.(wc) // extensions stay out of private tabs
  }

  applyAutoTranslation(): void {
    for (const t of this.tabs.values()) if (t.view) this.maybeAutoTranslate(t.view.webContents)
  }

  private maybeAutoTranslate(wc: WebContents): void {
    const target = this.h.translateTarget?.()
    const url = wc.getURL()
    if (!target || !this.h.autoTranslate?.() || !/^https?:/i.test(url) || this.translating.has(wc)) return
    try { if (new URL(url).hostname === 'translate.google.com') return } catch { return }
    this.translating.add(wc)
    void wc.executeJavaScript('document.documentElement?.lang || ""', true).then(async (lang) => {
      if (wc.isDestroyed() || wc.getURL() !== url || !shouldTranslatePage(String(lang), target)) return
      const translated = this.h.translationUrl?.(url, target)
      if (translated && translated !== url) await wc.loadURL(translated)
    }).catch((error) => console.warn('auto translate:', error)).finally(() => this.translating.delete(wc))
  }

  private contextMenu(wc: WebContents, p: Electron.ContextMenuParams): void {
    if (Date.now() < this.suppressMenuUntil) return
    const url = wc.getURL()
    const page = /^https?:/i.test(url)
    const sel = p.selectionText.trim()
    const priv = this.tabs.get(this.idByWc(wc) ?? -1)?.priv ?? false
    const plan = planMenu({
      link: !!p.linkURL, image: p.mediaType === 'image' && !!p.srcURL, media: p.mediaType === 'video' || p.mediaType === 'audio' ? p.mediaType : null,
      selection: sel, editable: p.isEditable, misspelled: !!p.misspelledWord, inFrame: !!p.frameURL && p.frameURL !== url, page,
      password: p.formControlType === 'input-password',
    })
    const parentId = this.idByWc(wc)
    const cmd = (id: string) => () => this.h.runCommand?.(id)
    const copy = (text: string, done: string) => () => { clipboard.writeText(text); this.h.say?.(done) }
    const sep: Electron.MenuItemConstructorOptions = { type: 'separator' }
    const media = (code: string) => () => { void wc.executeJavaScript(`(()=>{const e=document.elementFromPoint(${Math.round(p.x)},${Math.round(p.y)});const m=(e&&e.closest&&e.closest('video,audio'))||document.querySelector('video,audio');if(!m)return;${code}})()`, true).catch(() => {}) }
    const sections: Record<Section, () => Electron.MenuItemConstructorOptions[]> = {
      spelling: () => [
        ...p.dictionarySuggestions.slice(0, 5).map((s2) => ({ label: s2, click: () => wc.replaceMisspelling(s2) })),
        ...(p.dictionarySuggestions.length ? [sep] : []),
        { label: 'Zum Wörterbuch hinzufügen', click: () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord) },
      ],
      edit: () => p.formControlType === 'input-password'
        ? [{ label: 'Einfügen', role: 'paste' }, { label: 'Alles auswählen', role: 'selectAll' }]
        : [
          { label: 'Rückgängig', role: 'undo' }, { label: 'Wiederholen', role: 'redo' }, sep,
          { label: 'Ausschneiden', role: 'cut' }, { label: 'Kopieren', role: 'copy' }, { label: 'Einfügen', role: 'paste' },
          { label: 'Als reinen Text einfügen', role: 'pasteAndMatchStyle' }, { label: 'Alles auswählen', role: 'selectAll' },
        ],
      selection: () => {
        const short = sel.length > 24 ? `${sel.slice(0, 24)}…` : sel
        const kind = selectionKind(sel)
        const calc = selectionResult(sel)
        const out: Electron.MenuItemConstructorOptions[] = [{ label: 'Kopieren', role: 'copy' }]
        if (calc) out.push({ label: `= ${calc} kopieren`, click: copy(calc, 'Ergebnis kopiert') })
        if (kind === 'url') out.push({ label: 'Adresse in neuem Tab öffnen', click: () => this.create(this.clean(sel), false, '', { afterTabId: parentId }) })
        else if (kind === 'email') out.push({ label: 'E-Mail schreiben', click: () => this.openMail(`mailto:${sel}`) })
        else if (kind === 'phone') out.push({ label: 'Nummer kopieren (ohne Leerzeichen)', click: copy(sel.replace(/[^\d+]/g, ''), 'Nummer kopiert') })
        if (kind !== 'url') {
          const searchSpace = parentId === undefined ? this.currentSpace(this.h.spaceId()) : (this.tabs.get(parentId)?.spaceId ?? this.currentSpace(this.h.spaceId()))
          out.push({ label: `"${short}" suchen`, click: () => this.create(this.h.engine(searchSpace).template.replace('%s', encodeURIComponent(sel)), false, '', { afterTabId: parentId, priv }) })
          if (!priv) out.push({ label: `"${short}" privat suchen`, click: () => this.create(this.h.engine(searchSpace).template.replace('%s', encodeURIComponent(sel)), false, '', { priv: true }) })
        }
        // notes also work in local files; a link to a passage only on the web
        if (page || /^file:/i.test(url)) out.push(sep, { label: 'Textstelle markieren', click: () => this.h.onContextHighlight?.(wc, sel, false) }, { label: 'Notiz zur Textstelle', click: () => this.h.onContextHighlight?.(wc, sel, true) }, { label: 'Als Aufgabe merken', click: () => this.h.onContextTask?.(wc, sel) })
        if (page) out.push({ label: 'Link zu dieser Textstelle kopieren', click: () => { const l = textFragmentUrl(url, sel); if (l) copy(l, 'Link zur Textstelle kopiert')(); else this.h.say?.('Für diese Stelle lässt sich kein Link bilden') } })
        return out
      },
      link: () => [
        { label: 'Link in neuem Tab öffnen', click: () => this.create(this.clean(p.linkURL), true, '', { afterTabId: parentId, link: true }) },
        { label: 'Link als Vorschau öffnen', click: () => this.peek(p.linkURL) },
        ...(/^https?:/i.test(p.linkURL) ? [{ label: 'Link in geteilter Ansicht öffnen', click: () => { this.splitWith(this.create(this.clean(p.linkURL), false, '', { afterTabId: parentId, link: true, priv })) } }] : []),
        ...(priv ? [] : [{ label: 'Link in privatem Fenster öffnen', click: () => this.create(this.clean(p.linkURL), false, '', { priv: true }) }]),
        { label: 'Link zur Leseliste', click: () => this.h.readLater?.(this.clean(p.linkURL), p.linkText) },
        { label: 'Link-Adresse kopieren', click: copy(this.clean(p.linkURL), 'Link kopiert') },
        ...(p.linkText.trim() ? [{ label: 'Als Markdown-Link kopieren', click: copy(`[${p.linkText.trim().replace(/[[\]]/g, '')}](${this.clean(p.linkURL)})`, 'Markdown-Link kopiert') }] : []),
      ],
      image: () => [
        { label: 'Bild in neuem Tab öffnen', click: () => this.create(p.srcURL, true, '', { afterTabId: parentId, link: true }) },
        { label: 'Bild kopieren', click: () => { wc.copyImageAt(p.x, p.y); this.h.say?.('Bild kopiert') } },
        ...(/^https?:/i.test(p.srcURL) || (/^file:/i.test(p.srcURL) && /^file:/i.test(url)) ? [{ label: 'Bild bearbeiten', click: () => this.create(p.srcURL, true, '', { afterTabId: parentId, link: true }) }] : []),
        { label: 'Bild zur Notiz', click: () => this.h.onImage?.(wc, 'note', p.srcURL) },
        ...(process.platform === 'win32' ? [{ label: 'Text aus Bild kopieren', click: () => this.h.onImage?.(wc, 'ocr', p.srcURL) }] : []),
        { label: 'Bild speichern', click: () => wc.downloadURL(p.srcURL) },
        { label: 'Bildadresse kopieren', click: copy(p.srcURL, 'Bildadresse kopiert') },
      ],
      media: () => [
        { label: 'Wiedergabe / Pause', click: media('m.paused?m.play():m.pause()') },
        { label: 'Geschwindigkeit', submenu: [0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => ({ label: `${r}×`, click: media(`m.playbackRate=${r}`) })) },
        { label: 'Wiederholen', type: 'checkbox', checked: !!p.mediaFlags.isLooping, click: media('m.loop=!m.loop') },
        { label: p.mediaType === 'video' ? 'Video-Adresse kopieren' : 'Audio-Adresse kopieren', click: copy(p.srcURL, 'Adresse kopiert') },
        ...(p.mediaType === 'video' ? [{ label: 'Notiz an dieser Videostelle', click: () => this.h.onVideoNote?.(wc) }] : []),
        { label: 'Medium speichern', click: () => wc.downloadURL(p.srcURL) },
        ...(p.mediaType === 'video' ? [{ label: 'Bild-in-Bild', click: () => { void wc.executeJavaScript(PIP, true).catch(() => {}) } }] : []),
      ],
      frame: () => [{ label: 'Eingebetteten Rahmen in neuem Tab öffnen', click: () => this.create(p.frameURL, true, '', { afterTabId: parentId, link: true }) }],
      nav: () => [
        { label: 'Zurück', enabled: wc.navigationHistory.canGoBack(), click: () => this.leaving(wc, () => wc.navigationHistory.goBack()) },
        { label: 'Vor', enabled: wc.navigationHistory.canGoForward(), click: () => this.leaving(wc, () => wc.navigationHistory.goForward()) },
        { label: 'Neu laden', click: () => this.leaving(wc, () => wc.reload()) },
      ],
      page: () => [
        { label: this.h.isBookmarked(url) ? 'Lesezeichen entfernen' : 'Lesezeichen setzen', enabled: page, click: () => this.h.runAction?.('bookmark') },
        { label: 'Adresse kopieren', click: copy(url, 'Adresse kopiert') },
        ...(this.h.sourceKnown?.(url) ? [{ label: 'Herkunft öffnen', click: cmd('open_source') }] : []),
        { label: 'Seite speichern unter …', enabled: page, click: () => this.h.runAction?.('save_page') },
        { label: 'Drucken …', click: () => (this.h.print ? this.h.print(wc) : wc.print()) },
      ],
      'page-more': () => [
        { label: 'Element auf dieser Website ausblenden …', click: cmd('hide_element') },
        { label: 'Ausgeblendete Elemente zurücksetzen', click: cmd('reset_hidden') },
        sep,
        { label: 'Leseansicht', click: cmd('reader') },
        { label: 'Seite übersetzen', click: cmd('translate') },
        { label: 'QR-Code dieser Seite', click: cmd('qr_code') },
        { label: 'Zur Leseliste', click: cmd('read_later') },
        { label: 'Archivierte Version', click: cmd('archive') },
        sep,
        { label: 'Bildschirmfoto', click: cmd('screenshot') },
        { label: 'Als PDF speichern', click: cmd('save_pdf') },
        { label: 'Seitenquelltext anzeigen', click: () => this.h.runAction?.('view_source') },
      ],
      inspect: () => [{ label: 'Element untersuchen', click: () => { if (!wc.isDevToolsOpened()) wc.openDevTools({ mode: 'detach' }); wc.inspectElement(p.x, p.y) } }],
    }
    const items: Electron.MenuItemConstructorOptions[] = []
    const push = (group: Electron.MenuItemConstructorOptions[]): void => { if (group.length) { if (items.length) items.push(sep); items.push(...group) } }
    const join = (names: Section[]): Electron.MenuItemConstructorOptions[] => {
      const out: Electron.MenuItemConstructorOptions[] = []
      for (const n of names) { const g = sections[n](); if (g.length) { if (out.length) out.push(sep); out.push(...g) } }
      return out
    }
    const pageGroup: Section[] = ['nav', 'page', 'page-more']
    let folded = false
    for (const s of plan.sections) {
      if (plan.pageInSubmenu && pageGroup.includes(s)) {
        if (!folded) {
          folded = true
          const pageItems = join(pageGroup.filter((n) => n !== 'page-more' && plan.sections.includes(n)))
          if (plan.sections.includes('page-more')) {
            if (pageItems.length) pageItems.push(sep)
            pageItems.push({ label: 'Mehr', submenu: sections['page-more']() })
          }
          push([{ label: 'Seite', submenu: pageItems }])
        }
        continue
      }
      if (s === 'page-more') { push([{ label: 'Mehr', submenu: sections[s]() }]); continue }
      push(sections[s]())
    }
    const language = this.h.translateTarget?.() ?? 'de'
    const localize = (nodes: Electron.MenuItemConstructorOptions[]): Electron.MenuItemConstructorOptions[] => nodes.map((node) => ({
      ...node,
      ...(typeof node.label === 'string' ? { label: translate(language, node.label) } : {}),
      ...(node.submenu ? { submenu: localize(node.submenu as Electron.MenuItemConstructorOptions[]) } : {}),
    }))
    const extra = this.h.extensionMenu?.(wc, p) ?? []
    Menu.buildFromTemplate([...localize(items), ...(extra.length ? [sep, ...extra] : [])]).popup()
  }

  create(input: string = BLANK, focus = true, title = '', o: { priv?: boolean; spaceId?: string; pinId?: string; afterTabId?: number; customTitle?: string; raw?: boolean; typed?: boolean; link?: boolean } = {}): number { // raw: an extension's own address, not something to search for
    if (o.priv && !this.h.priv && this.h.openPrivate) { this.h.openPrivate(input); return -1 }
    if (this.h.priv) o = { ...o, priv: true }
    const t: Tab = { id: nextTabId++, url: BLANK, title, ...(o.customTitle ? { customTitle: o.customTitle } : {}), view: null, lastActive: Date.now(), loading: false, audible: false, spaceId: o.spaceId ?? this.currentSpace(this.h.spaceId()), pinId: o.pinId, priv: !!o.priv }
    this.tabs.set(t.id, t)
    const afterIdx = o.afterTabId !== undefined ? this.order.indexOf(o.afterTabId) : -1
    const after = afterIdx >= 0 ? this.tabs.get(o.afterTabId!) : undefined
    if (after?.groupId && after.spaceId === t.spaceId && !t.priv && !o.pinId) t.groupId = after.groupId // a link opened from a grouped tab stays in the group
    if (afterIdx >= 0) this.order.splice(afterIdx + 1, 0, t.id)
    else this.order.push(t.id)
    if (input !== BLANK) {
      t.url = o.raw ? input : this.resolve(input, t.spaceId)
      if (o.typed) t.typedNavigation = t.url
    }
    if (o.link) t.fromLink = true
    if (o.link && after) t.trail = [...(after.trail ?? []), ...this.history(after)].slice(-12)
    if (!t.priv && !o.pinId && hasPage(t.url)) this.h.onCreated?.(t.id, t.spaceId) // before it shows: the intent's tabs sit together at once
    if (focus && o.link) this.endFullscreen()
    if (focus) this.activate(t.id)
    else {
      if (t.fromLink && hasPage(t.url)) { // opened in the background, but not asleep
        this.makeView(t)
        t.view!.webContents.loadURL(t.url).catch(() => {})
        this.layout() // out of the window again at once: only the page in front is drawn
      }
      this.h.onChange()
    }
    return t.id
  }

  // One tab per open note: this note's tab comes to the front, or one is made.
  openNote(id: string, title: string): void {
    const space = this.currentSpace(this.h.spaceId())
    const tab = this.inSpace(space).find((i) => this.tabs.get(i)!.url === noteUrl(id)) ?? this.createSleeping(noteUrl(id), title, space)
    if (tab !== this.active) this.activate(tab)
    else this.h.onChange()
  }

  // The note tab in front shows another note: same tab, new address.
  showNote(id: string, title: string): boolean {
    const t = this.current()
    if (!t || !isOwnPage(t.url) || t.url === SETTINGS_URL) return false
    t.url = noteUrl(id)
    t.title = title
    t.view?.webContents.send('note-show', id)
    this.h.onChange()
    return true
  }

  titleOwnPage(url: string, title: string): void {
    let changed = false
    for (const t of this.tabs.values()) if (t.url === url && t.title !== title) { t.title = title; changed = true }
    if (changed) this.h.onChange()
  }

  // One settings tab per space: it is brought to the front, or made.
  openSettings(): void {
    const space = this.currentSpace(this.h.spaceId())
    const id = this.inSpace(space).find((i) => this.tabs.get(i)!.url === SETTINGS_URL) ?? this.createSleeping(SETTINGS_URL, 'Einstellungen', space)
    if (id === this.active) return
    this.beforeSettings = this.active
    this.activate(id)
  }

  // The gear a second time, or Escape: back to where the person came from, and the settings tab goes away.
  closeSettings(): void {
    const t = this.current()
    if (t?.url !== SETTINGS_URL) return
    const back = this.beforeSettings === null ? undefined : this.tabs.get(this.beforeSettings)
    if (back && back.spaceId === t.spaceId) this.activate(back.id)
    else this.deselect()
    this.close(t.id)
  }

  // Restore a tab as sleeping: no view, no renderer, until it is activated.
  createSleeping(url: string, title: string, spaceId: string, pinId?: string, lastActive = Date.now(), customTitle?: string, groupId?: string): number {
    const t: Tab = { id: nextTabId++, url, title, ...(customTitle ? { customTitle } : {}), view: null, lastActive, loading: false, audible: false, spaceId, pinId, ...(groupId && !pinId ? { groupId } : {}), priv: false }
    this.tabs.set(t.id, t)
    this.order.push(t.id)
    return t.id
  }

  /** A sleeping tab the pointer rests on, or is pressed on: its page loads in the background, so the click finds it ready. The idle clock starts now. */
  warm(id: number): boolean {
    const t = this.tabs.get(id)
    if (!t || t.view || t.priv || !/^https?:/i.test(t.url)) return false
    t.lastActive = Date.now()
    this.makeView(t)
    t.view!.webContents.loadURL(t.url).catch(() => {})
    this.layout() // out of the window again at once: only the page in front is drawn
    this.h.onChange()
    return true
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

  // Looks through all frames (players are often embedded) for the page's sound or video.
  // shortcut: media outside the DOM (new Audio()) is not found, so such a page gets no player; hook play() in the preload if that matters.
  private async probeMedia(t: Tab, toggle: boolean): Promise<void> {
    const view = t.view
    if (!view) return
    for (const frame of view.webContents.mainFrame.framesInSubtree) {
      // a frame may be gone by the time it is asked: that throws at once, not as a rejection
      const ask = async (flip: boolean): Promise<string> => { try { return String(await frame.executeJavaScript(mediaScript(flip), flip)) } catch { return 'none' } }
      let state = await ask(false)
      if (state === 'none') continue
      if (toggle) { const next = await ask(true); if (next !== 'none') state = next }
      if (t.view !== view) return
      this.mediaId = t.id
      t.mediaPaused = state === 'paused'
      this.h.onChange()
      return
    }
    if (this.mediaId === t.id && t.view === view) { this.mediaId = null; this.h.onChange() }
  }

  async toggleMedia(): Promise<void> {
    const t = this.mediaId === null ? undefined : this.tabs.get(this.mediaId)
    if (t) await this.probeMedia(t, true)
  }

  // The speaker icon on a tab is the mute switch. The choice survives a sleep: the view is rebuilt muted.
  toggleMute(id: number): void {
    const t = this.tabs.get(id)
    if (!t) return
    t.muted = !t.muted
    t.view?.webContents.setAudioMuted(t.muted)
    this.h.onChange()
  }

  // The tab in front goes last: closed earlier, its neighbours would be woken one by one only to be closed too.
  private closeAll(ids: number[], silent = false): void {
    for (const id of [...ids].sort((a, b) => Number(a === this.active) - Number(b === this.active))) this.close(id, silent)
  }

  closeOthers(id: number): void {
    const keep = this.tabs.get(id)
    if (!keep) return
    this.closeAll(this.inSpace(keep.spaceId).filter((o) => o !== id && !this.tabs.get(o)?.pinId))
  }

  closeBelow(id: number): void {
    const ref = this.tabs.get(id)
    if (!ref) return
    const ids = this.inSpace(ref.spaceId)
    const idx = ids.indexOf(id)
    if (idx < 0) return
    this.closeAll(ids.slice(idx + 1).filter((o) => !this.tabs.get(o)?.pinId))
  }

  /** The tabs of a space as the tidy-up planner sees them, in tab order. */
  tidyView(spaceId: string): TidyTab[] {
    return this.inSpace(spaceId).flatMap((id) => {
      const t = this.tabs.get(id)
      return t && !t.priv && !isOwnPage(t.url) ? [{ id, url: t.url, pinned: !!t.pinId, active: id === this.active || !!this.pair?.includes(id), keepAwake: !!t.keepAwake || !!this.h.keepAwakeFor?.(t.url), audible: t.audible, lastActive: t.lastActive, grouped: !!t.groupId }] : []
    })
  }

  closeDuplicates(spaceId: string): number {
    const seen = new Set<string>()
    let n = 0
    for (const id of [...this.inSpace(spaceId)]) {
      const t = this.tabs.get(id)
      if (!t || t.url === BLANK || t.pinId) continue
      const key = t.url.replace(/#.*$/, '')
      if (seen.has(key)) { if (id !== this.active) { this.close(id, true); n++ } }
      else seen.add(key)
    }
    return n
  }

  sleepOthers(keepId: number): number {
    let n = 0
    for (const t of this.tabs.values()) {
      if (t.id !== keepId && !this.pair?.includes(t.id) && !t.keepAwake && !t.audible && this.sleep(t.id)) n++
    }
    return n
  }

  renameTab(id: number, name: string): void {
    const t = this.tabs.get(id)
    if (!t) return
    const clean = name.trim().slice(0, 80)
    t.customTitle = clean || undefined
    this.h.onChange()
  }

  duplicate(id: number): void {
    const t = this.tabs.get(id)
    if (t && hasPage(t.url)) this.create(t.url, true, t.title, { priv: t.priv, spaceId: t.spaceId, afterTabId: t.id })
  }

  /** The note pages of this window, for what the notebook has to hear. */
  noteViews(): WebContents[] { return [...this.tabs.values()].flatMap((t) => (t.view && isOwnPage(t.url) ? [t.view.webContents] : [])) }

  owns(wc: WebContents): boolean { return this.idByWc(wc) !== undefined }
  /** The window is going away: its pages go with it. */
  dispose(): void {
    this.syncSoon.cancel()
    this.closePeek()
    const views = [...this.tabs.values()].map((t) => { const v = t.view; t.view = null; return v })
    this.tabs.clear()
    this.order = []
    this.active = null
    this.pair = null
    for (const v of views) v?.webContents.close()
  }
  activateByWc(wc: WebContents): void { const id = this.idByWc(wc); if (id !== undefined) this.activate(id) }
  closeByWc(wc: WebContents): void { const id = this.idByWc(wc); if (id !== undefined) this.close(id) }

  /** The search address of a space, `%s` for the query. */
  engineTemplate(spaceId?: string): string { return this.h.engine(spaceId).template }

  private resolve(input: string, spaceId?: string): string {
    const e = this.h.engine(spaceId)
    const url = resolveInput(input, e.template, e.httpsUpgrade, e.keywords)?.url ?? BLANK
    return this.clean(url)
  }

  private clean(url: string): string {
    const cleaned = this.h.cleanLinks?.() === false ? url : cleanUrl(url)
    return applyRewrite(cleaned, this.h.rewrites?.() ?? [])
  }

  // A mailto: link goes to the chosen webmail, or to the system's mail app when none is set.
  openMail(url: string): void {
    const target = mailUrl(url, this.h.mailTemplate?.() ?? '')
    if (target) this.create(target, true)
    else void shell.openExternal(url)
  }

  activate(id: number): void {
    const t = this.tabs.get(id)
    if (!t) return
    this.closePeek()
    if (this.fullscreen && this.active !== id) this.endFullscreen() // a video's full screen belongs to its tab
    const prev = this.current()
    if (prev && prev !== t) {
      prev.lastActive = Date.now()
      if (prev.view && !prev.priv) this.h.onLeave?.(prev.id, prev.view.webContents)
      if (prev.view && this.h.autoPip?.()) void prev.view.webContents?.executeJavaScript(AUTO_PIP_ENTER, true).catch(() => {})
    }
    if (this.pair && !this.pair.includes(id)) this.pair = null // leaving the pair ends the split
    this.active = id
    this.space = t.spaceId
    this.lastBySpace.set(t.spaceId, id)
    t.lastActive = Date.now()
    if (hasPage(t.url) && !t.view) {
      this.makeView(t)
      t.view!.webContents.loadURL(t.url).catch(() => {})
    } else if (t.view && this.h.autoPip?.()) {
      void t.view.webContents.executeJavaScript(AUTO_PIP_EXIT, true).catch(() => {})
    }
    if (!t.view) this.makeNoteView(t)
    this.h.onFind({ open: false, active: 0, total: 0 })
    if (t.view) this.h.onActivated?.(t.view.webContents)
    this.syncVisibility()
    this.h.onChange()
  }

  navigate(input: string, id: number | null = this.active, typed = false): void {
    const t = id === null ? undefined : this.tabs.get(id)
    if (!t) { this.create(input, true, '', { typed }); return }
    const url = this.resolve(input, t.spaceId)
    t.typedNavigation = undefined
    if (url === BLANK) return
    if (typed) t.typedNavigation = url
    if (isOwnPage(t.url)) { t.title = ''; this.destroyView(t) } // the tab turns into a normal page
    t.url = url
    t.lastActive = Date.now()
    const woken = !t.view
    if (woken) this.makeView(t)
    const wc = t.view!.webContents
    this.leaving(wc, () => { wc.loadURL(url).catch(() => {}) })
    if (id === this.active) this.syncVisibility()
    // The tab in front is now a page others can ask for.
    if (woken && id === this.active) this.h.onActivated?.(t.view!.webContents)
    this.h.onChange()
  }

  close(id: number, silent = false): void {
    const t = this.tabs.get(id)
    if (!t) return
    if (hasPage(t.url) && !t.priv) { this.closed.push({ url: t.url, title: t.title }); if (!silent) this.h.onClosed?.(t.title) }
    if (this.closed.length > 50) this.closed.shift()
    const activeBeforeClose = this.active
    const next = activeBeforeClose === id
      ? nextActiveAfterClose(this.inSpace(t.spaceId), id, activeBeforeClose)
      : activeBeforeClose
    this.order = this.order.filter((x) => x !== id)
    this.tabs.delete(id)
    this.pruneGroups()
    if (this.pair?.includes(id)) this.pair = null
    this.destroyView(t)
    this.lastBySpace.delete(t.spaceId)
    if (activeBeforeClose === id && next === null) { // the last tab of the space: nothing replaces it, "Neuer Tab" lights up
      this.active = null
      this.space = t.spaceId
      this.syncVisibility()
      this.h.onChange()
    }
    else if (activeBeforeClose === id) this.activate(next!)
    else this.h.onChange()
    if (t.priv && ![...this.tabs.values()].some((x) => x.priv)) this.h.onPrivateEmpty?.()
  }

  /** The most recently closed tabs, newest first (the undo stack, not consumed). */
  recentlyClosed(n = 4): { url: string; title: string }[] { return this.closed.slice(-n).reverse() }

  reopen(): void {
    const c = this.closed.pop()
    if (c) this.create(c.url, true, c.title)
  }

  private destroyView(t: Tab): void {
    if (!t.view) return
    this.h.win.contentView.removeChildView(t.view)
    // A note page saves what was typed last on its way out.
    t.view.webContents.close({ waitForBeforeUnload: isOwnPage(t.url) })
    t.view = null
  }

  private pinKeep(t: Tab): boolean { return !!t.pinId && !this.h.sleepPinned?.() }

  sleep(id: number): boolean {
    if (id === this.active) return false
    return this.dropView(id)
  }

  private dropView(id: number): boolean {
    const t = this.tabs.get(id)
    if (!t?.view) return false
    this.destroyView(t)
    t.loading = false
    t.audible = false
    if (this.mediaId === id) this.mediaId = null
    this.h.onChange()
    return true
  }

  /** The person unloads a tab by hand. The one in front stays selected and asleep: a click on it wakes it, no jump to a neighbour. */
  unload(id: number): boolean {
    if (this.pair?.includes(id)) this.pair = null
    const done = this.dropView(id)
    this.syncVisibility()
    return done
  }

  // Scanned periodically; the setting is a minimum idle time, so avoid waiting another full minute to apply it.
  sleepIdle(now = Date.now(), awayMs = 0): number {
    if (this.h.autoSleep?.() === false) return 0
    let n = 0
    const pressure = !!this.h.memoryPressure?.()
    for (const t of this.tabs.values()) {
      const minutes = idleMinutes(this.h.sleepAfterMinutes(t.spaceId), this.h.backgroundSleepMinutes?.() ?? 0, awayMs)
      // awake = has a renderer (only those can be put to sleep); keepAwake = the person or a site exception wants it awake.
      const keep = !!t.keepAwake || !!t.fromLink || !!this.h.keepAwakeFor?.(t.url) || this.driven(t) || this.pinKeep(t)
      if (shouldSleep({ active: t.id === this.active || !!this.pair?.includes(t.id), audible: t.audible, loading: t.loading, lastActive: t.lastActive, awake: !!t.view, keepAwake: keep }, now, minutes)) {
        if (this.sleep(t.id)) n++
      } else if (t.view && needsTrim({ active: t.id === this.active || !!this.pair?.includes(t.id), awake: true, lastActive: t.lastActive, trimmedFor: t.trimmedFor }, now, pressure)) {
        t.trimmedFor = t.lastActive
        void this.trim(t.view.webContents)
      }
    }
    return n
  }

  // A tab that stays in the background keeps its page, but not the memory a page only needs while it is looked at:
  // the renderer is told once that the machine is short of memory, so Blink and V8 drop caches and collect garbage. The page itself stays alive.
  private async trim(wc: WebContents): Promise<void> {
    try {
      if (wc.isDestroyed() || wc.debugger.isAttached()) return // a tab someone is debugging is left alone
      wc.debugger.attach('1.3')
      try { await wc.debugger.sendCommand('Memory.simulatePressureNotification', { level: 'critical' }) } finally { if (wc.debugger.isAttached()) wc.debugger.detach() }
    } catch { /* the tab went away, or the page is not ready for a command: nothing to trim */ }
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
    else { // an empty space shows the start page, no tab is made for it
      this.closePeek()
      this.pair = null
      this.active = null
      this.space = spaceId
      this.syncVisibility()
      this.h.onChange()
    }
  }

  moveSpace(from: string, to: string): void {
    if (this.space === from) this.space = to
    for (const t of this.tabs.values()) if (t.spaceId === from) t.spaceId = to
    for (const g of this.groups) if (g.spaceId === from) g.spaceId = to
    this.lastBySpace.delete(from)
  }

  // Drag and drop in the sidebar: put a tab in front of another, or at the end.
  move(id: number, beforeId: number | null): void {
    if (!this.tabs.has(id) || id === beforeId) return
    const rest = this.order.filter((x) => x !== id)
    const at = beforeId === null ? rest.length : rest.indexOf(beforeId)
    if (at < 0) return
    const t = this.tabs.get(id)!
    const g = t.pinId || t.priv ? undefined : groupAfterDrop(rest, beforeId, (x) => this.tabs.get(x)!.groupId)
    rest.splice(at, 0, id)
    this.order = rest
    if (g && this.tabs.get(beforeId!)!.spaceId === t.spaceId) t.groupId = g; else delete t.groupId
    this.pruneGroups()
    this.h.onChange()
  }

  // A whole group dropped in front of a tab: it never lands inside another group's run.
  moveGroupBefore(groupId: string, beforeId: number | null): void {
    const members = this.membersOf(groupId)
    if (!members.length || (beforeId !== null && members.includes(beforeId))) return
    const rest = this.order.filter((x) => !members.includes(x))
    let at = beforeId === null ? rest.length : rest.indexOf(beforeId)
    if (at < 0) return
    const inside = beforeId === null ? undefined : this.tabs.get(beforeId)!.groupId
    while (inside && at > 0 && this.tabs.get(rest[at - 1]!)!.groupId === inside) at--
    rest.splice(at, 0, ...members)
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
    const oldSes = t.view ? this.h.sessionFor(t.priv, t.spaceId, t.pinId) : null
    t.spaceId = spaceId
    delete t.groupId
    this.pruneGroups()
    const newSes = this.h.sessionFor(t.priv, spaceId, t.pinId)
    if (t.view && oldSes !== newSes) {
      this.destroyView(t)
      if (this.active === id && t.url !== BLANK) { this.makeView(t); t.view!.webContents.loadURL(t.url).catch(() => {}); this.syncVisibility() }
    }
    if (this.active === id) this.lastBySpace.set(spaceId, id) // the active tab drags the view into its new space
    this.h.onChange()
  }

  // An essential's tab follows the person into the space it is opened from. Its session does not depend on the space, so the page stays loaded.
  follow(id: number, spaceId: string): void {
    const t = this.tabs.get(id)
    if (!t || t.spaceId === spaceId) return
    if (this.lastBySpace.get(t.spaceId) === id) this.lastBySpace.delete(t.spaceId)
    if (this.pair?.includes(id)) this.pair = null // a split cannot span two spaces
    t.spaceId = spaceId
  }

  // The tab's session changed: drop the page so it loads again with the right cookies.
  recreateView(id: number): void {
    const t = this.tabs.get(id)
    if (!t?.view || isOwnPage(t.url)) return
    this.destroyView(t)
    if (t.id === this.active && t.url !== BLANK) { this.makeView(t); t.view!.webContents.loadURL(t.url).catch(() => {}); this.syncVisibility() }
    this.h.onChange()
  }

  recreateSpaceViews(spaceId: string): void {
    for (const t of this.tabs.values()) {
      if (t.spaceId !== spaceId || t.priv || !t.view || isOwnPage(t.url)) continue
      this.destroyView(t)
      if (t.id === this.active && t.url !== BLANK) { this.makeView(t); t.view!.webContents.loadURL(t.url).catch(() => {}); this.syncVisibility() }
    }
    this.h.onChange()
  }

  // After a remote change removed spaces or pins: tabs fall back to the first space and lose pins that no longer exist.
  reconcile(spaceIds: string[], pinIds: string[]): void {
    for (const t of this.tabs.values()) {
      if (!spaceIds.includes(t.spaceId)) t.spaceId = spaceIds[0]!
      if (t.pinId && !pinIds.includes(t.pinId)) t.pinId = undefined
    }
    this.groups = this.groups.filter((g) => spaceIds.includes(g.spaceId))
    this.pruneGroups()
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
    if (!t) return
    t.pinId = pinId
    if (pinId) { delete t.groupId; this.pruneGroups() } // a pinned tab lives in the pin grid, not in a group
    this.h.onChange()
  }

  // ───── groups ─────
  // A group exists only while a tab of the same space belongs to it.
  private pruneGroups(): void {
    for (const t of this.tabs.values()) {
      if (!t.groupId) continue
      const g = this.groups.find((x) => x.id === t.groupId)
      if (!g || g.spaceId !== t.spaceId) delete t.groupId
    }
    this.groups = this.groups.filter((g) => [...this.tabs.values()].some((t) => t.groupId === g.id))
  }

  restoreGroups(raw: unknown, spaceIds: string[]): void {
    this.groups = parseGroups(raw, spaceIds)
  }

  groupOf(id: number): TabGroup | undefined {
    const gid = this.tabs.get(id)?.groupId
    return gid ? this.groups.find((g) => g.id === gid) : undefined
  }

  groupList(): TabGroup[] {
    return this.groups
  }

  // Puts a tab in a group (existing id) or in a new one (null). Returns the group id, or undefined when the tab cannot be grouped.
  groupTab(id: number, groupId: string | null): string | undefined {
    const t = this.tabs.get(id)
    if (!t || t.priv || t.pinId) return undefined
    let gid = groupId
    if (gid === null) {
      gid = nextGroupId(this.groups)
      this.groups.push({ id: gid, name: '', color: nextGroupColor(this.groups), spaceId: t.spaceId })
    }
    const g = this.groups.find((x) => x.id === gid)
    if (!g || g.spaceId !== t.spaceId) return undefined
    t.groupId = gid
    this.order = placeInGroup(this.order, id, (x) => this.tabs.get(x)!.groupId, gid)
    delete g.collapsed // adding to a group opens it
    this.pruneGroups()
    this.h.onChange()
    return gid
  }

  ungroupTab(id: number): void {
    const t = this.tabs.get(id)
    if (!t?.groupId) return
    delete t.groupId
    this.pruneGroups()
    this.h.onChange()
  }

  ungroup(groupId: string): void {
    for (const t of this.tabs.values()) if (t.groupId === groupId) delete t.groupId
    this.pruneGroups()
    this.h.onChange()
  }

  renameGroup(groupId: string, name: string): void {
    const g = this.groups.find((x) => x.id === groupId)
    if (g) { g.name = cleanGroupName(name); this.h.onChange() }
  }

  setGroupColor(groupId: string, color: string): void {
    const g = this.groups.find((x) => x.id === groupId)
    if (g && isAccent(color)) { g.color = color; this.h.onChange() }
  }

  // The group's run of tabs moves one step up (-1) or down (+1) in its space. Returns false at the edge.
  moveGroup(groupId: string, dir: -1 | 1): boolean {
    const g = this.groups.find((x) => x.id === groupId)
    if (!g) return false
    const next = moveRun(this.order, this.membersOf(groupId), dir, (x) => this.tabs.get(x)!.groupId, (x) => { const t = this.tabs.get(x)!; return t.spaceId === g.spaceId && !t.pinId && !t.priv })
    if (next === this.order) return false
    this.order = next
    this.h.onChange()
    return true
  }

  toggleGroup(groupId: string): void {
    const g = this.groups.find((x) => x.id === groupId)
    if (!g) return
    if (g.collapsed) delete g.collapsed; else g.collapsed = true
    this.h.onChange()
  }

  membersOf(groupId: string): number[] {
    return this.order.filter((id) => this.tabs.get(id)!.groupId === groupId)
  }

  closeGroup(groupId: string): void {
    this.closeAll(this.membersOf(groupId), true)
  }

  sleepGroup(groupId: string): number {
    return this.membersOf(groupId).filter((id) => this.sleep(id)).length
  }

  // ───── page commands ─────
  back(): void { const wc = this.currentWc(); if (wc?.navigationHistory.canGoBack()) this.leaving(wc, () => wc.navigationHistory.goBack()) }
  forward(): void { const wc = this.currentWc(); if (wc?.navigationHistory.canGoForward()) this.leaving(wc, () => wc.navigationHistory.goForward()) }
  reload(): void { const wc = this.currentWc(); if (wc) this.leaving(wc, () => wc.reload()) }
  // A page may object to being left. What the browser itself started can be asked about in our own words and then repeated.
  private leave: { wc: WebContents; again: () => void; agreed?: boolean } | null = null
  private leaving(wc: WebContents, go: () => void): void {
    this.leave = { wc, again: go }
    go()
  }
  stop(): void { this.currentWc()?.stop() }
  /** A page stuck in a loop never gets to a plain reload: its process has to end first. */
  reloadHung(id: number): void {
    const t = this.tabs.get(id), wc = t?.view?.webContents
    if (!t || !wc) return
    t.restarting = true
    wc.forcefullyCrashRenderer()
  }
  zoom(dir: 1 | -1 | 0): void {
    const wc = this.currentWc()
    if (wc) this.zoomOf(wc, dir)
  }
  private zoomOf(wc: WebContents, dir: 1 | -1 | 0): void {
    wc.setZoomLevel(dir === 0 ? 0 : Math.max(-3, Math.min(5, wc.getZoomLevel() + dir * 0.5)))
    this.h.onChange()
  }

  // A link wants to start another program. Only right after a click or key press in the page, and only after the user said yes.
  private externalFrom(url: string, inputAt: number): void {
    if (classifyScheme(url) !== 'ask') return
    if (Date.now() - inputAt > 5000) return
    this.h.onExternal?.(url)
  }
  find(text: string, forward = true, next = false, matchCase = false): void {
    const wc = this.currentWc()
    if (!wc || !text) return
    wc.findInPage(text, { forward, findNext: next, matchCase })
  }
  stopFind(): void { this.currentWc()?.stopFindInPage('clearSelection') }
  // Split view: the active tab plus its neighbour in the same space. Returns false when there is no second tab.
  toggleSplit(): boolean {
    if (this.pair) { this.pair = null; this.syncVisibility(); this.h.onChange(); return true }
    const cur = this.current()
    if (!cur) return false
    const ids = this.inSpace(cur.spaceId).filter((i) => !this.tabs.get(i)!.priv === !cur.priv && !isOwnPage(this.tabs.get(i)!.url))
    if (ids.length < 2 || isOwnPage(cur.url)) return false
    const other = ids[(ids.indexOf(cur.id) + 1) % ids.length]!
    this.pair = [cur.id, other]
    this.ensureView(other)
    this.syncVisibility()
    this.h.onChange()
    return true
  }

  splitPair(): [number, number] | null { return this.pair }

  splitWith(id: number): boolean {
    const cur = this.current()
    const target = this.tabs.get(id)
    if (!cur || !target || cur.id === target.id || cur.spaceId !== target.spaceId || cur.priv !== target.priv || isOwnPage(cur.url) || isOwnPage(target.url)) return false
    this.pair = [cur.id, target.id]
    this.ensureView(cur.id)
    this.ensureView(target.id)
    this.syncVisibility()
    this.h.onChange()
    return true
  }

  swapSplit(): boolean {
    if (!this.pair) return false
    this.pair = [this.pair[1], this.pair[0]]
    this.syncVisibility()
    this.h.onChange()
    return true
  }

  setSplitRatio(r: number): void {
    if (!Number.isFinite(r)) return
    this.splitRatio = Math.max(0.2, Math.min(0.8, r))
    this.layout()
  }

  focusPage(): void { this.currentWc()?.focus() }

  // Closes tabs nobody has looked at for hours. They stay in the reopen list (Ctrl+Shift+T).
  // Pinned, kept-awake, audible and split tabs and the one in front are left alone.
  closeIdle(now = Date.now()): number {
    const hours = this.h.closeAfterHours?.() ?? 0
    if (hours <= 0) return 0
    let n = 0
    for (const t of [...this.tabs.values()]) {
      if (t.id === this.active || this.pair?.includes(t.id) || t.pinId || t.keepAwake || t.audible || t.url === BLANK || this.driven(t)) continue
      if (now - t.lastActive > hours * 3_600_000) { if (!t.priv && hasPage(t.url)) this.h.onFaded?.(t.url, t.customTitle || t.title); this.close(t.id, true); n++ }
    }
    return n
  }

  // ───── peek: a link in a panel over the page. Esc puts it away, Ctrl+Enter keeps it as a tab ─────
  private peekView: { view: WebContentsView; url: string } | null = null

  hasPeek(): boolean { return this.peekView !== null }

  peek(url: string): void {
    if (!/^https?:/i.test(url)) return
    this.closePeek()
    const cur = this.current()
    const view = new WebContentsView({
      webPreferences: { session: this.h.sessionFor(!!cur?.priv, cur?.spaceId ?? this.h.spaceId()), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
    })
    const wc = view.webContents
    this.peekView = { view, url }
    wc.setWindowOpenHandler(({ url: u }) => {
      if (/^https?:/i.test(u)) wc.loadURL(this.clean(u)).catch(() => {})
      return { action: 'deny' }
    })
    wc.on('did-navigate', (_e, u) => { if (this.peekView?.view === view) { this.peekView.url = u; this.h.onChange() } })
    wc.on('before-input-event', (e, input) => {
      if (input.type !== 'keyDown') return
      if (input.key === 'Escape') { e.preventDefault(); this.closePeek() }
      else if (input.key === 'Enter' && input.control) { e.preventDefault(); this.keepPeek() }
    })
    this.h.win.contentView.addChildView(view)
    view.setBorderRadius(this.h.cardRadius?.() ?? PAGE_RADIUS)
    this.h.restack?.()
    this.layoutPeek()
    if (this.h.motion?.()) this.risePeek(view)
    wc.loadURL(this.clean(url)).catch(() => {})
    wc.focus()
    this.h.onChange()
  }

  // A short rise, so the preview arrives instead of popping in. Only the position moves: the page inside never reflows.
  private risePeek(view: WebContentsView): void {
    const start = Date.now()
    const step = (): void => {
      if (this.peekView?.view !== view) return
      const left = Math.max(0, 1 - (Date.now() - start) / 160)
      this.layoutPeek()
      if (!left) return
      const b = view.getBounds()
      view.setBounds({ ...b, y: b.y + Math.round(24 * left ** 3) })
      setTimeout(step, 16)
    }
    step()
  }

  closePeek(): void {
    const p = this.peekView
    if (!p) return
    this.peekView = null
    this.h.win.contentView.removeChildView(p.view)
    p.view.webContents.close()
    this.focusPage()
    this.h.onChange()
  }

  keepPeek(): void {
    const url = this.peekView?.url
    if (!url) return
    this.closePeek()
    this.create(url, true, '', { afterTabId: this.active ?? undefined })
  }

  private layoutPeek(): void {
    if (!this.peekView) return
    const r = this.rect
    const dx = Math.round(r.width * 0.06)
    const dy = Math.round(r.height * 0.04)
    this.peekView.view.setBounds({ x: r.x + dx, y: r.y + dy, width: Math.max(0, r.width - 2 * dx), height: Math.max(0, r.height - 2 * dy) })
  }
}
