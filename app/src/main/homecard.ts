// The person's own website on the start page: a card below the clock and the shortcuts (tabs.new_tab = "home", tabs.home).
// Websites refuse to be framed, so the card is a page view of its own. The shell draws the frame around it and leaves a hole for it.
import { WebContentsView, type BaseWindow, type ContextMenuParams, type Session, type WebContents } from 'electron'
import { friendlyError } from '../core/errors.ts'
import type { HomeState } from '../shared/types.ts'
import type { Rect } from './tabs.ts'

export type HomeHost = {
  win: BaseWindow
  url: () => string // the address to show right now; empty: the start page is not in front, or has no card
  session: () => Session
  shellOnTop: () => boolean // a menu or dialog of the shell is open: stay below it
  prepare: (wc: WebContents) => void // before the first request
  ready: (wc: WebContents) => void // the page's document is there
  blocked: (url: string) => string | null // focus timer and breathing pause: why this address stays closed
  key: (input: Electron.Input) => boolean
  open: (url: string, background: boolean) => void
  external: (url: string) => void // mailto:, zoommtg: …
  menu: (wc: WebContents, p: ContextMenuParams) => void
  changed: (s: HomeState) => void
}

const KEEP_MS = 5 * 60_000 // out of sight that long: its renderer is freed, the next start page loads it again

export class HomeCard {
  private h: HomeHost
  private view: WebContentsView | null = null
  private from: { url: string; session: Session } | null = null
  private rect: Rect | null = null
  private radius = 0
  private attached = false
  private state: HomeState = { phase: 'loading' }
  private drop: ReturnType<typeof setTimeout> | undefined

  constructor(h: HomeHost) { this.h = h }

  /** Where the shell left room for the card; null: the start page does not show it. */
  place(rect: Rect | null, radius = 0): void {
    this.rect = rect
    this.radius = radius
    this.sync(false)
  }

  /** Shows, moves or hides the card. `raise`: the views are being stacked anew, so it goes above the shell again. */
  sync(raise = true): void {
    if (this.h.win.isDestroyed()) return
    const url = this.rect ? this.h.url() : ''
    if (!url || !this.rect) return this.hide()
    const session = this.h.session()
    if (this.view && (this.from?.url !== url || this.from.session !== session)) this.close()
    clearTimeout(this.drop)
    this.drop = undefined
    const view = this.view ?? this.open(url, session)
    view.setBounds(this.rect)
    view.setBorderRadius(this.radius)
    view.setVisible(this.state.phase !== 'error')
    view.webContents.setAudioMuted(false)
    const area = this.h.win.contentView
    const back = !this.attached
    if (this.state.phase !== 'live' || (back && this.h.shellOnTop())) area.addChildView(view, 0) // it paints behind the shell until there is something to see
    else if ((raise || back) && !this.h.shellOnTop()) area.addChildView(view)
    this.attached = true
  }

  currentUrl(): string { return this.view?.webContents.getURL() || this.from?.url || '' }

  reload(): void {
    const wc = this.view?.webContents
    if (!wc || !this.from) return
    if (this.state.phase !== 'error') { wc.reload(); return }
    this.set({ phase: 'loading' })
    this.sync()
    wc.loadURL(this.from.url).catch(() => {}) // did-fail-load reports it
  }

  dispose(): void { this.close() }

  private set(s: HomeState): void {
    this.state = s
    this.h.changed(s)
  }

  private hide(): void {
    if (!this.view || !this.attached) return
    if (this.state.phase === 'error') return this.close() // the next start page tries again
    this.h.win.contentView.removeChildView(this.view)
    this.attached = false
    this.view.webContents.setAudioMuted(true) // nothing on screen could stop it
    this.drop = setTimeout(() => this.close(), KEEP_MS)
  }

  private close(): void {
    clearTimeout(this.drop)
    this.drop = undefined
    const v = this.view
    this.view = null
    this.from = null
    if (!v) return
    if (this.attached && !this.h.win.isDestroyed()) this.h.win.contentView.removeChildView(v)
    this.attached = false
    v.webContents?.close()
  }

  private open(url: string, session: Session): WebContentsView {
    const view = new WebContentsView({
      webPreferences: {
        session, sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: true, autoplayPolicy: 'document-user-activation-required',
        focusOnNavigation: false, // the first key belongs to the address bar
        disableHtmlFullscreenWindowResize: true, // a video fills the card, not the window
      },
    })
    this.view = view
    this.from = { url, session }
    const wc = view.webContents
    const mine = (): boolean => this.view === view
    let lastInput = 0
    let prevInput = 0 // lastInput as the current navigation found it: did-start-navigation comes before will-navigate
    let target = '' // the link under the mouse or the keyboard focus
    this.h.prepare(wc)
    wc.on('input-event', (_e, ev) => { if (ev.type === 'mouseDown' || ev.type === 'keyDown' || ev.type === 'rawKeyDown' || ev.type === 'touchStart') lastInput = Date.now() })
    wc.on('update-target-url', (_e, u) => { target = u })
    const asked = (at: number): boolean => Date.now() - at < 5000
    wc.setWindowOpenHandler(({ url: u, disposition }) => {
      if (!asked(lastInput)) return { action: 'deny' }
      lastInput = 0 // one window per gesture
      if (/^https?:/i.test(u)) this.h.open(u, disposition === 'background-tab')
      else this.h.external(u)
      return { action: 'deny' }
    })
    // A clicked link opens in full size. Forms, sign-ins and scripts go on inside the card: as a tab they would lose what was sent.
    wc.on('will-navigate', (e) => {
      const byHand = asked(Math.max(lastInput, prevInput))
      if (!/^(https?|file):/i.test(e.url)) { e.preventDefault(); if (byHand) this.h.external(e.url); return }
      if (byHand && e.url === target) { e.preventDefault(); this.h.open(e.url, false) }
    })
    wc.on('did-start-navigation', (d) => {
      if (!d.isMainFrame || d.isSameDocument || !mine()) return
      prevInput = lastInput
      lastInput = 0
      const why = this.h.blocked(d.url)
      if (!why) return
      setImmediate(() => { if (!wc.isDestroyed()) wc.stop() }) // stopping inside this event crashes Electron (see tabs.ts)
      this.set({ phase: 'error', text: why })
    })
    wc.on('dom-ready', () => {
      if (!mine() || !/^(https?|file):/i.test(wc.getURL())) return
      this.h.ready(wc)
      if (this.state.phase === 'loading') this.set({ phase: 'live' })
    })
    wc.on('did-fail-load', (_e, code, desc, _url, isMainFrame) => {
      if (!isMainFrame || code === -3 || !mine()) return // -3 = aborted
      this.set({ phase: 'error', text: friendlyError(desc).title })
    })
    wc.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit' && mine()) this.set({ phase: 'error', text: 'Diese Seite ist abgestürzt' }) })
    wc.on('before-input-event', (e, input) => { if (input.type === 'keyDown' && this.h.key(input)) e.preventDefault() })
    wc.on('context-menu', (_e, p) => this.h.menu(wc, p))
    this.set({ phase: 'loading' })
    wc.loadURL(url).catch(() => {}) // did-fail-load reports it
    return view
  }
}
