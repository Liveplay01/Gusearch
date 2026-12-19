// Gusearch UI, part two: settings pages, search engine picker, start page, interface (API) panel, pinned extensions,
// tooltips, sidebar resizing and the three-dot menu. ui.ts owns the state and hands it over through `Ctx`.
import { ENGINE_ICONS } from './engine-icons.ts'
import { twoStep } from './twostep.ts'
import { ACTIONS, type ActionName } from '../core/actions.ts'
import { label } from '../core/keys.ts'
import { displayUrl } from '../core/address.ts'
import { copyToClipboard } from '../core/clipboard.ts'
import { ENGINES, engineByUrl } from '../core/engines.ts'
import { MAX_START_LINKS, normalizeLinkUrl } from '../core/start.ts'
import { ORIGINAL_LOOK, randomLook, type LookSet } from '../core/looks.ts'
import { mountTour, STATIONS } from './tour.ts'
import { isHex, PRESETS } from '../core/color.ts'
import { repairHasWork, repairNeedsFix } from '../core/repair.ts'
import type { ApiInfo, ConfigState, DefaultBrowserState, ProfileState, RepairId, RepairState, Shelf, ShelfItem, StartData, StartLink, UpdateState } from '../shared/types.ts'
import { float } from './float.ts'
import { translateCurrent } from './i18n.ts'
import { drawBrowser } from './preview.ts'
import { decorateSwitches } from './switches.ts'
import { PANEL_SNAPS, SIDEBAR_SNAPS, snap } from '../core/geometry.ts'

export type Ctx = {
  gus: { invoke: <T = unknown>(ch: string, ...a: unknown[]) => Promise<T>; on: (ch: string, cb: (p: never) => void) => () => void }
  getCfg: () => ConfigState | null
  getScreen: () => string
  syncSegs: () => void
  paintFav: (el: HTMLElement, url: string, letter: string) => void
  setShown: (el: HTMLElement, shown: boolean) => void // show or hide with the shell's enter and exit motion
  motionOn: () => boolean
}

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), props)

const PAGES = ['allgemein', 'aussehen', 'start', 'tabs', 'profil', 'tasten', 'erweiterungen', 'datenschutz', 'sync', 'api', 'daten', 'import', 'erweitert', 'ueber', 'ruhe', 'performance'] as const
export type Page = (typeof PAGES)[number]

// Which shortcut belongs to which control. The tooltip shows it only when appearance.shortcut_hints is on.
const TIP_KEYS: Record<string, ActionName> = {
  'btn-back': 'back', 'btn-fwd': 'forward', 'btn-reload': 'reload', 'btn-sidebar': 'toggle_sidebar', 'btn-sidebar-open': 'toggle_sidebar',
  'btn-star': 'bookmark', 'btn-notes': 'notes', 'btn-settings': 'settings', pill: 'focus_bar',
}
// Engine tiles show the brand mark (bundled, no request), the name is the tooltip and aria-label. Engines without a mark fall back to their initial.
const BG_NAMES: [string, string][] = [['none', 'Schlicht'], ['dawn', 'Morgenrot'], ['ocean', 'Ozean'], ['forest', 'Wald'], ['dusk', 'Dämmerung'], ['graphite', 'Graphit']]

export function mountExtras(ctx: Ctx) {
  const { gus } = ctx
  decorateSwitches()
  const cfg = () => ctx.getCfg()
  const dateLocale = () => cfg()?.config.appearance.language === 'en' ? 'en-US' : 'de-DE'
  const accentHex = (): string => { const a = cfg()?.config.appearance.accent; return a && isHex(a) ? a : PRESETS[a ?? ''] ?? PRESETS.orange! }

  const linkTo = (node: HTMLElement, url: string, always = false): void => {
    node.addEventListener('click', (e) => void gus.invoke('nav:go', url, always || e.ctrlKey || e.metaKey))
    node.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault() }) // no autoscroll cursor
    node.addEventListener('auxclick', (e) => { if (e.button === 1) void gus.invoke('nav:go', url, true) })
  }

  // ───── settings: one page at a time ─────
  let page: Page = 'allgemein'
  let hintN = 0
  // ───── hints: the grey line under a label; live status lines (with an id) already are tied to their control ─────
  document.querySelectorAll<HTMLElement>('#settings .row .lbl > small:not([id]):not([data-live]):not(.bad)').forEach((sm) => {
    sm.id = `hint-${hintN++}`
    sm.closest('.row')?.querySelector<HTMLElement>('[data-set], button, input, select')?.setAttribute('aria-describedby', sm.id) // screen readers and keyboard users get the hint with the control
  })
  // ───── the drawn browser beside "Aussehen": shell.css reshapes it from the same attributes the shell itself carries ─────
  const preview = drawBrowser()
  preview.dataset.scene = 'style'
  $('s-preview').append(preview)
  // ───── settings search: typing shows every matching row of every page, so nobody has to know which page holds it ─────
  const sq = $<HTMLInputElement>('s-search')
  const sections = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('#s-main > section')]
  const clearFilter = (): void => {
    document.querySelectorAll('#s-main [data-nomatch]').forEach((e) => e.removeAttribute('data-nomatch'))
    document.querySelectorAll<HTMLDetailsElement>('#s-main details[data-auto]').forEach((d) => { d.open = false; d.removeAttribute('data-auto') })
    $('settings').removeAttribute('data-searching')
    $('s-none').hidden = true
  }
  const changed = $('s-changed') // "Nur geänderte": the same filter, fed by the data-changed marks of ui.ts renderSettings
  const onlyChanged = (): boolean => changed.getAttribute('aria-pressed') === 'true'
  function filterSettings(): void {
    const q = sq.value.trim().toLowerCase()
    const only = onlyChanged()
    clearFilter()
    if (!q && !only) { showPage(page); return }
    $('settings').setAttribute('data-searching', '')
    document.querySelectorAll<HTMLDetailsElement>('#s-main details:not([open])').forEach((d) => { d.open = true; d.setAttribute('data-auto', '') }) // rows in a closed "Mehr" would count as hidden
    document.querySelectorAll('#settings [data-page-go]').forEach((a) => a.removeAttribute('aria-current'))
    const words = q.split(/\s+/)
    const text = (e: HTMLElement): string => `${e.textContent ?? ''} ${[...e.querySelectorAll('[aria-label]')].map((x) => x.getAttribute('aria-label')).join(' ')}`.toLowerCase()
    let any = false
    for (const s of sections()) {
      s.hidden = false
      const rows = [...s.querySelectorAll<HTMLElement>('.row')].filter((r) => r.offsetParent !== null)
      let hit = false
      for (const r of rows) {
        const t = text(r)
        const ok = (!only || r.hasAttribute('data-changed')) && words.every((w) => t.includes(w) || (s.querySelector('h3')?.textContent ?? '').toLowerCase().includes(w))
        if (ok) hit = true; else r.setAttribute('data-nomatch', '')
      }
      if (!hit) s.setAttribute('data-nomatch', '')
      else { any = true; s.querySelectorAll<HTMLElement>('.lede').forEach((l) => l.setAttribute('data-nomatch', '')) }
    }
    $('s-none').hidden = any
    $('s-main').scrollTop = 0
  }
  sq.addEventListener('input', filterSettings)
  sq.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (sq.value) { sq.value = ''; filterSettings() } else sq.blur() } }) // first Escape clears, second leaves the field, the next one closes the settings

  changed.addEventListener('click', () => { changed.setAttribute('aria-pressed', String(!onlyChanged())); filterSettings() })

  // Former pages that now are a card on another one: menus and commands still ask for them by name.
  const CARD: Partial<Record<Page, [Page, string]>> = { start: ['allgemein', 's-start'], profil: ['import', 's-profil'], sync: ['import', 's-sync'], api: ['erweiterungen', 's-api'], erweitert: ['ueber', 's-anpassen'] }

  function showPage(p: string): void {
    if (sq.value || onlyChanged()) { sq.value = ''; changed.setAttribute('aria-pressed', 'false'); clearFilter() }
    const asked = (PAGES as readonly string[]).includes(p) ? (p as Page) : 'allgemein'
    const [to, card] = CARD[asked] ?? [asked]
    page = to
    $('settings').dataset.at = page
    document.querySelectorAll<HTMLElement>('#s-main > section').forEach((s) => { s.hidden = s.dataset.page !== page })
    document.querySelectorAll<HTMLElement>('#settings [data-page-go]').forEach((a) => { if (a.dataset.pageGo === page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current') })
    $('s-main').scrollTop = 0
    ctx.syncSegs()
    if (page === 'erweiterungen') void renderApi()
    if (page === 'import') { void renderImport(); renderProfiles() }
    if (page === 'allgemein') void renderStartSettings()
    if (page === 'ueber') void loadAbout()
    if (card) $(card).scrollIntoView({ behavior: 'instant', block: 'start' })
  }
  $('settings').addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-page-go]')
    if (!a) return
    e.preventDefault()
    if (a.dataset.pageGo !== page) trail.push(page)
    showPage(a.dataset.pageGo!)
  })
  // The pages clicked through, for Alt+Left and the mouse back button.
  const trail: Page[] = []
  const back = (): boolean => {
    const to = trail.pop()
    if (to) showPage(to)
    return !!to
  }

  // ───── import & export: one button per browser found on this PC, the rest runs the same commands as the menu ─────
  async function renderImport(): Promise<void> {
    const found = await gus.invoke<{ id: string; name: string }[]>('import:detect')
    const msg = $('imp-msg')
    $('imp-browsers').replaceChildren(...found.map((f) => {
      const b = el('button', { type: 'button', className: 'ghost solid', textContent: f.name })
      b.addEventListener('click', async () => {
        b.disabled = true
        msg.classList.remove('bad')
        msg.textContent = 'Importiere …'
        const r = await gus.invoke<{ ok: boolean; error?: string; bookmarks?: number; history?: number; cookies?: number }>('import:run', f.id).catch(() => ({ ok: false, error: 'Import fehlgeschlagen', bookmarks: 0, history: 0, cookies: 0 }))
        msg.textContent = r.ok ? `${r.bookmarks} Lesezeichen und ${r.history} Verlaufseinträge übernommen, Lesezeichen sind angepinnt.${r.cookies ? ` ${r.cookies} Cookies auch, du bleibst angemeldet.` : ''}` : r.error ?? 'Fehler'
        msg.classList.toggle('bad', !r.ok)
        b.disabled = false
      })
      return b
    }))
    if (!found.length) msg.textContent = 'Keinen anderen Browser auf diesem PC gefunden.'
  }
  // Sign-ins from Chrome, Edge or Brave: the steps stay on screen and say when the cookies have arrived.
  let cxRun = 0
  async function startCookieGuide(): Promise<void> {
    const run = ++cxRun
    const msg = $('cx-msg')
    const say = (text: string, bad = false): void => { msg.textContent = text; msg.classList.toggle('bad', bad) }
    $('cx-guide').hidden = false
    const r = await gus.invoke<{ ok: boolean; error?: string }>('cookies:ext-start')
    if (run !== cxRun) return
    if (!r.ok) return say(r.error ?? 'Geht gerade nicht', true)
    say('Warte auf den anderen Browser …')
    $('cx-guide').scrollIntoView({ block: 'nearest' })
    const count = await gus.invoke<number | null>('cookies:ext-wait')
    if (run !== cxRun) return
    if (count === null) say('Zeit abgelaufen. Klick noch einmal auf „Aus Chrome, Edge, Brave“.', true)
    else say(`Fertig: ${count} Cookies übernommen. Du bist jetzt angemeldet.`)
  }
  $('cx-start').addEventListener('click', () => void startCookieGuide())
  $('cx-copy').addEventListener('click', () => void copyWithFeedback('chrome://extensions', $('cx-copy')))
  $('cx-folder').addEventListener('click', () => void gus.invoke('cookies:ext-folder'))
  $('s-import').addEventListener('click', async (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-cmd]')?.dataset.cmd
    if (!id) return
    await gus.invoke('cmd:run', id)
    await gus.invoke('screen:set', 'settings') // a command leaves the settings; come back to where the button was
  })

  // ───── search engine: a pick list, "Eigene" reveals the address field ─────
  let customEngine = false
  function renderEngines(): void {
    const c = cfg()
    if (!c) return
    const cur = c.config.search.engine
    const custom = !engineByUrl(cur) || customEngine
    const input = $<HTMLInputElement>('engine')
    input.hidden = !custom
    $('engine-name').textContent = custom ? 'Eigene' : engineByUrl(cur)?.name ?? ''
    $('engine-pick').replaceChildren(...ENGINES.map((en) => {
      const b = el('button', { type: 'button', title: en.name })
      const icon = ENGINE_ICONS[en.id]
      if (icon) { b.dataset.logo = ''; b.append(el('img', { src: icon, alt: '', draggable: false })) } else b.textContent = en.name[0] ?? ''
      b.setAttribute('aria-label', en.name)
      b.setAttribute('aria-pressed', String(!custom && en.url === cur))
      b.addEventListener('click', () => { customEngine = false; void gus.invoke('config:set', 'search', 'engine', en.url) })
      return b
    }), (() => {
      const b = el('button', { type: 'button', title: 'Eigene Adresse' })
      b.innerHTML = '<svg class="ico"><use href="#i-plus"/></svg>'
      b.setAttribute('aria-label', 'Eigene Adresse')
      b.setAttribute('aria-pressed', String(custom))
      b.addEventListener('click', () => { customEngine = true; renderEngines(); input.focus() })
      return b
    })())
  }

  // ───── start page ─────
  let startData: StartData | null = null
  let startKey = ''
  let clockTimer: number | undefined
  let wasBlank = false
  async function loadStart(): Promise<StartData | null> {
    const c = cfg()
    if (!c) return startData
    const k = JSON.stringify(c.config.start)
    if (!startData || k !== startKey) { startKey = k; startData = await gus.invoke<StartData>('start:get') }
    return startData
  }
  function tickClock(): void {
    clearTimeout(clockTimer)
    const box = $('start-clock')
    if (box.hidden) return
    const now = new Date()
    const shown = now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
    if (box.textContent && box.textContent !== shown) { // a new minute: the time slides in again
      box.classList.remove('tick')
      void box.offsetWidth
      box.classList.add('tick')
      box.addEventListener('animationend', () => box.classList.remove('tick'), { once: true })
    }
    box.textContent = shown
    clockTimer = window.setTimeout(tickClock, 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds()))
  }
  async function renderStart(blank: boolean): Promise<void> {
    const c = cfg()
    if (!c) return
    const s = c.config.start
    const start = $('start')
    start.dataset.bg = s.background
    const d = await loadStart()
    if (s.background === 'image' && d?.bg) start.style.backgroundImage = `url("${d.bg}")` // CSSOM, allowed under the CSP
    else start.style.removeProperty('background-image')
    $('start-clock').hidden = !s.clock
    tickClock()
    let rows: StartLink[] = []
    if (s.links === 'custom') rows = d?.links ?? []
    else if (s.links === 'bookmarks') rows = (await gus.invoke<{ url: string; title: string }[]>('lib:list', 'bookmark', '')).slice(0, 8).map((r) => ({ title: r.title || displayUrl(r.url), url: r.url }))
    // A fresh profile has no bookmarks: show the sites visited most recently, one per site, so the page is never a blank wall.
    let fromHistory = false
    if (!rows.length && s.links === 'bookmarks' && s.recent) {
      const seen = new Set<string>()
      for (const r of await gus.invoke<{ url: string; title: string }[]>('lib:list', 'history', '')) {
        let host = ''
        try { host = new URL(r.url).host } catch { continue }
        if (seen.has(host) || !/^https?:/.test(r.url)) continue
        seen.add(host)
        rows.push({ title: r.title || displayUrl(r.url), url: r.url })
        if (rows.length >= 8) break
      }
      fromHistory = rows.length > 0
    }
    const shelf = await gus.invoke<Shelf>('start:shelf')
    const shelfEl = $('start-shelf')
    const shelfKey = JSON.stringify(shelf)
    shelfEl.hidden = !shelf.later.length && !shelf.closed.length
    if (shelfEl.dataset.sig !== shelfKey) {
      shelfEl.dataset.sig = shelfKey
      const col = (title: string, items: ShelfItem[]): HTMLElement => {
        const c = el('div', { className: 'shelf-col' })
        c.append(el('h2', { textContent: title }))
        for (const it of items) {
          const b = el('button', { className: 'shelf-item', type: 'button' })
          b.append(el('span', { className: 't', textContent: it.title }), el('span', { className: 'n', textContent: it.note }))
          linkTo(b, it.url)
          b.addEventListener('contextmenu', (e) => {
            e.preventDefault()
            e.stopPropagation()
            void ctx.gus.invoke('menu:start-link', it.url, it.title)
          })
          c.append(b)
        }
        return c
      }
      shelfEl.replaceChildren(...(shelf.later.length ? [col('Für später', shelf.later)] : []), ...(shelf.closed.length ? [col('Zuletzt geschlossen', shelf.closed)] : []))
    }
    const h = new Date().getHours()
    $('start-greet').textContent = h < 5 ? 'Noch wach? Gute Nacht.' : h < 11 ? 'Guten Morgen.' : h < 17 ? 'Guten Tag.' : 'Guten Abend.'
    const hint = $('start-hint')
    hint.hidden = rows.length > 0 || s.links === 'off'
    hint.textContent = rows.length === 0 && s.links === 'bookmarks'
      ? 'Noch leer hier. Deine ersten Lesezeichen setzt du mit dem Stern oben rechts. Strg+L öffnet die Suche überall.'
      : 'Noch leer hier. Tipp etwas ein, danach füllt sich das von selbst. Strg+L öffnet die Suche überall.'
    const proof = $('start-proof')
    const st = await gus.invoke<{ today: number; total: number; since: string; time?: string }>('stats:get')
    const item = (icon: string, text: string, tip: string): HTMLElement => {
      const ico = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      ico.setAttribute('class', 'ico')
      ico.setAttribute('aria-hidden', 'true')
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
      use.setAttribute('href', `#i-${icon}`)
      ico.append(use)
      const it = el('span', { className: 'proof-item', title: tip })
      it.setAttribute('aria-label', tip)
      it.append(ico, text)
      return it
    }
    const bits = [
      st.today ? item('shield', st.today.toLocaleString(dateLocale()), `Heute ${st.today.toLocaleString(dateLocale())} Tracker gestoppt`) : null,
      st.time ? el('span', { className: 'proof-item', textContent: st.time }) : null,
    ].filter((b): b is HTMLElement => !!b)
    proof.hidden = !bits.length
    proof.replaceChildren(...bits)
    proof.title = `Seit ${st.since}: ${st.total.toLocaleString(dateLocale())} Anfragen gestoppt. Alles bleibt auf diesem Rechner.`
    const chips = $('start-chips')
    chips.title = fromHistory ? 'Zuletzt besucht' : ''
    const key = rows.map((r) => `${r.title}\n${r.url}`).join('\n')
    if (chips.dataset.sig !== key) {
      chips.dataset.sig = key
      chips.replaceChildren(...rows.map((r) => {
        const b = el('button', { className: 'chip', type: 'button' })
        const fav = el('span', { className: 'fav' })
        fav.setAttribute('aria-hidden', 'true')
        ctx.paintFav(fav, r.url, (r.title || displayUrl(r.url) || '·').trim().charAt(0))
        b.append(fav, el('span', { textContent: r.title || displayUrl(r.url) }))
        linkTo(b, r.url)
        b.addEventListener('contextmenu', (e) => {
          e.preventDefault()
          e.stopPropagation()
          void ctx.gus.invoke('menu:start-link', r.url, r.title || displayUrl(r.url))
        })
        if (!fromHistory) return b
        // chips that come from the history carry a cross on hover: forget the visit, the next one takes its place
        const wrap = el('span', { className: 'chip-wrap' })
        const x = el('button', { className: 'icon-btn sm chip-x', type: 'button', title: 'Aus dem Verlauf löschen' })
        x.setAttribute('aria-label', `Aus dem Verlauf löschen: ${r.title || displayUrl(r.url)}`)
        x.innerHTML = '<svg class="ico"><use href="#i-x"/></svg>'
        x.addEventListener('click', async () => { await gus.invoke('lib:remove', 'history', r.url); chips.dataset.sig = ''; void renderStart(wasBlank) })
        wrap.append(b, x)
        return wrap
      }))
    }
    wasBlank = blank
  }

  // start page settings: background chips, picture, custom links
  async function renderStartSettings(): Promise<void> {
    const c = cfg()
    if (!c) return
    const s = c.config.start
    const d = await loadStart()
    const hasImg = !!d?.bg
    const names: [string, string][] = [...BG_NAMES, ['image', hasImg ? 'Eigenes Bild' : 'Eigenes Bild wählen …']]
    $('start-bg').replaceChildren(...names.map(([v, name]) => {
      const b = el('button', { textContent: name, type: 'button' })
      if (v !== 'image') { const dot = el('i', { className: 'bg-dot' }); dot.dataset.bg = v; b.prepend(dot) } // the colour itself, not only its name
      b.setAttribute('aria-pressed', String(s.background === v))
      b.addEventListener('click', async () => {
        if (v === 'image' && !hasImg) { await pickImage(); return }
        await gus.invoke('config:set', 'start', 'background', v)
      })
      return b
    }))
    $('start-clear').hidden = !hasImg
    const edit = $('start-links-edit')
    edit.hidden = s.links !== 'custom'
    if (!edit.hidden) renderLinkEditor(d?.links ?? [])
  }
  async function pickImage(): Promise<void> {
    startData = await gus.invoke<StartData>('start:pick-image')
    startKey = ''
    void renderStartSettings()
  }
  $('start-clear').addEventListener('click', async () => { startData = await gus.invoke<StartData>('start:clear-image'); startKey = ''; void renderStartSettings() })
  function renderLinkEditor(links: StartLink[]): void {
    $('start-links-list').replaceChildren(...links.map((l, i) => {
      const row = el('div', { className: 'row' })
      const lbl = el('div', { className: 'lbl' })
      lbl.append(el('b', { textContent: l.title }), el('small', { textContent: displayUrl(l.url) }))
      const rm = el('button', { className: 'ghost', textContent: 'Entfernen', type: 'button' })
      rm.setAttribute('aria-label', `${l.title} entfernen`)
      rm.addEventListener('click', () => void saveLinks(links.filter((_, j) => j !== i)))
      row.append(lbl, rm)
      return row
    }))
    ;($('start-link-add') as HTMLButtonElement).disabled = links.length >= MAX_START_LINKS
  }
  async function saveLinks(links: StartLink[]): Promise<void> {
    startData = await gus.invoke<StartData>('start:links-set', links)
    startKey = JSON.stringify(cfg()?.config.start)
    renderLinkEditor(startData.links)
    void renderStart(wasBlank)
  }
  $('start-link-add').addEventListener('click', async () => {
    const name = $<HTMLInputElement>('start-link-name')
    const url = $<HTMLInputElement>('start-link-url')
    const msg = $('start-link-msg')
    const norm = normalizeLinkUrl(url.value)
    if (!norm) { msg.textContent = 'Das ist keine gültige Adresse (http oder https)'; msg.classList.add('bad'); url.setAttribute('aria-invalid', 'true'); url.focus(); return }
    msg.classList.remove('bad')
    msg.textContent = `Name und Adresse, höchstens ${MAX_START_LINKS}`
    const cur = (await loadStart())?.links ?? []
    await saveLinks([...cur, { title: name.value.trim() || displayUrl(norm), url: norm }])
    name.value = ''
    url.value = ''
  })

  // ───── welcome: first start. A short tour (five stations), then import and look; also reachable as the command "Willkommen" ─────
  const welcome = $('welcome')
  const TOUR = STATIONS.length
  const IMPORT = TOUR + 1
  const LAST = TOUR + 2
  const wStep = { n: 1 }
  const wPicked = new Set<string>()
  let wBusy = false
  let tour: ReturnType<typeof mountTour> | null = null
  function wShow(n: number): void {
    wStep.n = n
    welcome.querySelectorAll<HTMLElement>('.w-step').forEach((e) => { e.hidden = Number(e.dataset.step) !== n })
    $('w-dots').querySelectorAll('i').forEach((d, i) => d.toggleAttribute('data-on', i + 1 === n))
    $('w-back').hidden = n === 1
    $('w-skip').hidden = n === LAST
    $('w-skip').textContent = n <= TOUR ? 'Rundgang überspringen' : 'Überspringen'
    $('w-next').textContent = n === LAST ? 'Los geht\u2019s' : n === IMPORT && wPicked.size ? 'Importieren und weiter' : 'Weiter'
    tour?.show(n)
  }
  function wClose(): void {
    if (welcome.hidden || welcome.hasAttribute('data-leaving')) return
    tour?.show(0)
    ctx.setShown(welcome, false)
    window.setTimeout(() => { if (welcome.hidden) void gus.invoke('ui:top', false) }, ctx.motionOn() ? 170 : 0) // the page may cover the shell again only after the exit has played
    void gus.invoke('welcome:done')
  }
  async function wOpen(): Promise<void> {
    wPicked.clear()
    welcome.querySelectorAll('.w-step[data-tour]').forEach((e) => e.remove())
    tour = mountTour((a) => label(ctx.getCfg()?.config.keys[a] ?? ACTIONS[a]))
    tour.sections.forEach((e) => { e.dataset.tour = ''; welcome.querySelector('.w-step[data-step="6"]')!.before(e) })
    $('w-dots').replaceChildren(...Array.from({ length: LAST }, () => document.createElement('i')))
    const found = await gus.invoke<{ id: string; name: string }[]>('import:detect')
    $('w-msg').textContent = found.length ? '' : 'Keinen anderen Browser auf diesem PC gefunden. Lesezeichen kannst du später mit Strg+L, dann „>“ und „Lesezeichen importieren“ holen.'
    $('w-msg').classList.remove('bad')
    $('w-import').replaceChildren(...found.map((f) => {
      const b = el('button', { type: 'button', textContent: f.name })
      b.setAttribute('aria-pressed', 'false')
      b.addEventListener('click', () => {
        if (wPicked.has(f.id)) wPicked.delete(f.id); else wPicked.add(f.id)
        b.setAttribute('aria-pressed', String(wPicked.has(f.id)))
        wShow(IMPORT)
      })
      return b
    }))
    ctx.setShown(welcome, true)
    void gus.invoke('ui:top', true)
    wShow(1)
    $('w-next').focus()
  }
  async function wNext(): Promise<void> {
    if (wBusy) return
    if (wStep.n === LAST) { wClose(); return }
    if (wStep.n === IMPORT && wPicked.size) {
      wBusy = true
      const msg = $('w-msg')
      msg.classList.remove('bad')
      let bm = 0
      let hi = 0
      const bad: string[] = []
      for (const id of wPicked) {
        msg.textContent = 'Importiere …'
        const r = await gus.invoke<{ ok: boolean; error?: string; bookmarks?: number; history?: number }>('import:run', id)
        if (r.ok) { bm += r.bookmarks ?? 0; hi += r.history ?? 0 } else bad.push(r.error ?? 'Fehler')
      }
      wBusy = false
      if (bad.length) { msg.textContent = bad[0]!; msg.classList.add('bad'); return } // stay: the person can close the other browser and retry
      msg.textContent = `${bm} Lesezeichen und ${hi} Verlaufseinträge übernommen.`
      void renderStart(wasBlank)
      await new Promise((r) => setTimeout(r, 700))
    }
    wShow(wStep.n + 1)
  }
  // ───── Design würfeln, zurück, teilen ─────
  const undoLooks: LookSet[] = []
  let looking = false // one look at a time: two half-applied ones would mix
  async function applyLook(set: LookSet, remember = true): Promise<void> {
    const c = cfg()
    if (!c || looking) return
    looking = true
    if (remember) undoLooks.push(set.map(([s, k]) => [s, k, (c.config as unknown as Record<string, Record<string, string | number | boolean>>)[s]![k]!]))
    $<HTMLButtonElement>('look-undo').disabled = !undoLooks.length
    for (const [s, k, v] of set) await gus.invoke('config:set', s, k, v)
    looking = false
  }
  for (const id of ['look-roll', 'w-roll']) $(id).addEventListener('click', () => void applyLook(randomLook()))
  for (const id of ['look-reset', 'w-original']) $(id).addEventListener('click', () => void applyLook(ORIGINAL_LOOK))
  $('look-undo').addEventListener('click', () => { const last = looking ? undefined : undoLooks.pop(); if (last) void applyLook(last, false) })
  $('look-export').addEventListener('click', () => void gus.invoke('cmd:run', 'export_look'))
  $('look-import').addEventListener('click', () => void gus.invoke('cmd:run', 'import_look'))
  $('w-next').addEventListener('click', () => void wNext())
  $('w-back').addEventListener('click', () => wShow(Math.max(1, wStep.n - 1)))
  $('w-skip').addEventListener('click', () => wShow(wStep.n <= TOUR ? IMPORT : LAST))
  welcome.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); wClose() } })
  gus.on('welcome', () => void wOpen())
  void gus.invoke<{ show: boolean }>('welcome:state').then((r) => { if (r.show) void wOpen() })

  // ───── interface (API) panel ─────
  let apiInfo: ApiInfo | null = null
  async function renderApi(): Promise<void> {
    const c = cfg()
    if (!c) return
    const on = c.config.api.enabled
    $('api-on').hidden = !on
    if (!on) { apiInfo = null; return }
    apiInfo = await gus.invoke<ApiInfo>('api:info')
    const masked = apiInfo.token ? `${'•'.repeat(12)}${apiInfo.token.slice(-4)}` : ''
    const lines = [
      `MCP:        ${apiInfo.mcp}`,
      `REST:       ${apiInfo.url}/v1`,
      `Kopfzeile:  Authorization: Bearer ${masked}`,
    ]
    if (apiInfo.debugUrl) lines.push(`DevTools:   ${apiInfo.debugUrl} (ohne Schlüssel)`)
    lines.push('', `curl -H "Authorization: Bearer <Schlüssel>" ${apiInfo.url}/v1/tabs`)
    $('api-box').textContent = lines.join('\n')
  }
  const flash = (btn: HTMLElement, text: string) => { btn.dataset.label ??= btn.innerHTML; btn.textContent = text; setTimeout(() => { btn.innerHTML = btn.dataset.label ?? '' }, 1800) } // innerHTML: a button with an icon gets it back
  const copyText = (text: string): Promise<boolean> => copyToClipboard(() => gus.invoke('clipboard:copy', text))
  const copyWithFeedback = async (text: string, btn: HTMLElement): Promise<void> => {
    flash(btn, await copyText(text) ? 'Kopiert' : 'Kopieren fehlgeschlagen')
  }
  $('api-copy-mcp').addEventListener('click', () => { if (apiInfo) void copyWithFeedback(apiInfo.mcp, $('api-copy-mcp')) })
  $('api-copy-token').addEventListener('click', () => { if (apiInfo?.token) void copyWithFeedback(apiInfo.token, $('api-copy-token')) })
  twoStep($('api-rotate'), 'Wirklich? Alte Schlüssel enden', () => void gus.invoke<ApiInfo>('api:rotate').then((i) => { apiInfo = i; void renderApi() }))

  // ───── profiles: each one is its own browser, so the list stays plain and explains the restart ─────
  let profileInfo: ProfileState | null = null
  function renderProfiles(): void {
    if (!profileInfo) { void gus.invoke<ProfileState>('profile:state').then((s) => { profileInfo = s; if (page === 'import') renderProfiles() }); return }
    const list = $('profile-list')
    if (list.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement) return // do not rebuild under the cursor
    list.replaceChildren(...profileInfo.list.map((p) => {
      const activeId = profileInfo!.active.id
      const row = el('div', { className: 'row' })
      if (p.id === activeId) row.dataset.active = ''
      const input = Object.assign(document.createElement('input'), { className: 'field', value: p.name, maxLength: 24 })
      input.setAttribute('aria-label', `Name von ${p.name}`)
      input.spellcheck = false
      input.addEventListener('change', () => void gus.invoke('profile:rename', p.id, input.value))
      // the colour marks the profile in the sidebar chip and in the switcher
      const col = Object.assign(document.createElement('input'), { type: 'color', className: 'space-color', value: (p.color ? (isHex(p.color) ? p.color : PRESETS[p.color]!) : accentHex()).toLowerCase(), title: 'Farbe dieses Profils' })
      col.setAttribute('aria-label', `Farbe von ${p.name}`)
      col.dataset.own = p.color ? '1' : ''
      col.addEventListener('change', () => void gus.invoke('profile:color', p.id, col.value.toUpperCase()))
      const clr = Object.assign(document.createElement('button'), { className: 'ghost', textContent: 'Standard', hidden: !p.color, title: 'Farbe des Profils zurücksetzen' })
      clr.addEventListener('click', () => void gus.invoke('profile:color', p.id, ''))
      const active = p.id === activeId
      const sw = Object.assign(document.createElement('button'), { className: 'ghost', textContent: active ? 'Aktiv' : 'Wechseln', disabled: active, title: active ? 'Dieses Profil ist gerade offen' : 'Das Fenster wechselt zu diesem Profil' })
      sw.addEventListener('click', () => void gus.invoke('profile:switch', p.id))
      const rm = Object.assign(document.createElement('button'), {
        className: 'ghost', textContent: 'Löschen',
        disabled: p.id === profileInfo!.defaultId || active,
        title: active ? 'Das offene Profil lässt sich nicht löschen' : p.id === profileInfo!.defaultId ? 'Das Standardprofil bleibt' : 'Profil samt Cookies und Erweiterungen in den Papierkorb legen',
      })
      rm.addEventListener('click', () => void gus.invoke('profile:remove', p.id))
      row.append(input, col, clr, sw, rm)
      return row
    }))
  }
  $('profile-add').addEventListener('click', async () => {
    const i = $<HTMLInputElement>('profile-new')
    if (!i.value.trim()) { i.focus(); return }
    await gus.invoke('profile:create', i.value)
    i.value = ''
    profileInfo = await gus.invoke<ProfileState>('profile:state')
    renderProfiles()
  })
  void gus.invoke<ProfileState>('profile:state').then((s) => { profileInfo = s })
  gus.on('profile', (s: ProfileState) => { profileInfo = s; if (page === 'import') renderProfiles() })

  // ───── about: version, updates, default browser ─────
  let updateInfo: UpdateState | null = null
  let defaultInfo: DefaultBrowserState | null = null
  function renderAbout(u: UpdateState | null = updateInfo, d: DefaultBrowserState | null = defaultInfo): void {
    if (!u) return
    $('about-version').textContent = `Version ${u.current}${u.packaged ? '' : ' (Entwicklung)'}`
    $('update-msg').textContent = u.message || 'Noch nicht geprüft'
    $('update-install').hidden = u.phase !== 'ready'
    const bar = $('update-bar')
    bar.hidden = u.phase !== 'downloading'
    bar.setAttribute('aria-valuenow', String(u.percent))
    bar.querySelector('i')!.style.transform = `scaleX(${u.percent / 100})`
    const showNotes = !!u.notes && (u.phase === 'downloading' || u.phase === 'ready' || u.phase === 'available')
    $('update-notes-row').hidden = !showNotes
    $('update-notes').textContent = showNotes ? u.notes : ''
    const chk = $<HTMLButtonElement>('update-check')
    const busy = u.phase === 'checking' || u.phase === 'available' || u.phase === 'downloading'
    chk.disabled = busy
    chk.textContent = u.phase === 'checking' ? 'Suche …' : u.phase === 'downloading' ? `Lädt … ${u.percent} %` : 'Nach Updates suchen'
    if (!d) return
    $('default-msg').textContent = !d.packaged
      ? 'Nur die installierte Version kann Standardbrowser werden'
      : d.isDefault
        ? 'Gusearch ist Standardbrowser für http und https'
        : d.registered
          ? 'Windows kennt Gusearch. Die Auswahl bleibt einmalig in den Windows-Einstellungen'
          : 'Noch nicht bei Windows angemeldet. Installiere Gusearch und wähle es dann in den Einstellungen'
    $('default-open').hidden = !d.canSet
  }
  async function loadAbout(): Promise<void> {
    const [u, d] = await Promise.all([
      gus.invoke<UpdateState>('update:state'),
      gus.invoke<DefaultBrowserState>('default:status'),
    ])
    updateInfo = u
    defaultInfo = d
    renderAbout()
    void scanRepair()
  }
  $('update-check').addEventListener('click', () => void gus.invoke('update:check'))
  $('update-install').addEventListener('click', () => void gus.invoke('update:install'))
  $('default-open').addEventListener('click', async () => {
    await gus.invoke('default:open')
    window.setTimeout(() => void gus.invoke<DefaultBrowserState>('default:status').then((d) => { defaultInfo = d; renderAbout() }), 1500)
  })
  gus.on('update', (s: UpdateState) => { updateInfo = s; if (page === 'ueber') renderAbout() })

  // ───── repair: known problems of the installed Windows build, with a fix per item ─────
  let repairInfo: RepairState | null = null
  function renderRepair(): void {
    const list = $('repair-list')
    const all = $<HTMLButtonElement>('repair-all')
    if (!repairInfo) {
      $('repair-msg').textContent = 'Bekannte Probleme werden geprüft …'
      list.replaceChildren()
      all.hidden = true
      return
    }
    $('repair-msg').textContent = repairInfo.message
    all.hidden = !repairHasWork(repairInfo.items)
    list.replaceChildren(...repairInfo.items.map((entry) => {
      const row = el('li', { className: 'repair-item' })
      row.dataset.status = entry.status
      const text = el('div', { className: 'lbl' })
      text.append(el('b', { textContent: entry.title }), el('small', { textContent: entry.detail }))
      row.append(text)
      if (repairNeedsFix(entry)) {
        const fix = el('button', { className: 'ghost', type: 'button', textContent: 'Beheben' })
        fix.addEventListener('click', () => void runRepair(entry.id))
        row.append(fix)
      }
      return row
    }))
  }
  async function scanRepair(): Promise<void> {
    const button = $<HTMLButtonElement>('repair-scan')
    $('repair-msg').textContent = 'Bekannte Probleme werden geprüft …'
    button.disabled = true
    let failed = false
    try { repairInfo = await gus.invoke<RepairState>('repair:scan') } catch { repairInfo = null; failed = true }
    button.disabled = false
    renderRepair()
    if (failed) $('repair-msg').textContent = 'Die Prüfung ist fehlgeschlagen. Bitte Gusearch neu starten.'
  }
  async function runRepair(id?: RepairId): Promise<void> {
    $('repair-msg').textContent = id ? 'Problem wird behoben …' : 'Probleme werden behoben …'
    $('repair-all').hidden = true
    document.querySelectorAll<HTMLButtonElement>('#repair-list button').forEach((b) => { b.disabled = true })
    try {
      repairInfo = await gus.invoke<RepairState>('repair:run', id ?? null)
    } catch {
      repairInfo = null
      $('repair-msg').textContent = 'Die Reparatur ist fehlgeschlagen. Bitte Gusearch neu starten.'
      document.querySelectorAll<HTMLButtonElement>('#repair-list button').forEach((b) => { b.disabled = false })
      return
    }
    renderRepair()
  }
  $('repair-scan').addEventListener('click', () => void scanRepair())
  $('repair-all').addEventListener('click', () => void runRepair())
  renderRepair()

  // ───── extensions: each pinned one is a block of its own ─────
  const extEls = new Map<string, HTMLElement>()
  function extensionEl(extId: string): HTMLElement {
    let host = extEls.get(extId)
    if (host) return host
    host = document.createElement('browser-action-list')
    host.setAttribute('alignment', 'bottom right')
    try {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(`.action:not([id="${CSS.escape(extId)}"]) { display: none !important; }
        .action { transition: scale 140ms cubic-bezier(.23,1,.32,1), background-color 140ms; } .action:active { scale: .96; }
        @media (prefers-reduced-motion: reduce) { .action { transition: none; } .action:active { scale: 1; } }`) // this list shows only its own extension
      host.shadowRoot?.adoptedStyleSheets.push(sheet)
    } catch { /* the list then shows every extension */ }
    extEls.set(extId, host)
    return host
  }
  function pinSwitch(extId: string): HTMLElement | null {
    const b = cfg()?.blocks.find((x) => x.id === `ext-${extId}`)
    if (!b) return null
    const sw = el('button', { className: 'switch', type: 'button' })
    sw.dataset.icon = 'pin'
    sw.setAttribute('role', 'switch')
    sw.setAttribute('aria-checked', String(b.enabled))
    sw.setAttribute('aria-label', `${b.name} anpinnen`)
    sw.dataset.tip = 'In der Leiste anzeigen'
    sw.addEventListener('click', () => void gus.invoke('block:toggle', b.id, !b.enabled))
    return sw
  }

  // ───── tooltips: after a pause, name first, shortcut only if the user wants it ─────
  const tip = $('tip')
  let tipTimer: number | undefined
  let tipFor: Element | null = null
  let tipGone = -1e9
  let tipOut: number | undefined
  const dropTip = () => { clearTimeout(tipOut); tipOut = undefined; tip.removeAttribute('data-leaving') }
  const hideTip = () => {
    clearTimeout(tipTimer)
    tipFor = null
    if (tip.hidden || tipOut !== undefined) return
    tipGone = performance.now()
    const gone = () => { dropTip(); tip.hidden = true; float('tip', null) }
    if (document.documentElement.hasAttribute('data-fast')) return gone()
    tip.setAttribute('data-leaving', '')
    tipOut = window.setTimeout(gone, 120) // --dur-exit
  }
  const textOf = (t: HTMLElement): string => {
    if (t.hasAttribute('title')) { t.dataset.tip = t.getAttribute('title') ?? ''; t.removeAttribute('title') } // the native tooltip would double up
    return t.dataset.tip || (t.matches('.icon-btn, .pill, .new-tab') ? t.getAttribute('aria-label') ?? '' : '')
  }
  const TIP_SEL = '[title], [data-tip], .icon-btn, .pill, .new-tab'
  const TIP_DELAY = 350 // a label that appears only after a long pause is no label: icons are the thing people hover to learn
  function arm(t: HTMLElement | null, delay: number): void {
    if (t === tipFor) return
    hideTip()
    if (!t || ctx.getScreen() === 'layout' || document.body.hasAttribute('data-moving')) return
    const text = textOf(t)
    if (!text) return
    tipFor = t
    tipTimer = window.setTimeout(() => {
      const c = cfg()
      const act: ActionName | undefined = TIP_KEYS[t.id] ?? (t.classList.contains('new-tab') ? 'new_tab' : undefined)
      tip.replaceChildren(text)
      if (act && c?.config.appearance.shortcut_hints) tip.append(el('kbd', { textContent: label(c.config.keys[act] ?? ACTIONS[act]) }))
      dropTip()
      tip.hidden = false
      const r = t.getBoundingClientRect()
      const w = tip.offsetWidth
      tip.style.left = `${Math.max(4, Math.min(window.innerWidth - w - 4, r.left + r.width / 2 - w / 2))}px`
      const below = r.bottom + 8
      tip.style.top = `${below + tip.offsetHeight > window.innerHeight ? Math.max(4, r.top - tip.offsetHeight - 8) : below}px`
      float('tip', tip)
    }, delay)
  }
  document.addEventListener('mouseover', (e) => { if (e.target instanceof Element) arm(e.target.closest<HTMLElement>(TIP_SEL), performance.now() - tipGone < 500 ? 0 : TIP_DELAY) })
  document.addEventListener('focusin', (e) => { if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) arm(e.target.closest<HTMLElement>(TIP_SEL), 0) }) // keyboard users get the name at once
  for (const ev of ['mousedown', 'wheel', 'blur']) window.addEventListener(ev, hideTip, true)
  window.addEventListener('keydown', (e) => { if (e.key !== 'Tab' && e.key !== 'Shift') hideTip() }, true) // Tab moves focus, which shows the next label; any other key dismisses it
  document.addEventListener('mouseleave', hideTip)

  // ───── sidebar width: drag the seam between sidebar and page ─────
  const seam = $('side-resize')
  const MIN_W = 150
  const MAX_W = 420
  const DEF_W = 196
  const setWidth = (w: number) => document.documentElement.style.setProperty('--side-pref', `${w}px`)
  const clampW = (w: number) => Math.round(Math.max(MIN_W, Math.min(MAX_W, w)))
  let dragging = false
  // Dragging the seam under COLLAPSE_AT turns the sidebar into the icon-only "compact" layout; dragging back out restores it. Only the left sidebar can collapse.
  const COLLAPSE_AT = 100
  const EXPAND_AT = 120
  const setLayout = (l: string) => { void gus.invoke('config:set', 'appearance', 'layout', l) }
  seam.addEventListener('mousedown', (e) => {
    e.preventDefault()
    dragging = true
    seam.setAttribute('data-drag', '')
    document.body.setAttribute('data-resizing', '')
    void gus.invoke('ui:top', true) // the shell view covers the page for a moment, so the drag does not lose the mouse over it
    const start = document.body.dataset.layout ?? 'left'
    const right = start === 'right'
    const base = start === 'compact' ? 'left' : start
    let collapsed = start === 'compact'
    let last = 0
    // the handle is wider than the seam: where it was grabbed stays that far from the edge, so the edge does not jump to the pointer
    const from = (x: number) => (right ? window.innerWidth - x : x)
    const side = document.querySelector('.side')!.getBoundingClientRect()
    const grab = from(e.clientX) - (right ? window.innerWidth - side.left : side.right)
    const move = (ev: MouseEvent) => {
      const raw = from(ev.clientX) - grab
      if (!right) {
        if (!collapsed && raw < COLLAPSE_AT) collapsed = true
        else if (collapsed && raw >= EXPAND_AT) collapsed = false
        document.body.dataset.layout = collapsed ? 'compact' : base
      }
      if (!collapsed) { const s = snap(clampW(raw), SIDEBAR_SNAPS); last = s.width; setWidth(last); showSnap(seam, s.name) }
      else showSnap(seam, 'Minimal')
    }
    const up = () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      dragging = false
      seam.removeAttribute('data-drag')
      showSnap(seam, '')
      document.body.removeAttribute('data-resizing')
      void gus.invoke('ui:top', false)
      const now = collapsed ? 'compact' : base
      if (now !== start) setLayout(now)
      if (!collapsed && last) void gus.invoke('config:set', 'appearance', 'sidebar_width', last)
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  })
  seam.addEventListener('dblclick', () => {
    setWidth(DEF_W)
    if (document.body.dataset.layout === 'compact') setLayout('left')
    void gus.invoke('config:set', 'appearance', 'sidebar_width', DEF_W)
  })
  seam.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const layout = document.body.dataset.layout
    const dir = (e.key === 'ArrowRight' ? 1 : -1) * (layout === 'right' ? -1 : 1)
    const cur = cfg()?.config.appearance.sidebar_width ?? DEF_W
    if (layout === 'compact') { if (dir > 0) setLayout('left'); return }
    if (layout === 'left' && dir < 0 && cur <= MIN_W) { setLayout('compact'); return }
    const w = clampW(cur + dir * 12)
    setWidth(w)
    void gus.invoke('config:set', 'appearance', 'sidebar_width', w)
  })

  // The name of the point the edge has settled on, next to the edge while it is held.
  function showSnap(handle: HTMLElement, name: string): void {
    if (name) handle.dataset.snap = translateCurrent(name)
    else delete handle.dataset.snap
  }

  // ───── extension side panel: its left edge drags like the sidebar's ─────
  const panel = $('panel-resize')
  let panelW = 0 // css pixels; 0 = not on screen
  const uiScale = () => (cfg()?.config.appearance.ui_scale ?? 100) / 100
  const placePanel = (): void => {
    panel.hidden = !panelW
    if (!panelW) return
    const r = $('stage').getBoundingClientRect()
    const notes = $('notes-drawer').hidden ? 0 : $('notes-drawer').offsetWidth + 8
    Object.assign(panel.style, { left: `${r.right - notes - panelW - 4 / uiScale() - 3}px`, top: `${r.top}px`, height: `${r.height}px` })
  }
  gus.on('side-panel', (w: number | null) => { panelW = w ?? 0; placePanel() })
  window.addEventListener('resize', placePanel)
  const applyPanel = (w: number): void => { void gus.invoke('side:width', w) }
  const savePanel = (w: number): void => { void gus.invoke('config:set', 'appearance', 'panel_width', Math.round(Math.max(280, Math.min(900, w)))) }
  panel.addEventListener('mousedown', (e) => {
    e.preventDefault()
    panel.setAttribute('data-drag', '')
    document.body.setAttribute('data-resizing', '')
    void gus.invoke('ui:top', true)
    const r = $('stage').getBoundingClientRect()
    const right = r.right - ($('notes-drawer').hidden ? 0 : $('notes-drawer').offsetWidth + 8)
    let last = 0
    const move = (ev: MouseEvent) => {
      const s = snap(Math.max(280, Math.min(900, right - ev.clientX)), PANEL_SNAPS)
      last = s.width
      showSnap(panel, s.name)
      applyPanel(s.width)
    }
    const up = () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      panel.removeAttribute('data-drag')
      document.body.removeAttribute('data-resizing')
      showSnap(panel, '')
      void gus.invoke('ui:top', false)
      if (last) savePanel(last)
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  })
  panel.addEventListener('dblclick', () => { applyPanel(400); savePanel(400) })
  panel.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const w = Math.max(280, Math.min(900, panelW + (e.key === 'ArrowLeft' ? 20 : -20)))
    applyPanel(w)
    savePanel(w)
  })

  // ───── the three-dot menu ─────
  $('btn-menu').addEventListener('click', () => void gus.invoke('menu:main'))

  showPage(page) // only the first page is visible at the start

  return {
    showPage,
    back,
    forget: (): void => { trail.length = 0 },
    startCookieGuide,
    extensionEl,
    pinSwitch,
    renderStart,
    leftStart: () => { wasBlank = false },
    hideTip,
    flash,
    copyText,
    linkTo,
    /** Called after every config event. */
    onConfig(): void {
      const c = cfg()
      if (!c) return
      document.documentElement.dataset.style = c.glassStyle
      if (!dragging) setWidth(c.config.appearance.sidebar_width)
      renderEngines()
      if (ctx.getScreen() === 'settings') {
        if (page === 'allgemein') void renderStartSettings()
        if (page === 'erweiterungen') void renderApi()
        if (sq.value) filterSettings() // rows that were rebuilt keep their filter
      }
    },
  }
}
