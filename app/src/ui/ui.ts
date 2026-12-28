// Gusearch UI: sidebar, topbar, command bar, settings. Vanilla TS; talks to main only through window.gus.
import { ACTION_LABELS, ACTIONS, type ActionName } from '../core/actions.ts'
import { defaults } from '../core/config.ts'
import { fromEvent, label } from '../core/keys.ts'
import { VPN_COUNTRIES } from '../core/vpn.ts'
import { isHex, pageAccent, PRESETS } from '../core/color.ts'
import { applyAccent, applyShape, mountWheel } from './accent.ts'
import { shapeVars } from '../core/looks.ts'
import { WINDOW_RADIUS, roundedCorners } from '../core/geometry.ts'
import { completeDomain, displayUrl, isOwnPage, isSecure, isLocal, noteIdOf, SETTINGS_URL } from '../core/address.ts'
import { offersArchive } from '../core/errors.ts'
import { PARTS, allowedIn, partById, type Zone } from '../core/layout.ts'
import type { TabGroup } from '../core/groups.ts'
import { folderLook, isUnder, pinTree, type PinNode } from '../core/pins.ts'
import { awayFromPin } from '../core/pins.ts'
import { FOLDER_ICONS, MAX_ESSENTIALS, neighbourSpace, type FolderLook, type Pin } from '../core/spaces.ts'
import { mountExtras } from './extras.ts'
import { mountCalm, type Today } from './calm.ts'
import { float } from './float.ts'
import { mountCards } from './cards.ts'
import { isDownload, mountDownloads } from './dlbutton.ts'
import { mountAsk } from './ask.ts'
import { twoStep } from './twostep.ts'
import { dayLabel } from '../core/day.ts'
import { mountMenus } from './menu.ts'
import { mirrorStore, mountWidgets } from './widgets.ts'
import { setLanguage, translateCurrent } from './i18n.ts'
import { mountNotes } from './notes.ts'
import type { BlockInfo, PermissionPrompt, CollectedRow, SyncStatus, SyncGroup, ConfigState, FindState, Screen, ScreenEvent, HomeState, SiteInfoState, Suggestion, TabInfo, TabsState, Toast, ExtDetails, ExtInfo, DragItem, DropTarget } from '../shared/types.ts'

type Gus = { invoke: <T = unknown>(ch: string, ...a: unknown[]) => Promise<T>; on: (ch: string, cb: (p: never) => void) => () => void }
declare global { interface Window { gus: Gus } }
const gus = window.gus
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T
const body = document.body
const root = document.documentElement

// ───── motion helpers: every JS-driven animation asks motionOn() first, so fast mode and reduced motion cost nothing ─────
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const motionOn = () => !root.hasAttribute('data-fast') && !reducedMotion.matches
const EXIT_MS = 120 // same as --dur-exit in tokens.css
// Liquid mode (appearance.liquid): html[data-liquid] is set from the config and never together with fast mode; reduced motion also switches it off.
const liquidOn = () => root.hasAttribute('data-liquid') && !reducedMotion.matches
// A marker that moves is two pills that the goo filter fuses; the filter only runs while data-flow is set, at rest the pill is crisp.
const flowing = new WeakMap<HTMLElement, number>()
function flow(el: HTMLElement, ms = 760): void {
  if (!liquidOn()) return
  clearTimeout(flowing.get(el))
  el.setAttribute('data-flow', '')
  flowing.set(el, window.setTimeout(() => { flowing.delete(el); el.removeAttribute('data-flow') }, ms))
}
let press = { x: 0, y: 0, t: -1e9 } // where the last click was: a new colour scheme spreads from there
addEventListener('pointerdown', (e) => { press = { x: e.clientX, y: e.clientY, t: performance.now() } }, true)
let themeRun: ViewTransition | null = null
// The new scheme grows out of the click as a circle (to dark) or the old one draws back into it (to light), as on gustaff.dev.
function revealScheme(change: () => void, toDark: boolean): void {
  const fresh = performance.now() - press.t < 1500
  const x = fresh ? press.x : innerWidth / 2
  const y = fresh ? press.y : innerHeight / 2
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  const at = ` at ${x}px ${y}px)`
  const circles = [`circle(0px${at}`, `circle(${far}px${at}`]
  root.classList.add('vt-reveal')
  root.classList.toggle('vt-back', !toDark)
  const run = themeRun = document.startViewTransition(change)
  run.ready.then(() => {
    root.animate({ clipPath: toDark ? circles : circles.slice().reverse() }, {
      duration: 650, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'both',
      pseudoElement: toDark ? '::view-transition-new(root)' : '::view-transition-old(root)',
    })
  }).catch(() => {})
  void run.finished.finally(() => { if (themeRun === run) root.classList.remove('vt-reveal', 'vt-back') })
}
// Plays a one-shot CSS class (spin, pop, swap, swap-list) from the start, even if it is still running.
function kick(el: Element, cls: string, ms: number): void {
  if (!motionOn()) return
  el.classList.remove(cls)
  void (el as HTMLElement).offsetWidth // restart the animation
  el.classList.add(cls)
  window.setTimeout(() => el.classList.remove(cls), ms)
}
// Hides or shows an element with a short exit animation (CSS: [data-leaving]). Showing again cancels a running exit.
const leaving = new WeakMap<HTMLElement, number>()
function setShown(el: HTMLElement, shown: boolean, ms = EXIT_MS): void {
  if (!shown && leaving.has(el)) return // already on its way out: let it finish, do not restart the exit
  const t = leaving.get(el)
  if (t !== undefined) { clearTimeout(t); leaving.delete(el); el.removeAttribute('data-leaving') }
  if (shown) { el.hidden = false; return }
  if (el.hidden) return
  if (!motionOn()) { el.hidden = true; return }
  el.setAttribute('data-leaving', '')
  leaving.set(el, window.setTimeout(() => { leaving.delete(el); el.removeAttribute('data-leaving'); el.hidden = true }, ms))
}
// A small swell for a value that just changed (zoom, blocked counter). Script animations beat the CSS ones, so it also works in liquid mode.
function bump(el: Element, peak = 1.2, pseudo?: string): void {
  if (!motionOn()) return
  el.animate([{ scale: 1 }, { scale: peak, offset: 0.35 }, { scale: 1 }], { duration: 360, easing: 'cubic-bezier(.34, 1.56, .64, 1)', ...(pseudo ? { pseudoElement: pseudo } : {}) })
}
// Text that was replaced slides in again instead of changing in place.
function slideIn(el: Element): void {
  if (!motionOn()) return
  el.animate([{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], { duration: 280, easing: 'cubic-bezier(.22, 1, .36, 1)' })
}
// A row that is deleted shrinks away first; the work (and the redraw that follows) waits for it.
async function dismiss(el: HTMLElement, work: () => Promise<unknown> | unknown): Promise<void> {
  if (motionOn()) {
    el.setAttribute('data-closing', '')
    await new Promise((r) => window.setTimeout(r, EXIT_MS + 20))
  }
  await work()
}
// Segmented switches get one sliding thumb behind the pressed button. Hidden ones are measured when they are shown.
function syncSegs(): void {
  document.querySelectorAll<HTMLElement>('.seg').forEach((seg) => {
    if (!seg.offsetParent) return
    let thumb = seg.querySelector<HTMLElement>(':scope > .thumb')
    if (!thumb) { thumb = Object.assign(document.createElement('span'), { className: 'thumb' }); thumb.setAttribute('aria-hidden', 'true'); seg.prepend(thumb) }
    const on = seg.querySelector<HTMLElement>('button[aria-pressed="true"]')
    seg.toggleAttribute('data-thumb', !!on)
    if (!on) return
    if (seg.hasAttribute('data-ready') && thumb.style.getPropertyValue('--x') !== `${on.offsetLeft}px`) flow(thumb)
    thumb.style.setProperty('--x', `${on.offsetLeft}px`)
    thumb.style.setProperty('--w', `${on.offsetWidth}px`)
    thumb.style.setProperty('--y', `${on.offsetTop}px`)
    thumb.style.setProperty('--h', `${on.offsetHeight}px`)
    if (!seg.hasAttribute('data-ready')) requestAnimationFrame(() => requestAnimationFrame(() => seg.setAttribute('data-ready', ''))) // first placement does not slide
  })
}

let tabsState: TabsState = { priv: false, split: null, splitRatio: 0.5, peekUrl: null, spaces: [], pins: [], groups: [], space: '', active: null, tabs: [], canBack: false, canForward: false, bookmarked: false, notes: 0, zoom: 100, blocked: 0, media: null }
let cfg: ConfigState | null = null
const dateLocale = () => cfg?.config.appearance.language === 'en' ? 'en-US' : 'de-DE'
let screen: Screen = 'browse'
let findState: FindState = { open: false, active: 0, total: 0 }

const svg = (id: string) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'ico'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', `#${id}`); s.append(u); return s }
const key = (a: ActionName) => label(cfg?.config.keys[a] ?? ACTIONS[a])
const initial = (t: TabInfo | { title: string; url: string }) => (t.title || displayUrl(t.url) || '·').trim().charAt(0)

// ───── favicons ─────
const favCache = new Map<string, string | null>()
const hostOfUrl = (u: string) => { try { return new URL(u).hostname } catch { return '' } }
function favData(url: string): string | null {
  const host = hostOfUrl(url)
  if (!host) return null
  if (favCache.has(host)) return favCache.get(host) ?? null
  favCache.set(host, null)
  void gus.invoke<string | null>('favicon:get', host).then((d) => { if (d) { favCache.set(host, d); renderTabs(); renderPins() } })
  return null
}
function paintFav(el: HTMLElement, url: string, letter: string): void {
  const d = favData(url)
  if (!d) {
    if (el.childNodes.length === 1 && el.firstChild?.nodeType === Node.TEXT_NODE && el.textContent === letter) return
    el.replaceChildren(letter)
    return
  }
  let img = el.firstElementChild as HTMLImageElement | null
  if (!img || img.tagName !== 'IMG') { img = document.createElement('img'); img.alt = ''; el.replaceChildren(img) }
  if (img.src !== d) img.src = d
}

// Settings pages, start page, API panel, tooltips, sidebar resizing and pinned extensions live in extras.ts.
mountMenus(gus)
mountAsk(gus)
const widgets = mountWidgets(gus, document.getElementById('start')!)
gus.on('widgets-synced', (v: Record<string, string>) => widgets.synced(v))
const calm = mountCalm(window.gus)
const extras = mountExtras({ gus, getCfg: () => cfg, getScreen: () => screen, syncSegs, paintFav, setShown: (el, shown) => setShown(el, shown), motionOn })

// ───── tabs ─────
const tabEls = new Map<number, HTMLElement>()
const tabList = $('tabs')
const newTabBtn = document.createElement('button')
newTabBtn.className = 'new-tab'
newTabBtn.setAttribute('aria-label', 'Neuer Tab')
newTabBtn.append(svg('i-plus'), Object.assign(document.createElement('span'), { textContent: 'Neuer Tab' }))
newTabBtn.addEventListener('click', () => void gus.invoke('tab:new'))

// ───── drag and drop between essentials, pins, folders, groups and tabs ─────
let drag: DragItem | null = null
let dragFrom = 0 // where the drag began, along the list
const horizontal = (): boolean => body.dataset.layout === 'top'
// While something is dragged, a small label beside the pointer says what it becomes when let go.
const dragTag = Object.assign(document.createElement('div'), { className: 'drag-tag', hidden: true })
dragTag.setAttribute('role', 'status')
document.body.append(dragTag)
function tagDrag(e: DragEvent, text: string): void {
  dragTag.hidden = !text
  if (!text) return
  if (dragTag.textContent !== text) dragTag.textContent = text
  const area = tabList.closest('.side')!.getBoundingClientRect() // the page is a view of its own and would hide the label
  const fit = (at: number, from: number, to: number) => Math.max(from + 4, Math.min(to - 4, at))
  dragTag.style.left = `${fit(e.clientX + 12, area.left, area.right - dragTag.offsetWidth)}px`
  dragTag.style.top = `${fit(e.clientY + 16, area.top, area.bottom - dragTag.offsetHeight)}px`
}
function becomes(to: DropTarget): string {
  const k = drag!.kind
  if (to.zone === 'essential') {
    if (k !== 'tab' && k !== 'pin') return ''
    const essentials = tabsState.pins.filter((p) => p.essential)
    return essentials.length >= MAX_ESSENTIALS && !essentials.some((p) => drag!.kind === 'pin' && p.id === drag!.id) ? `${translateCurrent('Essentials sind voll')} (${MAX_ESSENTIALS})` : translateCurrent('Wird Essential')
  }
  if (to.zone === 'pinned') {
    if (tabsState.priv) return ''
    if (k === 'folder' || k === 'group') return translateCurrent('Wird Pin-Ordner')
    return to.folder.length ? `${translateCurrent('Wird angepinnt in')} „${to.folder[to.folder.length - 1]}“` : translateCurrent('Wird angepinnt')
  }
  if (k === 'folder') return translateCurrent('Wird Tab-Gruppe')
  if (k === 'group') return translateCurrent('Bleibt Tab-Gruppe')
  return to.group ? translateCurrent('Wird Tab in Gruppe') : translateCurrent('Wird normaler Tab')
}
document.addEventListener('dragover', (e) => { if (drag && !tabList.contains(e.target as Node) && !$('pins').contains(e.target as Node)) dragTag.hidden = true })
const clearDrop = () => { for (const zone of [tabList, $('pins')]) zone.querySelectorAll('[data-drop]').forEach((e) => e.removeAttribute('data-drop')) }
function movable(el: HTMLElement, item: () => DragItem): void {
  el.draggable = true
  el.addEventListener('dragstart', (e) => {
    e.stopPropagation()
    drag = item()
    e.dataTransfer!.setData('text/plain', 'gusearch') // never an address: another window must not open it
    e.dataTransfer!.effectAllowed = 'move'
    el.classList.add('dragging')
    hideCard()
    dragFrom = horizontal() ? e.clientX : e.clientY
  })
  el.addEventListener('dragend', () => { el.classList.remove('dragging'); endTabDrag() })
}
// Empty essentials and an empty pin area have no place to drop on. They open once something is dragged up to the top,
// not at the start of a drag: the list must not move away under the pointer.
document.addEventListener('dragover', (e) => {
  if (!drag || body.dataset.dragging) return
  const r = tabList.getBoundingClientRect()
  const at = horizontal() ? e.clientX : e.clientY
  if (at < (horizontal() ? r.left : r.top) + 40 && at < dragFrom - 6) { body.dataset.dragging = drag.kind; renderPins() }
})
document.addEventListener('mousedown', () => endTabDrag(), true) // a drag whose row was redrawn never reports its end
function endTabDrag(): void {
  if (!drag) return
  drag = null
  dragTag.hidden = true
  delete body.dataset.dragging
  clearDrop()
  renderPins()
}
function dropItem(item: DragItem, to: DropTarget): void {
  if (to.zone === 'pinned' && to.folder.length) setFolderOpen(to.folder, true) // what was dropped in stays in sight
  void gus.invoke('item:move', item, to)
}
type Hit = { to: DropTarget; el: HTMLElement; mark: 'before' | 'on' }
const pinOfRow = (el: Element | undefined): Pin | undefined => tabsState.pins.find((p) => p.id === (el as HTMLElement | undefined)?.dataset.pin)
const firstInFolder = (path: string[]): Pin | undefined => tabsState.pins.find((p) => !p.essential && p.spaceId === tabsState.space && isUnder(p.folder, path))
function hitAt(e: DragEvent): Hit {
  const at = horizontal() ? e.clientX : e.clientY
  const box = (el: Element): [number, number] => { const r = el.getBoundingClientRect(); return horizontal() ? [r.left, r.width] : [r.top, r.height] }
  const header = (e.target as Element).closest<HTMLElement>('.tab-group')
  if (header && !header.classList.contains('dragging')) { // the middle of a header means "into"
    const [start, size] = box(header)
    if (at > start + size * 0.25 && at < start + size * 0.75) {
      if (header.dataset.folder) return { to: { zone: 'pinned', folder: JSON.parse(header.dataset.folder) as string[] }, el: header, mark: 'on' }
      if (drag!.kind !== 'group') return { to: { zone: 'tabs', group: header.dataset.group! }, el: header, mark: 'on' }
    }
  }
  const [lineAt, lineSize] = box(pinLine)
  const pinned = lineSize > 0 && at < lineAt + (pinLine.hasAttribute('data-empty') ? lineSize : lineSize / 2)
  const next = [...tabList.querySelectorAll<HTMLElement>(':scope > :is(.tab, .tab-group):not([data-closing]):not([hidden]):not(.dragging)')]
    .find((el) => { const [start, size] = box(el); return !!(el.dataset.pin || el.dataset.folder) === pinned && at < start + size / 2 })
  if (pinned) {
    if (!next) return { to: { zone: 'pinned', folder: [] }, el: pinLine, mark: 'before' }
    if (next.dataset.pin) return { to: { zone: 'pinned', folder: pinOfRow(next)?.folder ?? [], before: next.dataset.pin }, el: next, mark: 'before' }
    const path = JSON.parse(next.dataset.folder!) as string[]
    return { to: { zone: 'pinned', folder: path.slice(0, -1), before: firstInFolder(path)?.id }, el: next, mark: 'before' }
  }
  if (!next) return { to: { zone: 'tabs' }, el: newTabBtn, mark: 'before' }
  const before = next.dataset.id ? Number(next.dataset.id) : tabsState.tabs.find((t) => t.groupId === next.dataset.group)?.id
  return { to: { zone: 'tabs', before }, el: next, mark: 'before' }
}
// A link dragged in from a page or another window opens in a new tab. Only the types are readable during the drag, the address when it is dropped.
const outsideDrag = (e: DragEvent): boolean => drag === null && dragItem === null && !!e.dataTransfer && ['text/uri-list', 'text/plain'].some((t) => e.dataTransfer!.types.includes(t))
const droppedUrl = (dt: DataTransfer): string => {
  const list = dt.getData('text/uri-list').split(/\r?\n/).find((l) => l && !l.startsWith('#'))?.trim() ?? ''
  const text = dt.getData('text/plain').trim()
  return /^https?:\/\//i.test(list) ? list : /^https?:\/\/\S+$/i.test(text) ? text : ''
}
tabList.addEventListener('dragover', (e) => {
  if (outsideDrag(e)) { e.preventDefault(); e.dataTransfer!.dropEffect = 'copy'; tabList.setAttribute('data-over', ''); return }
  if (!drag) return
  e.preventDefault()
  clearDrop()
  const hit = hitAt(e)
  hit.el.setAttribute('data-drop', hit.mark)
  tagDrag(e, becomes(hit.to))
})
tabList.addEventListener('dragleave', (e) => { if (!tabList.contains(e.relatedTarget as Node | null)) { tabList.removeAttribute('data-over'); clearDrop() } })
tabList.addEventListener('drop', (e) => {
  tabList.removeAttribute('data-over')
  if (outsideDrag(e)) { e.preventDefault(); const u = droppedUrl(e.dataTransfer!); if (u) void gus.invoke('nav:go', u, true); return }
  if (!drag) return
  e.preventDefault()
  dropItem(drag, hitAt(e).to)
  endTabDrag()
})

// ───── tab groups: a header row above a run of tabs; a collapsed group hides its tabs except the selected one ─────
const groupEls = new Map<string, HTMLElement>()
const groupColor = (c: string): string => (isHex(c) ? c : PRESETS[c] ?? PRESETS.blue!)
function groupEl(g: TabGroup): HTMLElement {
  let el = groupEls.get(g.id)
  if (el) return el
  el = document.createElement('div')
  el.className = 'tab-group'
  el.dataset.group = g.id
  el.tabIndex = 0
  el.setAttribute('role', 'button')
  const chev = svg('i-down')
  chev.classList.add('gchev')
  el.append(chev, Object.assign(document.createElement('span'), { className: 'gdot' }), Object.assign(document.createElement('span'), { className: 'gname' }), Object.assign(document.createElement('span'), { className: 'gcount' }))
  const toggle = () => void gus.invoke('group:toggle', g.id)
  el.addEventListener('click', (e) => { if (!(e.target instanceof HTMLInputElement)) toggle() })
  el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === el) { e.preventDefault(); toggle() } })
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); void gus.invoke('group:menu', g.id) })
  el.addEventListener('dblclick', (e) => { e.preventDefault(); const cur = tabsState.groups.find((x) => x.id === g.id); if (cur) startGroupRename(g.id, cur.name) })
  movable(el, () => ({ kind: 'group', id: g.id }))
  groupEls.set(g.id, el)
  return el
}
function paintGroup(el: HTMLElement, g: TabGroup, n: number): void {
  el.style.setProperty('--gc', groupColor(g.color))
  el.setAttribute('aria-expanded', String(!g.collapsed))
  el.dataset.collapsed = g.collapsed ? 'true' : 'false'
  const label = g.name || 'Gruppe'
  el.setAttribute('aria-label', `${label}, ${n} ${n === 1 ? 'Tab' : 'Tabs'}`)
  setTip(el, `${label}: Klick klappt ${g.collapsed ? 'auf' : 'ein'}, Rechtsklick für mehr`)
  const name = el.querySelector('.gname')!
  if (!name.querySelector('input')) name.textContent = label
  el.querySelector('.gcount')!.textContent = String(n)
}
function startGroupRename(id: string, current: string): void {
  const el = groupEls.get(id)
  const name = el?.querySelector('.gname')
  if (!el || !name) return
  const inp = Object.assign(document.createElement('input'), { className: 'tab-rename-input', value: current, maxLength: 24, placeholder: 'Gruppe' })
  name.replaceChildren(inp)
  inp.focus(); inp.select()
  let done = false
  const finish = (save: boolean) => {
    if (done) return
    done = true
    name.textContent = (save ? inp.value.trim() : current) || 'Gruppe' // the input must leave the DOM first: renderTabs keeps a header that is still being edited
    if (save) void gus.invoke('group:rename', id, inp.value)
    renderTabs()
  }
  inp.addEventListener('click', (e) => e.stopPropagation())
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.key === 'Enter') { e.preventDefault(); finish(true) }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false) }
  })
  inp.addEventListener('blur', () => finish(true))
}
gus.on('group-rename', ({ id, name }: { id: string; name: string }) => {
  if (groupEls.has(id)) startGroupRename(id, name)
  else requestAnimationFrame(() => startGroupRename(id, name)) // the tabs update may land a moment later
})

// One row for a tab and for a pinned tab: data-pin names the pin, data-id the open tab (a closed pin has none).
function rowEl(): HTMLElement {
  const el = document.createElement('div')
  el.className = 'tab'
  el.setAttribute('role', 'tab')
  const fav = Object.assign(document.createElement('span'), { className: 'fav' })
  fav.setAttribute('aria-hidden', 'true')
  const title = Object.assign(document.createElement('span'), { className: 'title' })
  const state = Object.assign(document.createElement('span'), { className: 'state' })
  const close = Object.assign(document.createElement('button'), { className: 'close' })
  close.tabIndex = -1
  const id = (): number | undefined => (el.dataset.id ? Number(el.dataset.id) : undefined)
  const shut = () => { if (id() !== undefined) void gus.invoke('tab:close', id()) }
  const hold = () => { if (body.dataset.layout === 'top' && !el.dataset.pin) { tabList.style.setProperty('--tab-hold', `${el.offsetWidth}px`); tabList.dataset.hold = '' } }
  const unload = () => { if (id() !== undefined) void gus.invoke('tab:unload', id()) }
  // A pinned tab is unloaded first (minus) and only then removed (x). The second click of a double click never removes.
  close.addEventListener('click', async (e) => {
    e.stopPropagation()
    const pin = el.dataset.pin
    if (!pin) { if (e.detail) hold(); return shut() }
    if (el.hasAttribute('data-loaded')) return unload()
    if (e.detail > 1) return
    if (id() !== undefined) await gus.invoke('tab:close', id())
    await gus.invoke('pin:remove', pin)
  })
  state.addEventListener('click', (e) => { if (el.dataset.state === 'audio') { e.stopPropagation(); void gus.invoke('tab:mute', id()) } }) // the speaker doubles as the mute switch
  el.append(fav, title, state, close)
  movable(el, () => (el.dataset.pin ? { kind: 'pin', id: el.dataset.pin } : { kind: 'tab', id: id()! }))
  el.addEventListener('mouseenter', () => {
    const tid = id()
    if (tid === undefined) return
    scheduleCard(el, tid)
    // A sleeping tab about to be clicked: its connection is opened while the pointer is still on the way.
    if (tabsState.tabs.find((x) => x.id === tid)?.sleeping) {
      window.setTimeout(() => { if (el.matches(':hover')) void gus.invoke('tab:hint', tid) }, 120)
    }
  })
  // The press comes about 80 ms before the click: the sleeping tab starts loading with it.
  el.addEventListener('pointerdown', (e) => { const tid = id(); if (e.button === 0 && !(e.target as Element).closest('button') && tid !== undefined && tabsState.tabs.find((x) => x.id === tid)?.sleeping) void gus.invoke('tab:warm', tid) })
  el.addEventListener('mouseleave', hideCard)
  el.addEventListener('mouseover', (e) => { if ((e.target as Element).closest('button, .state:not(:empty)')) hideCard() }) // their tooltip takes the card's place
  el.addEventListener('click', (e) => {
    // The marked icon of a pin that left its page leads back. Not in the narrow bar: there the icon is the whole tab.
    if (el.hasAttribute('data-away') && body.dataset.layout !== 'compact' && (e.target as Element).closest('.fav')) { hideCard(); void gus.invoke('pin:home', id()); return }
    hideCard(); if (el.dataset.pin) void gus.invoke('pin:open', el.dataset.pin); else void gus.invoke('tab:activate', id())
  })
  // Renaming goes through main: it answers after the two activations of the double click, so the page cannot take the caret back.
  el.addEventListener('dblclick', (e) => {
    if ((e.target as Element).closest('button, input, .fav, .state')) return
    if (el.dataset.pin) void gus.invoke('pin:rename-start', el.dataset.pin)
    else void gus.invoke('tab:rename-start', id())
  })
  el.addEventListener('auxclick', (e) => { if (e.button === 1) { if (el.dataset.pin) unload(); else shut() } })
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (el.dataset.pin) void gus.invoke('menu:pin', el.dataset.pin); else void gus.invoke('menu:tab', id()) })
  if (enterNew) el.setAttribute('data-enter', '')
  el.addEventListener('animationend', (e) => { if (e.target === el) el.removeAttribute('data-enter') })
  return el
}

// Not `title`: a repaint would bring the Windows tooltip back over the shell's own (extras.ts reads data-tip).
function setTip(el: HTMLElement, text: string): void { el.removeAttribute('title'); if (text) el.dataset.tip = translateCurrent(text); else delete el.dataset.tip }
const cardShows = (): boolean => !(body.dataset.sidebar === 'hidden' || cfg?.config.appearance.fast_mode) // die Vorschau braucht Platz; bei top/compact steht sie unter dem Tab oder neben der kompakten Leiste

function paintRow(el: HTMLElement, t: TabInfo | undefined, pin?: Pin): void {
  const selected = !!t && t.id === tabsState.active
  const url = t?.url ?? pin!.url
  const split = !!t && !!tabsState.split?.includes(t.id)
  const st = !t ? '' : t.priv ? 'private' : t.audible || t.muted ? 'audio' : split ? 'split' : t.sleeping ? 'sleeping' : ''
  if (t) el.dataset.id = String(t.id); else delete el.dataset.id
  el.setAttribute('aria-selected', String(selected))
  el.tabIndex = selected ? 0 : -1
  if (st) el.dataset.state = st; else delete el.dataset.state
  el.toggleAttribute('data-loading', !!t?.loading)
  el.toggleAttribute('data-muted', !!t?.muted)
  if (t?.age) el.dataset.age = String(t.age); else delete el.dataset.age
  markClaude(el, t?.claude)
  const [fav, title, state, close] = el.children as unknown as HTMLElement[]
  if (isOwnPage(url)) {
    const icon = url === SETTINGS_URL ? 'i-gear' : 'i-note'
    if (fav!.dataset.symbol !== icon) { fav!.dataset.symbol = icon; fav!.replaceChildren(svg(icon)) }
  } else { delete fav!.dataset.symbol; paintFav(fav!, url, initial(t ?? pin!)) }
  // a pinned tab keeps its own name, like a bookmark
  const name = (pin ? pin.title || t?.title : t!.customTitle || t!.title) || displayUrl(url) || 'Neuer Tab'
  if (!title!.querySelector('input')) title!.textContent = name
  // Where the tab card appears, it says all of this: a tooltip on top would be a second bubble.
  setTip(el, t && !t.priv && cardShows() ? '' : t?.customTitle && !pin ? `${t.customTitle} (${t.title || t.url})` : name)
  const loaded = !!pin && !!t && !t.sleeping
  el.toggleAttribute('data-loaded', loaded)
  const away = !!pin && loaded && awayFromPin(t!.url, pin.url)
  el.toggleAttribute('data-away', away)
  setTip(fav!, away ? 'Zurück zur Pin-Seite' : '')
  const closeIcon = loaded ? 'i-minus' : 'i-x'
  if (close!.dataset.icon !== closeIcon) { close!.dataset.icon = closeIcon; close!.replaceChildren(svg(closeIcon)); kick(close!, 'swap', 150) }
  const closeName = !pin ? 'Tab schließen' : loaded ? 'Tab entladen, bleibt angepinnt' : 'Angepinnten Tab entfernen'
  close!.setAttribute('aria-label', closeName)
  setTip(close!, pin ? closeName : '')
  const stateIcon = st === 'private' ? 'i-private' : st === 'audio' ? (t!.muted ? 'i-mute' : 'i-sound') : st === 'split' ? 'i-split' : ''
  if (state!.dataset.icon !== stateIcon) { state!.dataset.icon = stateIcon; state!.replaceChildren(...(stateIcon ? [svg(stateIcon)] : [])) }
  const note = t?.claude ? CLAUDE_NOTE[t.claude] : st === 'sleeping' ? 'Tab schläft' : ''
  if (note) el.setAttribute('aria-description', note); else el.removeAttribute('aria-description')
  setTip(state!, st === 'private' ? 'Privater Tab: Verlauf und Cookies werden nicht gespeichert' : st === 'audio' ? (t!.muted ? 'Tab ist stumm. Klick schaltet den Ton wieder an' : 'Tab spielt Ton. Klick schaltet ihn stumm') : st === 'split' ? 'Teil der geteilten Ansicht' : st === 'sleeping' ? 'Tab schläft und braucht keinen Speicher. Klick weckt ihn' : '')
}

// ───── pinned tabs and their folders ─────
const pinRows = new Map<string, HTMLElement>()
const folderEls = new Map<string, HTMLElement>()
const pinLine = Object.assign(document.createElement('div'), { className: 'pin-line', textContent: 'Zum Anpinnen hierher ziehen' })
pinLine.setAttribute('role', 'separator')
const privNote = Object.assign(document.createElement('div'), { className: 'priv-note' })
privNote.append(svg('i-private'), Object.assign(document.createElement('span'), { textContent: 'Privates Fenster' }))

// Which folders are open is how this PC looks at them, not part of the pins.
const OPEN_FOLDERS = 'gus.open-folders'
const openFolders = new Set<string>((() => { try { return JSON.parse(localStorage.getItem(OPEN_FOLDERS) ?? '[]') as string[] } catch { return [] } })())
const folderKey = (path: string[]): string => JSON.stringify([tabsState.space, ...path])
function setFolderOpen(path: string[], open: boolean): void {
  if (open) for (let i = 1; i <= path.length; i++) openFolders.add(folderKey(path.slice(0, i)))
  else openFolders.delete(folderKey(path))
  folderFolded = true
  localStorage.setItem(OPEN_FOLDERS, JSON.stringify([...openFolders]))
}
function folderEl(path: string[]): HTMLElement {
  const k = folderKey(path)
  let el = folderEls.get(k)
  if (el) return el
  el = document.createElement('div')
  el.className = 'tab-group'
  el.dataset.folder = JSON.stringify(path)
  el.tabIndex = 0
  el.setAttribute('role', 'button')
  const icon = svg('i-folder')
  icon.classList.add('gfold')
  icon.setAttribute('viewBox', '0 0 24 24')
  const emblem = document.createElementNS('http://www.w3.org/2000/svg', 'use')
  for (const [k, v] of [['x', '7'], ['width', '10'], ['height', '10']]) emblem.setAttribute(k!, v!)
  icon.append(emblem)
  el.append(icon, Object.assign(document.createElement('span'), { className: 'gname' }), Object.assign(document.createElement('span'), { className: 'gcount' }))
  const toggle = () => { setFolderOpen(path, !openFolders.has(k)); renderTabs() }
  el.addEventListener('click', (e) => { if (!(e.target instanceof HTMLInputElement)) toggle() })
  el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === el) { e.preventDefault(); toggle() } })
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); void gus.invoke('menu:folder', path) })
  movable(el, () => ({ kind: 'folder', path }))
  folderEls.set(k, el)
  return el
}

function paintFolder(el: HTMLElement, open: boolean, look: FolderLook): void {
  const [base, emblem] = el.querySelectorAll('.gfold use')
  base!.setAttribute('href', open ? '#i-folder-open' : '#i-folder')
  if (look.icon) emblem!.setAttribute('href', `#i-fi-${look.icon}`); else emblem!.removeAttribute('href')
  emblem!.setAttribute('y', open ? '10' : '8')
  if (look.color) el.style.setProperty('--fc', PRESETS[look.color]!); else el.style.removeProperty('--fc')
}

// While a folder is being named, a panel under it offers its symbol and colour.
let editFolderNext: string[] | null = null // asked for by main, possibly before the folder's row exists
let lookPanel: { key: string; el: HTMLElement } | null = null
function lookButtons(path: string[]): HTMLElement[] {
  const button = (part: keyof FolderLook, value: string | undefined, label: string, content: Node) => {
    const b = Object.assign(document.createElement('button'), { type: 'button' })
    b.dataset.part = part
    b.dataset.v = value ?? ''
    b.setAttribute('aria-label', label)
    b.append(content)
    b.addEventListener('click', () => void gus.invoke('folder:look', path, { ...folderLook(tabsState.pins, tabsState.space, path), [part]: value }))
    return b
  }
  const row = (label: string, items: HTMLElement[]) => { const r = document.createElement('div'); r.setAttribute('role', 'group'); r.setAttribute('aria-label', label); r.append(...items); return r }
  const swatch = (color?: string) => { const s = document.createElement('span'); s.className = 'swatch'; if (color) s.style.background = PRESETS[color]!; return s }
  return [
    row('Symbol', [button('icon', undefined, 'Kein Symbol', svg('i-folder')), ...FOLDER_ICONS.map((n) => button('icon', n, `Symbol ${n}`, svg(`i-fi-${n}`)))]),
    row('Farbe', [button('color', undefined, 'Keine Farbe', swatch()), ...Object.keys(PRESETS).map((c) => button('color', c, `Farbe ${c}`, swatch(c)))]),
  ]
}
function markLook(panel: HTMLElement, look: FolderLook): void {
  panel.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((look[b.dataset.part as keyof FolderLook] ?? '') === b.dataset.v)))
}
function editFolder(path: string[]): void {
  const k = folderKey(path), name = folderEls.get(k)?.querySelector<HTMLElement>('.gname')
  if (!name || name.querySelector('input')) return
  const panel = Object.assign(document.createElement('div'), { className: 'folder-look' })
  panel.append(...lookButtons(path))
  lookPanel = { key: k, el: panel }
  renderTabs() // puts the panel under the folder
  const current = path[path.length - 1]!
  renameInline(name, current, (next) => { if (openFolders.has(k)) setFolderOpen([...path.slice(0, -1), next], true); void gus.invoke('folder:rename', path, next) }, panel, () => { lookPanel = null })
}

// `panel`: controls that belong to the field. Focus may move into them without ending the edit.
function renameInline(holder: HTMLElement, current: string, save: (name: string) => void, panel?: HTMLElement, done_?: () => void): void {
  const inp = Object.assign(document.createElement('input'), { className: 'tab-rename-input', value: current, maxLength: 120 })
  holder.replaceChildren(inp)
  inp.focus(); inp.select()
  let done = false
  const finish = (keep: boolean) => {
    if (done) return
    done = true
    holder.textContent = (keep && inp.value.trim()) || current
    if (keep && inp.value.trim() && inp.value.trim() !== current) save(inp.value.trim())
    done_?.()
    renderTabs()
  }
  inp.addEventListener('click', (e) => e.stopPropagation())
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.key === 'Enter') { e.preventDefault(); finish(true) }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false) }
  })
  const left = (e: FocusEvent) => { const to = e.relatedTarget as Node | null; if (to !== inp && !panel?.contains(to)) finish(true) }
  inp.addEventListener('blur', left)
  panel?.addEventListener('focusout', left)
  panel?.addEventListener('mousedown', (e) => e.preventDefault()) // the caret stays in the name
  panel?.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); finish(true) } })
}
gus.on('pin-rename', ({ id }: { id: string }) => {
  const title = pinRows.get(id)?.querySelector<HTMLElement>('.title'), pin = tabsState.pins.find((p) => p.id === id)
  if (title && pin) renameInline(title, pin.title, (name) => void gus.invoke('pin:rename', id, name))
})
gus.on('folder-rename', ({ path }: { path: string[] }) => {
  setFolderOpen(path, true)
  editFolderNext = path
  renderTabs() // if the folder is not there yet, the next tabs update brings it
})

// A closed tab shrinks away, then leaves the DOM; it no longer counts as a tab for focus, drag or keys.
function retire(el: HTMLElement, animate: boolean): void {
  if (!animate) { el.remove(); return }
  el.setAttribute('data-closing', '')
  el.setAttribute('aria-hidden', 'true')
  el.tabIndex = -1
  el.draggable = false
  window.setTimeout(() => el.remove(), EXIT_MS + 60)
}
// Rows of a tab group fold shut and open again instead of jumping. `hidden` is only set once the row is flat.
const foldingRows = new WeakMap<HTMLElement, { hide: boolean; anim: Animation }>()
function fold(el: HTMLElement, hide: boolean, animate: boolean): void {
  const run = foldingRows.get(el)
  if ((run ? run.hide : el.hidden) === hide) return
  run?.anim.cancel()
  foldingRows.delete(el)
  if (!animate || !el.isConnected) { el.hidden = hide; return }
  el.hidden = false
  const flat = body.dataset.layout === 'top'
  const open = flat ? { opacity: 1 } : { height: `${el.offsetHeight}px`, opacity: 1, marginBottom: '0px', overflow: 'hidden' }
  const shut = flat ? { opacity: 0 } : { height: '0px', opacity: 0, marginBottom: '-2px', overflow: 'hidden' }
  const anim = el.animate(hide ? [open, shut] : [shut, open], { duration: 180, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'forwards' })
  foldingRows.set(el, { hide, anim })
  anim.onfinish = () => { foldingRows.delete(el); el.hidden = hide; anim.cancel() }
}
let folderFolded = false // a folder was just opened or closed: rows that leave the list now fold away
let lastSpace: string | null = null
let lastActive: number | null = null
let enterNew = false

function renderTabs(): void {
  const hadFocus = tabList.contains(document.activeElement)
  const shown = tabsState.tabs.filter((t) => t.spaceId === tabsState.space && !t.pinId)
  const pins = tabsState.pins.filter((p) => !p.essential && p.spaceId === tabsState.space)
  const live = new Set(shown.map((t) => t.id))
  const spaceChanged = tabsState.space !== lastSpace // a whole new list fades in as one, its tabs do not each pop in
  const animate = motionOn() && lastSpace !== null && !spaceChanged
  if (spaceChanged && lastSpace !== null) kick(tabList, 'swap-list', 300)
  lastSpace = tabsState.space
  enterNew = animate
  for (const [id, el] of tabEls) if (!live.has(id)) { tabEls.delete(id); retire(el, animate) }

  const list: HTMLElement[] = tabsState.priv ? [privNote] : []
  const activePin = tabsState.tabs.find((t) => t.id === tabsState.active)?.pinId
  const walk = (nodes: PinNode[], depth: number, closed: boolean): void => {
    for (const n of nodes) {
      if ('pin' in n) {
        if (closed && n.pin.id !== activePin) continue // a closed folder still shows the pin in front
        let el = pinRows.get(n.pin.id)
        if (!el) { el = rowEl(); el.dataset.pin = n.pin.id; pinRows.set(n.pin.id, el) }
        el.style.setProperty('--depth', String(depth))
        paintRow(el, tabsState.tabs.find((t) => t.pinId === n.pin.id), n.pin)
        list.push(el)
        continue
      }
      const open = openFolders.has(folderKey(n.path))
      if (!closed) {
        const el = folderEl(n.path)
        const name = n.name, count = pins.filter((p) => isUnder(p.folder, n.path)).length
        el.style.setProperty('--depth', String(depth))
        el.setAttribute('aria-expanded', String(open))
        el.dataset.collapsed = String(!open)
        el.setAttribute('aria-label', `Ordner ${name}, ${count} ${count === 1 ? 'Tab' : 'Tabs'}`)
        setTip(el, `${name}: Klick klappt ${open ? 'ein' : 'auf'}, Rechtsklick für mehr`)
        paintFolder(el, open, folderLook(pins, tabsState.space, n.path))
        const label = el.querySelector('.gname')!
        if (!label.querySelector('input')) label.textContent = name
        el.querySelector('.gcount')!.textContent = String(count)
        list.push(el)
        if (lookPanel?.key === folderKey(n.path)) { markLook(lookPanel.el, folderLook(pins, tabsState.space, n.path)); list.push(lookPanel.el) }
      }
      walk(n.items, depth + 1, closed || !open)
    }
  }
  walk(pinTree(pins), 0, false)
  pinLine.toggleAttribute('data-empty', !pins.length)
  list.push(pinLine)

  const groups = new Map(tabsState.groups.map((g) => [g.id, g]))
  const sizes = new Map<string, number>()
  for (const t of shown) if (t.groupId) sizes.set(t.groupId, (sizes.get(t.groupId) ?? 0) + 1)
  let prevGroup: string | undefined
  for (const t of shown) {
    const g = t.groupId ? groups.get(t.groupId) : undefined
    if (g && g.id !== prevGroup) { const h = groupEl(g); paintGroup(h, g, sizes.get(g.id) ?? 0); list.push(h) }
    prevGroup = g?.id
    let el = tabEls.get(t.id)
    if (!el) { el = rowEl(); tabEls.set(t.id, el) }
    if (g) { el.dataset.group = g.id; el.style.setProperty('--gc', groupColor(g.color)) } else { delete el.dataset.group; el.style.removeProperty('--gc') }
    fold(el, !!g?.collapsed && t.id !== tabsState.active, animate)
    paintRow(el, t)
    list.push(el)
  }
  list.push(newTabBtn)
  newTabBtn.toggleAttribute('data-active', tabsState.active === null) // no tab yet: only "New tab" is highlighted

  const keep = new Set<Element>(list)
  const foldAway = folderFolded && animate
  folderFolded = false
  for (const child of [...tabList.children] as HTMLElement[]) if (!keep.has(child) && !child.hasAttribute('data-closing')) retire(child, foldAway && child.matches('.tab, .tab-group'))
  for (const map of [pinRows, folderEls, groupEls]) for (const [id, el] of map) if (!keep.has(el)) map.delete(id)
  let cursor: Element | null = tabList.firstElementChild // moving only what is out of order keeps running animations and focus intact
  for (const el of list) {
    while (cursor?.hasAttribute('data-closing')) cursor = cursor.nextElementSibling
    if (cursor === el) cursor = cursor.nextElementSibling
    else tabList.insertBefore(el, cursor)
  }

  const activeRow = (): HTMLElement | undefined => (activePin ? pinRows.get(activePin) : tabEls.get(tabsState.active ?? -1))
  const again = refocusTab === null ? undefined : (pinRows.get(refocusTab) ?? tabEls.get(Number(refocusTab)))
  if (editFolderNext && folderEls.has(folderKey(editFolderNext))) { const path = editFolderNext; editFolderNext = null; editFolder(path) }
  if (again) { again.focus(); refocusTab = null }
  else if (hadFocus && document.activeElement === document.body) activeRow()?.focus()
  if (tabsState.active !== lastActive) { lastActive = tabsState.active; activeRow()?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) } // Ctrl+Tab in a long list must not leave the new tab out of sight
}

const CLAUDE_NOTE = { open: 'Claude ist in diesem Tab geöffnet', working: 'Claude arbeitet in diesem Tab' } as const
function markClaude(el: HTMLElement, mark: TabInfo['claude']): void { if (mark) el.dataset.claude = mark; else delete el.dataset.claude }

// ───── tab card: rest the pointer on a tab, see a small picture, the address and the memory it uses ─────
let cardTimer: number | undefined
let cardEl: HTMLElement | null = null
function hideCard(): void {
  clearTimeout(cardTimer)
  const card = cardEl
  cardEl = null
  if (!card || !motionOn()) { card?.remove(); float('card', null); return }
  card.setAttribute('data-leaving', '')
  window.setTimeout(() => { card.remove(); if (!cardEl) float('card', null) }, EXIT_MS)
}
function scheduleCard(tabEl: HTMLElement, id: number): void {
  clearTimeout(cardTimer)
  if (!cardShows()) return
  cardTimer = window.setTimeout(async () => {
    const t = tabsState.tabs.find((x) => x.id === id)
    if (!t || !tabEl.isConnected || !tabEl.matches(':hover')) return
    const info = await gus.invoke<{ thumb: string | null; mb: number | null; sleeping: boolean } | null>('tab:card', id)
    if (!info || !tabEl.matches(':hover') || tabEl.querySelector('button:hover, .state:not(:empty):hover')) return
    hideCard()
    const card = document.createElement('div')
    card.className = 'tab-card'
    if (info.thumb) { const img = document.createElement('img'); img.src = info.thumb; img.alt = ''; card.append(img) }
    const meta = document.createElement('div')
    meta.className = 'meta'
    meta.append(Object.assign(document.createElement('b'), { textContent: t.customTitle || t.title || displayUrl(t.url) || 'Neuer Tab' }), Object.assign(document.createElement('span'), { textContent: displayUrl(t.url) }))
    const note = info.sleeping ? 'schläft, kostet nichts' : info.mb ? `${info.mb} MB` : ''
    if (note) meta.append(Object.assign(document.createElement('span'), { className: 'mem', textContent: note }))
    card.append(meta)
    const side = tabEl.closest('.side') as HTMLElement | null
    const layout = body.dataset.layout
    card.style.width = `${Math.max(120, side ? side.getBoundingClientRect().width - 16 : 200)}px`
    document.body.append(card)
    const r = tabEl.getBoundingClientRect()
    const h = card.offsetHeight
    if (layout === 'top') {
      card.style.left = `${Math.max(8, Math.min(window.innerWidth - card.offsetWidth - 8, r.left + r.width / 2 - card.offsetWidth / 2))}px`
      card.style.top = `${Math.max(8, Math.min(window.innerHeight - h - 8, r.bottom + 4))}px`
    } else if (layout === 'compact' && side) {
      const sr = side.getBoundingClientRect()
      card.style.left = `${sr.right + 8}px`
      card.style.top = `${Math.max(8, Math.min(window.innerHeight - h - 8, r.top))}px`
    } else if (side) {
      const sr = side.getBoundingClientRect()
      card.style.left = `${sr.left + 8}px`
      card.style.top = `${Math.max(8, Math.min(window.innerHeight - h - 8, r.bottom + 4))}px`
    } else {
      card.remove()
      cardEl = null
      return
    }
    cardEl = card
  }, 700)
}
document.addEventListener('mousedown', hideCard, true)

// ───── spaces and pins ─────
const spacesEl = $('spaces')
const pinsEl = $('pins')
const pinEls = new Map<string, HTMLButtonElement>()
let spacesKey = ''
function renderSpaces(): void {
  const { spaces, space } = tabsState
  const key = JSON.stringify([spaces, space])
  if (key === spacesKey) return // rebuilding on every tab update also threw away the keyboard focus
  spacesKey = key
  spacesEl.style.setProperty('--n', String(Math.max(1, spaces.length)))
  const at = String(Math.max(0, spaces.findIndex((s) => s.id === space)))
  if (spacesEl.style.getPropertyValue('--i') !== '' && spacesEl.style.getPropertyValue('--i') !== at) flow(spacesEl.querySelector<HTMLElement>('.mark')!)
  spacesEl.style.setProperty('--i', at)
  const btns = spaces.map((s) => {
    const b = document.createElement('button')
    b.textContent = s.name
    if (s.isolated) {
      const dot = document.createElement('span')
      dot.className = 'space-iso'
      dot.title = 'Eigene Cookies und Logins'
      b.append(dot)
    }
    if (s.color) {
      const dot = document.createElement('span')
      dot.className = 'space-dot'
      dot.style.setProperty('--sc', isHex(s.color) ? s.color : PRESETS[s.color] ?? 'transparent')
      b.prepend(dot)
    }
    b.title = s.isolated ? `${s.name} (eigene Cookies und Logins)` : s.name
    if (s.color) b.style.setProperty('--sc', isHex(s.color) ? s.color : PRESETS[s.color] ?? '')
    b.setAttribute('aria-pressed', String(s.id === space))
    b.addEventListener('click', () => {
      slide = Math.sign(spaces.indexOf(s) - spaces.findIndex((x) => x.id === tabsState.space))
      void gus.invoke('space:set', s.id)
    })
    return b
  })
  spacesEl.replaceChildren(spacesEl.querySelector('.mark')!, ...btns)
  spacesEl.hidden = spaces.length < 2 // one space needs no switcher
}
function renderSpaceChip(): void {
  const s = tabsState.spaces.find((x) => x.id === tabsState.space)
  if (!s) return
  $('profile-label').textContent = s.name
  const chip = $('profile-switch')
  chip.title = `Space: ${s.name}. Klicken zum Wechseln`
  chip.setAttribute('aria-label', `Space ${s.name}. Klicken zum Wechseln`)
  $('profile-dot').style.background = s.color ? (isHex(s.color) ? s.color : PRESETS[s.color] ?? '') : ''
}
const essentialHint = Object.assign(document.createElement('span'), { className: 'pin-hint', textContent: 'Hierher ziehen für Essentials' })
function renderPins(): void {
  const essentials = tabsState.pins.filter((p) => p.essential)
  const offer = !essentials.length && !tabsState.priv && (body.dataset.dragging === 'tab' || body.dataset.dragging === 'pin')
  pinsEl.hidden = !essentials.length && !offer
  const wanted = new Set(essentials.map((p) => p.id))
  for (const [id, el] of pinEls) if (!wanted.has(id)) { pinEls.delete(id); el.remove() }
  const tiles: HTMLElement[] = []
  for (const p of essentials) {
    const tab = tabsState.tabs.find((t) => t.pinId === p.id)
    let b = pinEls.get(p.id)
    if (!b) {
      b = document.createElement('button')
      b.className = 'pin'
      b.dataset.pin = p.id
      b.addEventListener('click', () => void gus.invoke('pin:open', p.id))
      b.addEventListener('contextmenu', (e) => { e.preventDefault(); void gus.invoke('menu:pin', p.id) })
      movable(b, () => ({ kind: 'pin', id: p.id }))
      pinEls.set(p.id, b)
    }
    paintFav(b, p.url, (p.title || displayUrl(p.url)).trim().charAt(0))
    b.title = p.title || displayUrl(p.url)
    b.setAttribute('aria-label', `Essential: ${p.title || displayUrl(p.url)}`)
    b.toggleAttribute('data-essential', true)
    if (tab && tab.id === tabsState.active) b.setAttribute('aria-current', 'true')
    else b.removeAttribute('aria-current')
    b.toggleAttribute('data-awake', !!tab && !tab.sleeping)
    markClaude(b, tab?.claude)
    if (tab?.claude) b.setAttribute('aria-description', CLAUDE_NOTE[tab.claude])
    else b.removeAttribute('aria-description')
    tiles.push(b)
  }
  if (offer) tiles.push(essentialHint)
  // Up to four in a row, and each row is shared out completely: the fewer there are, the larger the target.
  pinsEl.style.setProperty('--cols', String(Math.min(4, essentials.length <= 4 ? Math.max(1, essentials.length) : Math.ceil(essentials.length / 2))))
  for (let i = 0; i < tiles.length; i++) {
    const tile = tiles[i]!
    const current = pinsEl.children[i] ?? null
    if (current !== tile) pinsEl.insertBefore(tile, current)
  }
  while (pinsEl.children.length > tiles.length) pinsEl.lastElementChild?.remove()
}
// Essentials take tabs and pinned tabs; a tile dropped on another goes in front of it.
function essentialBefore(e: DragEvent): HTMLElement | undefined {
  return [...pinsEl.querySelectorAll<HTMLElement>('.pin:not(.dragging)')].find((el) => { const r = el.getBoundingClientRect(); return e.clientY < r.top || (e.clientY < r.bottom && e.clientX < r.left + r.width / 2) })
}
pinsEl.addEventListener('dragover', (e) => {
  if (drag?.kind !== 'tab' && drag?.kind !== 'pin') return
  e.preventDefault()
  clearDrop()
  essentialBefore(e)?.setAttribute('data-drop', 'before')
  pinsEl.setAttribute('data-drop', 'on')
  tagDrag(e, becomes({ zone: 'essential' }))
})
pinsEl.addEventListener('dragleave', (e) => { if (!pinsEl.contains(e.relatedTarget as Node | null)) { clearDrop(); pinsEl.removeAttribute('data-drop') } })
pinsEl.addEventListener('drop', (e) => {
  pinsEl.removeAttribute('data-drop')
  if (!drag) return
  e.preventDefault()
  dropItem(drag, { zone: 'essential', before: essentialBefore(e)?.dataset.pin })
  endTabDrag()
})

// Double or middle click on the empty part of the list opens a tab, as on the tab strip of any other browser.
tabList.addEventListener('mouseleave', () => { delete tabList.dataset.hold })
tabList.addEventListener('dblclick', (e) => { if (e.target === tabList && !arranging()) void gus.invoke('tab:new') })
tabList.addEventListener('mousedown', (e) => { if (e.button === 1 && e.target === tabList) e.preventDefault() }) // no autoscroll cursor
tabList.addEventListener('auxclick', (e) => { if (e.button === 1 && e.target === tabList && !arranging()) void gus.invoke('tab:new') })
tabList.addEventListener('contextmenu', (e) => {
  if (screen === 'layout' || e.target !== tabList) return
  e.preventDefault()
  void gus.invoke('menu:tab-list')
})
let refocusTab: string | null = null // a row that was moved with the keyboard keeps the focus it had (pin id or tab id)
tabList.addEventListener('keydown', (e) => {
  const els = [...tabList.querySelectorAll<HTMLElement>('.tab:not([data-closing]):not([hidden])')] // a tab folded into a collapsed group cannot take focus
  const i = els.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return
  const next = body.dataset.layout === 'top' ? 'ArrowRight' : 'ArrowDown'
  const prev = body.dataset.layout === 'top' ? 'ArrowLeft' : 'ArrowUp'
  if (e.altKey && (e.key === next || e.key === prev)) { // moving a tab must not need a drag: Alt + arrow, also into and out of the pins
    e.preventDefault()
    const dir = e.key === next ? 1 : -1
    const el = els[i]!, other = els[i + dir], after = els[i + 2]
    if (!other) return
    const item: DragItem = el.dataset.pin ? { kind: 'pin', id: el.dataset.pin } : { kind: 'tab', id: Number(el.dataset.id) }
    let to: DropTarget
    if (other.dataset.pin) {
      const folder = pinOfRow(other)?.folder ?? []
      const behind = after?.dataset.pin && JSON.stringify(pinOfRow(after)?.folder ?? []) === JSON.stringify(folder) ? after.dataset.pin : undefined
      to = el.dataset.pin ? { zone: 'pinned', folder, before: dir < 0 ? other.dataset.pin : behind } : { zone: 'pinned', folder: [] }
    } else to = { zone: 'tabs', before: el.dataset.pin || dir < 0 ? Number(other.dataset.id) : after ? Number(after.dataset.id) : undefined }
    const key = el.dataset.pin ?? el.dataset.id!
    refocusTab = key
    window.setTimeout(() => { if (refocusTab === key) refocusTab = null }, 800)
    dropItem(item, to)
    return
  }
  if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); els[e.key === 'Home' ? 0 : els.length - 1]!.focus(); return }
  if (e.key === next || e.key === prev) { e.preventDefault(); els[(i + (e.key === next ? 1 : els.length - 1)) % els.length]!.focus() }
  else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els[i]!.click() }
  else if (e.key === 'Delete' && els[i]!.dataset.id) { e.preventDefault(); void gus.invoke('tab:close', Number(els[i]!.dataset.id)) }
})

// ───── topbar ─────
const pill = $('pill')
let prevStar = { url: '', on: false }
let prevLoading = false
function renderTopbar(): void {
  const cur = tabsState.tabs.find((t) => t.id === tabsState.active)
  const url = cur?.url ?? ''
  const blank = !url || url === 'about:blank'
  const own = isOwnPage(url) // a page of the shell: no address to copy, bookmark or call insecure
  body.toggleAttribute('data-blank', blank)
  pill.dataset.state = blank ? 'blank' : !cur?.unsafeCert && (own || isSecure(url) || isLocal(url)) ? 'secure' : 'insecure'
  $('pill-text').textContent = blank ? 'Suchen oder Adresse eingeben' : displayUrl(url)
  ;($('btn-back') as HTMLButtonElement).disabled = screen !== 'layout' && !tabsState.canBack // a disabled button cannot be picked up, so arranging enables them
  ;($('btn-fwd') as HTMLButtonElement).disabled = screen !== 'layout' && !tabsState.canForward
  const marker = $('pill-notes') // what was written about this page shows where the page is named
  marker.hidden = !tabsState.notes || blank
  marker.lastElementChild!.textContent = String(tabsState.notes)
  const star = $('btn-star')
  star.setAttribute('aria-pressed', String(tabsState.bookmarked))
  star.setAttribute('aria-label', tabsState.bookmarked ? 'Lesezeichen entfernen' : 'Lesezeichen setzen')
  if (tabsState.bookmarked && !prevStar.on && prevStar.url === url) kick(star, 'pop', 540) // only when this page was just bookmarked, not on a tab switch
  prevStar = { url, on: tabsState.bookmarked }
  ;(star as HTMLButtonElement).disabled = (blank || own) && screen !== 'layout'
  const reload = $('btn-reload')
  const loading = !!cur?.loading
  const retry = $('fail-retry')
  if (loading && !prevLoading && retry.dataset.busy) retry.dataset.busy = 'loading' // only a load begun after the click counts: the error page may still be loading
  if (loading !== prevLoading) kick(reload, 'swap', 300)
  prevLoading = loading
  reload.setAttribute('aria-label', loading ? 'Laden abbrechen' : 'Neu laden')
  reload.firstElementChild!.firstElementChild!.setAttribute('href', loading ? '#i-x' : '#i-reload')
  setShown($('loadbar'), loading && screen === 'browse', 380) // finishes with a sweep before it goes
  $('stage').setAttribute('aria-busy', String(loading)) // the bar is for the eyes only
  const fail = cur?.error
  $('fail').hidden = !fail
  if (!fail || (!loading && retry.dataset.busy === 'loading')) retryIdle() // a retry that fails at once never hides the error page
  $('fail-back').hidden = !tabsState.canBack
  body.toggleAttribute('data-error', !!fail)
  renderBypass(fail?.bypass === 'breathe' ? undefined : fail?.bypass)
  calm.breathe(fail?.bypass === 'breathe' ? `${cur!.id} ${cur!.url}` : '', fail?.wait ?? 0)
  if (fail) { $('fail-title').textContent = fail.title; $('fail-hint').textContent = fail.hint; $('fail-archive').hidden = !offersArchive(fail.title) || !/^https?:/i.test(tabsState.tabs.find((t) => t.id === tabsState.active)?.url ?? '') }
  if (blank) renderStart()
  else {
    if (startRenderTimer !== undefined) { clearTimeout(startRenderTimer); startRenderTimer = undefined }
    startPageVisible = false
    extras.leftStart()
  }
  reportHome()
  const z = $('zoom')
  const zoomNow = `${tabsState.zoom} %`
  if (!z.hidden && z.textContent !== zoomNow && !z.hasAttribute('data-leaving')) bump(z, 1.18)
  setShown(z, tabsState.zoom !== 100)
  z.textContent = zoomNow

  const siBtn = $('btn-site-info')
  siBtn.hidden = blank
  siBtn.dataset.state = pill.dataset.state
  siBtn.firstElementChild!.firstElementChild!.setAttribute('href', pill.dataset.state === 'insecure' ? '#i-warn' : '#i-lock')
  siBtn.setAttribute('aria-label', cur?.unsafeCert ? 'Zertifikat ungültig. Website-Info und Datenschutz' : pill.dataset.state === 'insecure' ? 'Nicht verschlüsselt. Website-Info und Datenschutz' : 'Verbindung ist verschlüsselt. Website-Info und Datenschutz')

  const peekBar = $('peek-bar')
  setShown(peekBar, !!tabsState.peekUrl)
  if (tabsState.peekUrl) $('peek-url').textContent = displayUrl(tabsState.peekUrl) || tabsState.peekUrl

  const splitHandle = $('split-handle')
  splitHandle.hidden = !tabsState.split || screen !== 'browse'
  splitHandle.style.setProperty('--split-r', String(tabsState.splitRatio ?? 0.5))
}
$('btn-back').addEventListener('click', () => void gus.invoke('nav:back'))
for (const [id, dir] of [['btn-back', 'back'], ['btn-fwd', 'forward']] as const) $(id).addEventListener('contextmenu', (e) => { if (screen === 'layout') return; e.preventDefault(); void gus.invoke('menu:history', dir) })
$('fail-back').addEventListener('click', () => void gus.invoke('nav:back'))
$('btn-fwd').addEventListener('click', () => void gus.invoke('nav:forward'))
$('btn-reload').addEventListener('click', () => {
  const loading = !!tabsState.tabs.find((t) => t.id === tabsState.active)?.loading
  if (!loading) kick($('btn-reload'), 'spin', 520)
  void gus.invoke(loading ? 'nav:stop' : 'nav:reload')
})
$('btn-star').addEventListener('click', () => void gus.invoke('bookmark:toggle'))
$('pill-notes').addEventListener('click', () => $('btn-notes').click()) // the same panel as the notes button, placed or not
$('btn-sidebar').addEventListener('click', toggleSidebar)
$('btn-sidebar-open').addEventListener('click', toggleSidebar)
// Seitenleiste am Fensterrand per Hover wieder einblenden (nur wenn sie ausgeblendet ist; Main-Prozess-Owned data-reveal wird nicht angerührt)
const sideReveal = $('side-reveal')
const sideEl = $('side-el')
let hoverOpen = false
let hoverTimer: number | null = null

function openSidebarByHover(): void {
  if (hoverTimer) { window.clearTimeout(hoverTimer); hoverTimer = null }
  if ((body.dataset.sidebar === 'hidden' || sideTimer !== undefined) && !body.hasAttribute('data-reveal')) {
    setSideHidden(false)
    hoverOpen = true
  }
}
function closeSidebarByHover(): void {
  if (!hoverOpen || body.hasAttribute('data-reveal')) return
  hoverTimer = window.setTimeout(() => {
    setSideHidden(true)
    hoverOpen = false
    hoverTimer = null
  }, 150)
}

sideReveal.addEventListener('mouseenter', openSidebarByHover)
sideReveal.addEventListener('mouseleave', closeSidebarByHover)
sideEl.addEventListener('mouseenter', openSidebarByHover)
sideEl.addEventListener('mouseleave', closeSidebarByHover)
// Adressleiste auto-hide beim vertikalen Scrollen: nach unten gescrollt → Topbar ausblenden, nach oben → wieder einblenden. Nicht beim Fokus auf der Pill und nicht am oberen Rand.
let lastScrollY = 0
function onScroll(): void {
  if (!cfg?.config.appearance.scroll_hide_bar) { body.removeAttribute('data-scroll-hide'); lastScrollY = window.scrollY; return }
  const y = window.scrollY
  if (y <= 40 || document.activeElement === $('pill')) { body.removeAttribute('data-scroll-hide') }
  else if (y > lastScrollY) { body.setAttribute('data-scroll-hide', '') }
  else if (y < lastScrollY) { body.removeAttribute('data-scroll-hide') }
  lastScrollY = y
}
window.addEventListener('scroll', onScroll, { passive: true })
// Immersive Mode: komplette UI ausblenden, Cursor am Fensterrand holt sie zurück. Throttled über rAF.
let immersiveRAF: number | null = null
let immersiveShown = false
function updateImmersive(): void {
  immersiveRAF = null
  if (!cfg?.config.appearance.immersive || body.hasAttribute('data-focus') || document.activeElement === $('pill') || screen !== 'browse') {
    body.removeAttribute('data-immersive')
    immersiveShown = false
    return
  }
  const atEdge = immersiveMouseX <= 10 || immersiveMouseY <= 10 || immersiveMouseX >= window.innerWidth - 10 || immersiveMouseY >= window.innerHeight - 10
  if (atEdge) { body.removeAttribute('data-immersive'); immersiveShown = true }
  else { body.setAttribute('data-immersive', ''); immersiveShown = false }
}
let immersiveMouseX = 0
let immersiveMouseY = 0
window.addEventListener('mousemove', (e) => {
  immersiveMouseX = e.clientX
  immersiveMouseY = e.clientY
  if (!cfg?.config.appearance.immersive) return
  if (immersiveRAF) return
  immersiveRAF = window.requestAnimationFrame(updateImmersive)
})
// Link-Hover-Vorschau für Gusearch-interne UI-Links (Webseiten-Links im WebContents erfordern Preload/Backend, liegen außerhalb dieses Frontend-Quick-Wins)
const linkPreview = document.createElement('div')
linkPreview.className = 'link-preview'
linkPreview.innerHTML = '<div class="lp-url"></div><div class="lp-title"></div>'
linkPreview.hidden = true
document.body.append(linkPreview)
let linkPreviewTimer: number | null = null
let linkPreviewEl: HTMLElement | null = null

function showLinkPreview(el: HTMLElement, e: MouseEvent): void {
  if (linkPreviewTimer) { window.clearTimeout(linkPreviewTimer); linkPreviewTimer = null }
  const href = el.getAttribute('href') ?? ''
  if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:') || href.startsWith('tel:')) return
  linkPreviewEl = el
  const title = (el.textContent || '').trim().slice(0, 80) || href
  linkPreview.querySelector('.lp-url')!.textContent = href
  linkPreview.querySelector('.lp-title')!.textContent = title
  linkPreview.hidden = false
  linkPreview.classList.add('visible')
  linkPreview.style.left = `${e.clientX + 12}px`
  linkPreview.style.top = `${e.clientY + 12}px`
}
function hideLinkPreview(): void {
  if (linkPreviewTimer) { window.clearTimeout(linkPreviewTimer); linkPreviewTimer = null }
  linkPreviewTimer = window.setTimeout(() => { linkPreview.hidden = true; linkPreview.classList.remove('visible'); linkPreviewEl = null }, 80)
}

document.addEventListener('mouseover', (e) => {
  const target = e.target as HTMLElement
  const a = target.closest('a[href]') as HTMLElement | null
  if (!a) return
  showLinkPreview(a, e)
})
document.addEventListener('mouseleave', (e) => {
  const target = e.target as HTMLElement
  if (!linkPreviewEl || linkPreviewEl.contains(target)) return
  hideLinkPreview()
})
linkPreview.addEventListener('mouseenter', () => { if (linkPreviewTimer) { window.clearTimeout(linkPreviewTimer); linkPreviewTimer = null } })
linkPreview.addEventListener('mouseleave', hideLinkPreview)
function retryIdle(): void {
  const b = $('fail-retry')
  if (!b.dataset.busy) return
  delete b.dataset.busy
  b.textContent = 'Erneut versuchen'
}
$('fail-retry').addEventListener('click', () => { // answers at once, and a second click while it works does nothing
  const b = $('fail-retry')
  if (b.dataset.busy) return
  b.dataset.busy = '1' // not '': an empty string would read as free and let a second click through
  b.textContent = 'Lädt …'
  window.setTimeout(retryIdle, 10_000) // only if no load starts at all
  void gus.invoke('nav:reload')
})
$('fail-archive').addEventListener('click', () => void gus.invoke('cmd:run', 'archive'))
// "Erweitert": a bad certificate can be let through, a site without https opened unencrypted. Folded again for every other error.
let bypassOf = ''
function renderBypass(kind: 'cert' | 'http' | undefined): void {
  const tab = tabsState.tabs.find((t) => t.id === tabsState.active)
  const key = kind ? `${tab!.id} ${tab!.url}` : ''
  $('fail-more').hidden = !kind
  if (key !== bypassOf) { bypassOf = key; $('fail-adv').hidden = true; $('fail-more').setAttribute('aria-expanded', 'false') }
  if (!kind) return
  $('fail-risk').textContent = kind === 'cert'
    ? 'Jemand könnte die Verbindung mitlesen oder die Seite fälschen. Gib hier keine Passwörter oder Zahlungsdaten ein, wenn du die Seite nicht kennst.'
    : 'Ohne Verschlüsselung kann jeder im Netz mitlesen, was du hier siehst und eingibst.'
  $('fail-unsafe').textContent = kind === 'cert' ? 'Trotzdem öffnen (unsicher)' : 'Unverschlüsselt öffnen (http)'
  $('fail-always').hidden = kind !== 'cert' || !!tab!.priv
}
$('fail-more').addEventListener('click', () => {
  const open = $('fail-adv').hidden
  $('fail-adv').hidden = !open
  $('fail-more').setAttribute('aria-expanded', String(open))
})
$('fail-unsafe').addEventListener('click', () => void gus.invoke('cert:open', false))
$('fail-always').addEventListener('click', () => void gus.invoke('cert:open', true))
$('btn-settings').addEventListener('click', () => void gus.invoke('screen:set', screen === 'settings' ? 'browse' : 'settings'))
$('zoom').addEventListener('click', () => void gus.invoke('cmd:run', 'zoom_reset'))
pill.addEventListener('click', () => {
  const url = tabsState.tabs.find((t) => t.id === tabsState.active)?.url ?? ''
  void gus.invoke('screen:set', 'command', url === 'about:blank' || isOwnPage(url) ? '' : url)
})
// Marked, not open: the bar shows where the keys go. The first character opens the big search with it already typed.
let openedByTyping = false
function openByTyping(text: string): void {
  openedByTyping = true
  void gus.invoke('screen:set', 'command', text)
}
pill.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.key.length !== 1 || e.key === ' ') return
  e.preventDefault()
  openByTyping(e.key)
})
pill.addEventListener('paste', (e) => {
  const text = e.clipboardData?.getData('text') ?? ''
  if (!text.trim()) return
  e.preventDefault()
  openByTyping(text)
})
gus.on('arm-bar', () => { if (screen === 'browse') pill.focus() })
function toggleSidebar(): void {
  if (body.hasAttribute('data-reveal')) { body.removeAttribute('data-reveal'); return } // came out at the edge: the button keeps it
  setSideHidden(!(body.dataset.sidebar === 'hidden' || sideTimer !== undefined))
}
// The sidebar slides out before the layout snaps: moving the page view frame by frame would stutter.
let sideTimer: number | undefined
function setSideHidden(hidden: boolean, done?: () => void): void {
  clearTimeout(sideTimer)
  sideTimer = undefined
  body.removeAttribute('data-side-leaving')
  const finish = () => { sideTimer = undefined; body.removeAttribute('data-side-leaving'); body.dataset.sidebar = 'hidden'; done?.() }
  if (!hidden) { delete body.dataset.sidebar; done?.() }
  else if (!motionOn() || body.dataset.sidebar === 'hidden') finish()
  else { body.setAttribute('data-side-leaving', ''); sideTimer = window.setTimeout(finish, EXIT_MS) }
}

// ───── start page: background, clock, search and quick links (extras.ts) ─────
let startRenderTimer: number | undefined
let startPageVisible = false
let startRenderedAt = 0
function renderStart(): void {
  if (startRenderTimer !== undefined) return
  const delay = startPageVisible ? Math.max(0, 1000 - (performance.now() - startRenderedAt)) : 0
  startRenderTimer = window.setTimeout(() => {
    startRenderTimer = undefined
    const url = tabsState.tabs.find((t) => t.id === tabsState.active)?.url
    if (url && url !== 'about:blank') return
    startPageVisible = true
    startRenderedAt = performance.now()
    void extras.renderStart(true)
  }, delay)
}

// ───── find in page ─────
const findForm = $('find')
const findInput = $<HTMLInputElement>('find-input')
let findHasResult = false
function renderFind(f: FindState): void {
  const wasOpen = findState.open
  findState = f
  renderTopRow()
  if (f.open && (f.focus || !wasOpen)) { findInput.focus(); findInput.select(); findHasResult = false; if (findInput.value) void gus.invoke('find:start', findInput.value, findCase()) } // the term from last time is searched again, not just shown
  if (f.open && f.total > 0) findHasResult = true
  $('find-count').textContent = !f.open || !findInput.value ? '' : f.total > 0 ? `${f.active}/${f.total}` : findHasResult || f.total === 0 && f.active === 0 ? 'Keine Treffer' : ''
  const none = $('find-count').textContent === 'Keine Treffer' && !f.focus
  findForm.toggleAttribute('data-none', none)
  findInput.setAttribute('aria-invalid', String(none))
  for (const id of ['find-prev', 'find-next']) $<HTMLButtonElement>(id).disabled = none
}
const findCase = (): boolean => $('find-case').getAttribute('aria-pressed') === 'true'
$('find-case').addEventListener('click', () => {
  $('find-case').setAttribute('aria-pressed', String(!findCase()))
  findInput.focus()
  if (findInput.value) void gus.invoke('find:start', findInput.value, findCase())
})
findInput.addEventListener('input', () => { findHasResult = false; if (findInput.value) void gus.invoke('find:start', findInput.value, findCase()); else void gus.invoke('find:stop') })
findForm.addEventListener('submit', (e) => { e.preventDefault(); void gus.invoke('find:next', true) })
findInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); void gus.invoke('find:stop') }
  else if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); void gus.invoke('find:next', false) }
})
$('find-next').addEventListener('click', () => void gus.invoke('find:next', true))
$('find-prev').addEventListener('click', () => void gus.invoke('find:next', false))
$('find-close').addEventListener('click', () => void gus.invoke('find:stop'))

// ───── permission prompt: a card that hangs into the page (ui/cards.ts) ─────
let permId = 0
let permShownAt = 0
const PERM_ICONS: Record<string, string> = { notifications: 'i-bell', media: 'i-camera', geolocation: 'i-location', 'display-capture': 'i-monitor' }
function showPermission(p: PermissionPrompt): void {
  if (!p.origin) { if (p.id === permId) { permId = 0; $('perm').hidden = true } return }
  permId = p.id
  permShownAt = performance.now()
  $('perm-origin').textContent = p.install ? '' : p.origin.replace(/^https?:\/\//, '')
  $('perm-text').textContent = p.install ? p.text : `möchte ${p.text}`
  $('perm-ico').setAttribute('href', p.install ? '#i-puzzle' : (PERM_ICONS[p.perm ?? ''] ? `#${PERM_ICONS[p.perm ?? '']}` : '#i-info'))
  $('perm').setAttribute('aria-label', p.install ? 'Erweiterung installieren' : 'Berechtigung angefragt')
  $('perm-allow').textContent = p.install ? 'Installieren' : 'Erlauben'
  $('perm-deny').textContent = p.install ? 'Nicht jetzt' : 'Blockieren'
  $('perm').hidden = false
  $('perm-deny').focus() // the safe answer is the one under a stray Enter or Space; granting takes a deliberate move
}
$('perm').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); answer(false) } })
function renderTopRow(): void {
  pill.parentElement!.hidden = findState.open
  setShown(findForm, findState.open) // leaving, it floats over the address bar that is already back
}
const answer = (allow: boolean) => { const id = permId; permId = 0; $('perm').hidden = true; void gus.invoke('permission:answer', id, allow) }
$('perm-allow').addEventListener('click', () => answer(true))
$('perm-deny').addEventListener('click', () => answer(false))
gus.on('permission', showPermission)

// ───── command bar ─────
const overlay = $('overlay')
const cmdInput = $<HTMLTextAreaElement>('cmd-input')
const cmdList = $('cmd-list')
let rows: Suggestion[] = []
let sel = 0
let seq = 0
let settled = 0 // the last request whose rows are on screen; while it lags behind seq the list belongs to an older keystroke
// Ctrl+L puts the current address in the field, selected. While it is untouched the list shows what you came back to (open tabs, bookmarks, recent visits), not matches for the address.
let pristine = ''

const GROUP: Record<Suggestion['kind'], string> = { go: '', search: '', calc: '', tab: 'Offene Tabs', bookmark: 'Lesezeichen', history: 'Verlauf', command: '', note: 'Gesammelt' }
const HINT: Record<Suggestion['kind'], string> = { go: 'Öffnen', search: 'Suchen', calc: 'Kopieren', tab: 'Wechseln', bookmark: '', history: '', command: 'Ausführen', note: '' }

const EMPTY_LIST: Record<string, string> = {
  '>': 'Kein Befehl gefunden. Tippe „>“, um alle Befehle zu sehen.',
  '?': 'Kein offener Tab passt dazu.',
  '@': 'Kein Tab passt zu diesem Filter.',
  '%': 'Noch kein Tab, der Speicher belegt.',
  '+': 'Die Leseliste ist leer. Rechtsklick auf einen Link legt ihn darauf.',
  '!': 'Nichts zurückgestellt.',
}
function renderRows(): void {
  const frag = document.createDocumentFragment()
  let last = ''
  rows.forEach((r, i) => {
    const g = GROUP[r.kind]
    if (g && g !== last) frag.append(Object.assign(document.createElement('div'), { className: 'cmd-group', textContent: g }))
    last = g
    const el = document.createElement('div')
    el.className = 'cmd-row'
    el.id = `cmd-row-${i}`
    el.setAttribute('role', 'option')
    el.setAttribute('aria-selected', String(i === sel))
    const fav = Object.assign(document.createElement('span'), { className: 'fav' })
    if (r.swatch) {
      const dot = document.createElement('span')
      dot.className = 'swatch-dot'
      dot.style.backgroundColor = r.swatch
      fav.append(dot)
    } else {
      const glyph = r.kind === 'search' ? 'i-search' : r.kind === 'go' ? 'i-go' : r.kind === 'command' ? 'i-cmd' : r.kind === 'calc' ? 'i-calc' : ''
      if (glyph) fav.append(svg(glyph)); else paintFav(fav, r.url, initial(r))
    }
    fav.setAttribute('aria-hidden', 'true')
    const isAction = r.kind === 'go' || r.kind === 'search' || r.kind === 'command' || r.kind === 'calc'
    const t = Object.assign(document.createElement('span'), { className: 't', textContent: r.kind === 'go' ? displayUrl(r.url) : r.title })
    const u = Object.assign(document.createElement('span'), { className: 'u', textContent: r.snippet ? r.snippet : isAction ? (r.kind === 'search' ? 'Suche' : '') : displayUrl(r.url) })
    el.append(fav, t, u)
    if (HINT[r.kind]) el.append(Object.assign(document.createElement('span'), { className: 'hint', textContent: HINT[r.kind] }))
    // A command with a shortcut shows it, so the palette teaches the keys while it is used.
    if (r.kind === 'command' && Object.hasOwn(ACTIONS, r.url)) el.append(Object.assign(document.createElement('kbd'), { className: 'cmd-kbd', textContent: key(r.url as ActionName) }))
    el.addEventListener('click', (e) => commit(i, e.ctrlKey || e.metaKey))
    el.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault() }) // no autoscroll cursor
    el.addEventListener('auxclick', (e) => { if (e.button === 1) commit(i, true) })
    if (r.kind === 'history') { // a small cross on hover forgets the visit; Enter and click still open it
      const x = el.appendChild(Object.assign(document.createElement('button'), { className: 'cmd-x', type: 'button', title: 'Aus dem Verlauf löschen' }))
      x.setAttribute('aria-label', `Aus dem Verlauf löschen: ${r.title}`)
      x.tabIndex = -1
      x.append(svg('i-x'))
      x.addEventListener('mousedown', (e) => e.preventDefault()) // focus stays in the field
      x.addEventListener('click', (e) => { e.stopPropagation(); void dismiss(el, () => forgetVisit(r.url)) })
    }
    frag.append(el)
  })
  const empty = rows.length ? undefined : EMPTY_LIST[cmdInput.value.trimStart()[0] ?? '']
  if (empty) frag.append(Object.assign(document.createElement('div'), { className: 'cmd-group', textContent: empty }))
  cmdList.replaceChildren(frag)
  cmdInput.setAttribute('aria-activedescendant', rows.length && sel >= 0 ? `cmd-row-${sel}` : '')
  $('cmd-status').textContent = rows.length ? `${rows.length} ${rows.length === 1 ? 'Vorschlag' : 'Vorschläge'}` : empty ?? ''
}

async function forgetVisit(url: string): Promise<void> {
  await gus.invoke('lib:remove', 'history', url)
  const at = rows.findIndex((r) => r.kind === 'history' && r.url === url)
  if (at >= 0) rows.splice(at, 1)
  sel = Math.min(sel, Math.max(0, rows.length - 1))
  renderRows()
  if (!rows.length || !cmdInput.value.trim() || (pristine !== '' && cmdInput.value === pristine)) void refresh() // the list had room for one more older visit
}

function select(i: number): void {
  if (!rows.length) return
  sel = sel < 0 && i < 0 ? rows.length - 1 : (i + rows.length) % rows.length
  cmdList.querySelectorAll('.cmd-row').forEach((el, n) => el.setAttribute('aria-selected', String(n === sel)))
  cmdInput.setAttribute('aria-activedescendant', `cmd-row-${sel}`)
  cmdList.querySelector(`#cmd-row-${sel}`)?.scrollIntoView({ block: 'nearest' })
}

// Typing completes the address ("appl" shows "apple.com", the rest selected). Deleting never does, or Backspace could not shorten the text.
let completing = false
async function refresh(): Promise<void> {
  const n = ++seq
  const typed = cmdInput.value
  const untouched = pristine !== '' && typed === pristine
  const r = (await gus.invoke<Suggestion[]>('suggest', untouched ? '' : typed)).filter((x) => !(untouched && x.kind === 'history' && x.url === pristine) && (completing || !x.fill))
  if (n !== seq) return // a newer keystroke already asked
  settled = n
  rows = r
  sel = untouched ? -1 : 0 // untouched: nothing is picked, Enter reloads the address in the field
  const fill = r[0]?.fill
  if (completing && fill && !untouched && cmdInput.value === typed && cmdInput.selectionStart === typed.length && cmdInput.selectionEnd === typed.length) {
    cmdInput.value = fill
    cmdInput.setSelectionRange(typed.length, fill.length)
  }
  renderRows()
}

function commit(i: number, newTab: boolean, ctrl = false): void {
  const r = rows[i]
  const dotCom = ctrl ? completeDomain(cmdInput.value) : null
  if (dotCom) { void gus.invoke('nav:go', dotCom, newTab); return } // Ctrl+Enter on one word: www.word.com
  if (!r) { if (cmdInput.value.trim()) void gus.invoke('nav:go', cmdInput.value, newTab); return }
  if (r.kind === 'calc') { void gus.invoke('clipboard:copy', r.url); closeCommand(); return }
  if (r.kind === 'command') void gus.invoke('cmd:run', r.url)
  else if (r.kind === 'tab' && r.tabId !== undefined) void gus.invoke('tab:activate', r.tabId)
  else if (r.noteId && !newTab) void gus.invoke('notes:scroll', r.noteId)
  else if (r.pinId && !newTab) void gus.invoke('pin:open', r.pinId)
  else void gus.invoke('nav:go', r.kind === 'go' || r.kind === 'search' ? r.url : r.url, newTab)
}

function closeCommand(): void { void gus.invoke('screen:set', 'browse') } // on the settings tab this shows the settings again
async function cancelCommand(): Promise<void> {
  const back = cmdOpener
  await gus.invoke('screen:set', 'browse')
  if (!back?.isConnected) return
  await gus.invoke('ui:focus') // closing has given the page the keyboard
  back.focus()
  shellHeld = true
}

cmdInput.addEventListener('input', (e) => {
  const t = (e as InputEvent).inputType ?? ''
  if (/[\r\n]/.test(cmdInput.value)) cmdInput.value = cmdInput.value.replace(/\s*[\r\n]+\s*/g, ' ') // pasted lines are one entry
  completing = !(e as InputEvent).isComposing && (t === 'insertText' || t === 'insertFromPaste') && cmdInput.selectionStart === cmdInput.value.length
  void refresh()
})
cmdInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); select(sel + 1) }
  else if (e.key === 'ArrowUp') { e.preventDefault(); select(sel - 1) }
  else if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); if (rows.length) select(Math.max(0, Math.min(rows.length - 1, sel + (e.key === 'PageDown' ? 5 : -5)))) }
  else if (e.key === 'Delete' && e.shiftKey) { // Shift+Delete forgets the picked visit, as in other browsers
    const r = rows[sel]
    const row = cmdList.querySelector<HTMLElement>(`#cmd-row-${sel}`)
    if (r?.kind === 'history' && row) { e.preventDefault(); void dismiss(row, () => forgetVisit(r.url)) }
  }
  else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); commit(settled === seq ? sel : -1, e.altKey, e.ctrlKey || e.metaKey) } // rows from an older keystroke must not decide: what is typed goes
  else if (e.key === 'Escape') { e.preventDefault(); void cancelCommand() }
  else if (e.key === 'Tab') {
    e.preventDefault() // focus stays in the field: it is the only control
    const q = cmdInput.value.trim().toLowerCase()
    if (q && !/\s/.test(q) && cfg?.config.keywords.some((k) => k.key === q)) { cmdInput.value = `${q} `; void refresh() } // "yt" + Tab = search YouTube
  }
})
overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) closeCommand() })
overlay.querySelectorAll<HTMLElement>('.cmd-foot [data-prefix]').forEach((b) => b.addEventListener('click', () => { cmdInput.value = b.dataset.prefix!; cmdInput.focus(); void refresh() })) // the hints are buttons: no need to remember the sign

// Network events are hints, not proof of internet access. Only retry a navigation explicitly failed for no connection.
window.addEventListener('online', () => {
  const error = tabsState.tabs.find((t) => t.id === tabsState.active)?.error
  const retry = error?.title === 'Keine Internetverbindung'
  showToast({ id: 'net', text: retry ? 'Netzwerk meldet Verbindung. Seite wird erneut versucht' : 'Netzwerk meldet wieder Verbindung', done: true, ok: false })
  if (retry) void gus.invoke('nav:reload')
})
window.addEventListener('offline', () => showToast({ id: 'net', text: 'Netzwerk meldet offline. Einzelne Seiten können trotzdem erreichbar sein', done: true, ok: false }))
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && screen === 'settings' && !(document.activeElement instanceof HTMLInputElement)) { e.preventDefault(); void gus.invoke('screen:set', 'browse') }
})

// The command bar is the address bar itself: its field opens exactly where the pill sits and the suggestions drop from there.
const FIELD = 52 // height of the command field (.cmd-field)
function placeCommand(): void {
  const EDGE = 16 // the field never touches the window edge
  const r = $('site').getBoundingClientRect()
  const pill = $('pill').getBoundingClientRect()
  const at = pill.width ? pill : r // find bar or permission prompt in its place
  const w = Math.min(640, Math.max(320, r.width), window.innerWidth - 2 * EDGE)
  const cx = Math.min(Math.max(at.x + at.width / 2, w / 2 + EDGE), window.innerWidth - w / 2 - EDGE)
  const cmd = overlay.querySelector<HTMLElement>('.cmd')!
  const mid = at.y + at.height / 2
  const up = mid > window.innerHeight * 0.55 // the address bar was dragged to the bottom: the suggestions open upwards
  const top = Math.min(Math.max(mid - FIELD / 2, 6), window.innerHeight - FIELD - EDGE) // centred on the bar row, never touching the edge
  cmd.toggleAttribute('data-up', up)
  cmd.style.setProperty('--cmd-x', `${cx}px`)
  cmd.style.setProperty('--cmd-y', `${top}px`)
  cmd.style.setProperty('--cmd-b', `${window.innerHeight - (top + FIELD)}px`)
  cmd.style.setProperty('--cmd-room', `${Math.max(160, up ? top - EDGE : window.innerHeight - top - FIELD - EDGE - 24)}px`)
  cmd.style.setProperty('--cmd-w', `${w}px`)
}
let pillPressed = false
$('pill').addEventListener('pointerdown', () => { pillPressed = true })
function growCommand(): void {
  const byMouse = pillPressed
  pillPressed = false
  const pill = $('pill').getBoundingClientRect()
  if (!byMouse || !pill.width || !motionOn()) return
  const timing = { duration: 220, easing: 'cubic-bezier(.23, 1, .32, 1)' }
  overlay.querySelector('.cmd')!.animate([{ width: `${pill.width}px` }, {}], timing)
  overlay.querySelector('.cmd-field')!.animate([{ height: `${pill.height}px`, translate: `0 ${(FIELD - pill.height) / 2}px` }, {}], timing)
}
window.addEventListener('resize', () => { if (screen === 'command') placeCommand() })
// A grown field takes its room from the list, so the card never leaves the window.
const cmdField = overlay.querySelector<HTMLElement>('.cmd-field')!
new ResizeObserver(() => cmdField.parentElement!.style.setProperty('--cmd-grown', `${Math.max(0, cmdField.offsetHeight - FIELD)}px`)).observe(cmdField)

// ───── screens ─────
// A note tab with a page of its own covers the shell. A second copy underneath would go stale and show through
// whenever a tooltip or tab card raises the shell.
let shellNotes = false
const pdfFront = (): boolean => (screen === 'browse' || screen === 'command') && !!tabsState.tabs.find((t) => t.id === tabsState.active)?.pdf
const ownNotes = (): boolean => screen === 'notes' && !tabsState.tabs.find((t) => t.id === tabsState.active)?.paged
// Who had the keyboard when the command bar opened: Esc gives it back. A mouse click leaves no focus ring and counts as nobody.
let cmdOpener: HTMLElement | null = null
let shellHeld = false // the keyboard was last used here and has not left for the page since
for (const type of ['keydown', 'pointerdown']) window.addEventListener(type, () => { shellHeld = true }, true)
window.addEventListener('blur', () => { shellHeld = false })
function applyScreen(ev: ScreenEvent): void {
  if (ev.screen === 'command' && screen !== 'command') {
    const a = document.activeElement
    cmdOpener = shellHeld && a instanceof HTMLElement && a !== body && a.matches(':focus-visible') ? a : null
  }
  if (ev.screen !== 'settings' && ev.screen !== 'command') {
    commitDelete()
    extras.forget()
  }
  screen = ev.screen
  body.dataset.screen = screen
  setShown(overlay, screen === 'command')
  setShown($('settings'), screen === 'settings')
  setShown($('layout-bar'), screen === 'layout')
  notes.screen((shellNotes = ownNotes()))
  notes.beside(pdfFront())
  renderBlocks()
  renderTopbar() // buttons that are disabled in daily use are live while arranging
  if (screen === 'settings') {
    void renderLibrary(true)
    document.querySelectorAll('.seg').forEach((s) => s.removeAttribute('data-ready')) // measured now that they are visible: place, do not slide
    syncSegs()
  }
  $('btn-settings').setAttribute('aria-pressed', String(screen === 'settings'))
  if (screen === 'command') {
    placeCommand()
    growCommand()
    cmdInput.value = ev.prefill ?? ''
    completing = false
    pristine = !openedByTyping && /^(https?|file):/i.test(cmdInput.value) ? cmdInput.value : '' // typed or pasted text is a query, not the address you came back to
    cmdInput.focus()
    if (openedByTyping) { cmdInput.setSelectionRange(cmdInput.value.length, cmdInput.value.length); completing = true } // typed into the marked bar: go on after the character
    else cmdInput.select()
    openedByTyping = false
    void refresh()
  }
  reportRect()
  downloads.close(); cards.paint() // the command bar takes the place under the address
}

// ───── settings ─────
const factory = defaults() // what a fresh install has: "Nur geänderte" in the settings compares against it
function getPath(path: string, from: unknown = cfg!.config): unknown {
  const [s, k] = path.split('.') as [string, string]
  return (from as Record<string, Record<string, unknown>>)[s]![k]
}

function renderSettings(): void {
  if (!cfg) return
  document.querySelectorAll<HTMLElement>('#settings [data-set]').forEach((el) => {
    const v = getPath(el.dataset.set!)
    if (el.hasAttribute('data-bool')) el.setAttribute('aria-checked', String(v))
    else if (el instanceof HTMLInputElement) { if (document.activeElement !== el) el.value = String(v) }
    else if (el instanceof HTMLSelectElement) { if (document.activeElement !== el) el.value = String(v) }
    else el.querySelectorAll<HTMLElement>('[data-v]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))))
  })
  document.querySelectorAll('#settings .row[data-changed]').forEach((row) => row.removeAttribute('data-changed'))
  document.querySelectorAll<HTMLElement>('#settings .row [data-set]').forEach((el) => {
    if (String(getPath(el.dataset.set!)) !== String(getPath(el.dataset.set!, factory))) el.closest('.row')!.setAttribute('data-changed', '')
  })
  const autoSleep = cfg.config.tabs.auto_sleep
  for (const id of ['sleep-after-options']) {
    $(id).querySelectorAll<HTMLButtonElement>('button').forEach((button) => { button.disabled = !autoSleep })
  }
  const rad = cfg.config.appearance.tab_radius
  const radPx = typeof rad === 'number' ? rad : rad === 'pill' ? 24 : rad === 'square' ? 4 : 10
  if (document.activeElement !== radiusRange) radiusRange.value = String(radPx)
  $('radius-val').textContent = rad === 'pill' ? 'Pille' : `${radPx} px`
  const acc = cfg.config.appearance.accent
  accentCustom.setAttribute('aria-pressed', String(isHex(acc)))
  if (isHex(acc)) accentCustom.style.setProperty('--c', acc); else accentCustom.style.removeProperty('--c')
  if (!accentPop.hidden && !accentPop.contains(document.activeElement)) wheel.set(accentHex())
  document.querySelectorAll('[data-key]').forEach((k) => { k.textContent = key(k.getAttribute('data-key') as ActionName) })
  $('keys').replaceChildren(...(Object.keys(ACTIONS) as ActionName[]).map((a) => {
    const row = document.createElement('div')
    row.className = 'row'
    const lbl = Object.assign(document.createElement('div'), { className: 'lbl' })
    lbl.append(Object.assign(document.createElement('b'), { textContent: ACTION_LABELS[a] }))
    const kbd = Object.assign(document.createElement('kbd'), { textContent: key(a) })
    const edit = Object.assign(document.createElement('button'), { className: 'ghost', textContent: 'Ändern' })
    edit.addEventListener('click', () => void captureKey(a, kbd, edit))
    const right = Object.assign(document.createElement('div'), { className: 'inline' })
    right.append(kbd, edit)
    row.append(lbl, right)
    return row
  }))
  $('cfg-name').textContent = cfg.path.split(/[\\/]/).pop() ?? 'config.toml'
  $('cfg-text').textContent = cfg.text
  const list = $('issues')
  list.hidden = cfg.issues.length === 0
  $('settings').toggleAttribute('data-issues', cfg.issues.length > 0) // errors pull the file into view
  list.replaceChildren(...cfg.issues.map((i) => {
    const li = Object.assign(document.createElement('li'), { textContent: `${i.line ? `Zeile ${i.line}: ` : ''}${i.message}` })
    li.dataset.level = i.level
    return li
  }))
  $('hist-msg').textContent = 'Bleibt auf diesem Gerät'
  renderVpn()
  renderBlocker()
  void renderExtensions()
  void renderPerms()
  if (screen === 'settings') void renderLibrary()
  syncSegs()
}

// VPN: status line under the switch, exit-country list. The switch itself is a plain data-set bool.
const vpnCountry = $<HTMLSelectElement>('vpn-country')
vpnCountry.replaceChildren(new Option('Automatisch', ''), ...Object.entries(VPN_COUNTRIES).map(([code, name]) => new Option(name, code)))
$<HTMLSelectElement>('app-language').addEventListener('change', (e) => {
  const language = (e.currentTarget as HTMLSelectElement).value
  void gus.invoke('config:set', 'appearance', 'language', language)
})
for (const kind of ['vpn', 'blocker']) $(`btn-${kind}`).addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); void gus.invoke('shield:menu', kind) })
gus.on('settings-page', (page: string) => document.querySelector<HTMLElement>(`[data-page-go="${page}"]`)?.click())
$('btn-vpn').addEventListener('click', () => void gus.invoke('config:set', 'privacy', 'vpn', !cfg?.config.privacy.vpn))
vpnCountry.addEventListener('change', () => void gus.invoke('config:set', 'privacy', 'vpn_country', vpnCountry.value))
// Same kind of switch for the ad blocker, right next to it. It applies to the whole browser and to requests from now on.
$('btn-blocker').addEventListener('click', () => void gus.invoke('config:set', 'privacy', 'blocker', !cfg?.config.privacy.blocker))
function renderBlocker(): void {
  if (!cfg) return
  const on = cfg.config.privacy.blocker
  const bb = $('btn-blocker')
  bb.dataset.state = on ? 'on' : 'off'
  bb.setAttribute('aria-label', `${on ? 'Werbeblocker an. Klick schaltet ihn aus' : 'Werbeblocker aus. Klick schaltet ihn an'}\nRechtsklick: Infos und Ausnahmen`)
}
let vpnPhase = ''
function renderVpn(): void {
  if (!cfg) return
  const v = cfg.vpn
  if (document.activeElement !== vpnCountry) vpnCountry.value = cfg.config.privacy.vpn_country
  const msg = $('vpn-msg')
  msg.classList.toggle('bad', v.phase === 'error')
  const vbar = $('vpn-bar')
  vbar.hidden = v.phase !== 'installing' && v.phase !== 'connecting'
  vbar.setAttribute('aria-valuenow', String(v.percent))
  vbar.querySelector('i')!.style.transform = `scaleX(${v.percent / 100})`
  const vb = $('btn-vpn')
  vb.dataset.state = v.phase
  const vpnTip = v.phase === 'on' ? 'VPN verbunden. Klick schaltet es aus' : v.phase === 'installing' ? `VPN wird geladen … ${v.percent} %. Klick bricht ab` : v.phase === 'connecting' ? `VPN verbindet … ${v.percent} %. Klick bricht ab` : v.phase === 'error' ? `VPN-Fehler: ${v.message}` : 'VPN aus. Klick schaltet es an'
  vb.setAttribute('aria-label', `${vpnTip}\nRechtsklick: Infos`)
  if (v.phase === 'error' && vpnPhase !== 'error') showToast({ id: 'vpn', text: `VPN-Fehler: ${v.message}`, done: true, ok: false })
  vpnPhase = v.phase
  msg.textContent = v.phase === 'installing' ? `Tor wird einmalig geladen … ${v.percent} %` : v.phase === 'connecting' ? `Verbindet … ${v.percent} %` : v.phase === 'on' ? 'Verbunden. Dieser Browser läuft über das Tor-Netz' : v.phase === 'error' ? v.message : 'Gratis, ohne Konto. Nur dieser Browser, langsamer'
}

$('settings').addEventListener('click', async (e) => {
  const target = e.target as HTMLElement
  const jump = target.closest<HTMLAnchorElement>('[data-jump]')
  if (jump) { e.preventDefault(); document.getElementById(jump.getAttribute('href')!.slice(1))?.scrollIntoView({ block: 'start' }); return }
  const group = target.closest<HTMLElement>('[data-set]')
  if (!group || group instanceof HTMLInputElement) return
  let value: string | number | boolean
  if (group.hasAttribute('data-bool')) value = group.getAttribute('aria-checked') !== 'true'
  else {
    const b = target.closest<HTMLElement>('[data-v]')
    if (!b) return
    value = group.hasAttribute('data-num') ? Number(b.dataset.v) : b.dataset.v!
  }
  const [s, k] = group.dataset.set!.split('.') as [string, string]
  if (k === 'accent') wheelPreview = null // a preset overrides whatever the wheel was showing
  await gus.invoke('config:set', s, k, value)
})
document.querySelectorAll<HTMLInputElement>('#settings input.field[data-set]').forEach((input) => {
  input.addEventListener('change', async () => {
    const [sec, k] = input.dataset.set!.split('.') as [string, string]
    const r = await gus.invoke<{ ok: boolean; error?: string }>('config:set', sec, k, input.value.trim())
    const msg = $(input.dataset.msg!)
    msg.dataset.was ??= msg.textContent ?? ''
    msg.textContent = r.ok ? 'Gespeichert' : r.error ?? 'Ungültig'
    msg.classList.toggle('bad', !r.ok)
    clearTimeout(Number(msg.dataset.t))
    if (r.ok) msg.dataset.t = String(window.setTimeout(() => { msg.textContent = msg.dataset.was ?? '' }, 2500)) // the confirmation steps back, the hint under the label returns
    if (r.ok) input.removeAttribute('aria-invalid')
    else input.setAttribute('aria-invalid', 'true') // what was typed stays, so one letter can be corrected
  })
})
// Shortcut editor: main stops handling shortcuts while we listen, then we write the combination into [keys].
async function captureKey(action: ActionName, kbd: HTMLElement, btn: HTMLElement): Promise<void> {
  const old = kbd.textContent
  kbd.textContent = 'Taste drücken …'
  btn.textContent = 'Abbrechen'
  await gus.invoke('keys:capture', true)
  const done = await new Promise<string | null>((resolve) => {
    const stop = () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('blur', cancel); document.removeEventListener('mousedown', away, true); btn.removeEventListener('click', cancel) }
    const away = (e: MouseEvent) => { if (!btn.contains(e.target as Node)) cancel() }
    const cancel = () => { stop(); resolve(null) }
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') return cancel()
      const accel = fromEvent(e)
      if (accel) { stop(); resolve(accel) }
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('blur', cancel)
    document.addEventListener('mousedown', away, true)
    btn.addEventListener('click', cancel)
  })
  await gus.invoke('keys:capture', false)
  if (done) {
    const clash = (Object.keys(ACTIONS) as ActionName[]).find((o) => o !== action && cfg!.config.keys[o].toLowerCase() === done.toLowerCase())
    if (clash) kbd.textContent = `${label(done)} gehört zu „${ACTION_LABELS[clash]}“`
    else {
      const r = await gus.invoke<{ ok: boolean; error?: string }>('config:set', 'keys', action, done)
      if (!r.ok) kbd.textContent = r.error ?? 'Ungültig'
      return // the config event re-renders the list
    }
    setTimeout(() => { kbd.textContent = old }, 2500)
  } else kbd.textContent = old
  btn.textContent = 'Ändern'
}
$('css-open').addEventListener('click', () => void gus.invoke('custom:open'))
$('blocks-open').addEventListener('click', () => void gus.invoke('profile:open'))
$('profile-open').addEventListener('click', () => void gus.invoke('profile:open'))
let spaceSettingsKey = ''
$('space-list').addEventListener('change', () => { spaceSettingsKey = '' }) // a rejected entry must be put back by the next update
function renderSpaceSettings(): void {
  const list = $('space-list')
  if (list.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement) return // do not rebuild under the cursor
  const key = JSON.stringify([tabsState.spaces, cfg?.config.tabs.sleep_after_minutes, cfg?.config.appearance.language, cfg ? accentHex() : ''])
  if (key === spaceSettingsKey) return // the whole form was rebuilt on every tab update
  spaceSettingsKey = key
  list.replaceChildren(...tabsState.spaces.map((s) => {
    const entry = document.createElement('div')
    const row = document.createElement('div')
    row.className = 'row'
    const input = Object.assign(document.createElement('input'), { className: 'field', value: s.name, maxLength: 24 })
    input.setAttribute('aria-label', `Name von ${s.name}`)
    input.spellcheck = false
    input.addEventListener('change', () => void gus.invoke('space:rename', s.id, input.value))
    const iso = Object.assign(document.createElement('button'), { className: 'ghost', textContent: 'Eigene Cookies', title: s.isolated ? 'Dieser Space hat eigene Cookies und Logins. Klick hebt das auf' : 'Cookies und Logins von den anderen Spaces trennen, zum Beispiel für ein zweites Konto' })
    iso.setAttribute('aria-pressed', String(!!s.isolated))
    iso.addEventListener('click', () => void gus.invoke('space:isolate', s.id))
    const rm = Object.assign(document.createElement('button'), { className: 'ghost', textContent: 'Entfernen', disabled: tabsState.spaces.length < 2 })
    rm.addEventListener('click', () => void gus.invoke('space:remove', s.id))
    // own accent colour per space: the system colour dialog is the wheel, "Standard" goes back to the global accent
    const col = Object.assign(document.createElement('input'), { type: 'color', className: 'space-color', value: (s.color ? (isHex(s.color) ? s.color : PRESETS[s.color]!) : cfg ? accentHex() : '#E8651A').toLowerCase(), title: 'Eigene Akzentfarbe dieses Spaces' })
    col.setAttribute('aria-label', `Akzentfarbe von ${s.name}`)
    col.dataset.own = s.color ? '1' : '' // dimmed while the space uses the global accent
    col.addEventListener('change', () => void gus.invoke('space:color', s.id, col.value.toUpperCase()))
    const clr = Object.assign(document.createElement('button'), { className: 'ghost', textContent: 'Standard', hidden: !s.color, title: 'Akzentfarbe des Spaces zurücksetzen' })
    clr.addEventListener('click', () => void gus.invoke('space:color', s.id, ''))
    row.append(input, col, clr, iso, rm)
    const sleepRow = document.createElement('div')
    sleepRow.className = 'row'
    const sleepLabel = Object.assign(document.createElement('span'), { className: 'si-lbl', textContent: 'Tabs automatisch schlafen legen' })
    const sleep = document.createElement('select')
    sleep.className = 'field pick'
    sleep.setAttribute('aria-label', `Schlafregel für ${s.name}`)
    const base = cfg?.config.tabs.sleep_after_minutes ?? 0
    sleep.append(new Option(base ? `Allgemein (${base} Min.)` : 'Allgemein (nie)', ''))
    for (const minutes of [5, 10, 15, 30, 60]) sleep.append(new Option(`Nach ${minutes} Min.`, String(minutes)))
    sleep.append(new Option('Nie automatisch', '0'))
    sleep.value = s.sleepAfterMinutes === undefined ? '' : String(s.sleepAfterMinutes)
    sleep.title = 'Der globale Speicherschutz kann bei hohem RAM-Verbrauch trotzdem Tabs schlafen legen.'
    sleep.addEventListener('change', () => void gus.invoke('space:sleep-after', s.id, sleep.value === '' ? null : Number(sleep.value)))
    sleepRow.append(sleepLabel, sleep)
    const searchRow = document.createElement('div')
    searchRow.className = 'row'
    const searchLabel = Object.assign(document.createElement('span'), { className: 'si-lbl', textContent: 'Suchmaschine dieses Space' })
    const search = Object.assign(document.createElement('input'), {
      type: 'text',
      className: 'field',
      placeholder: 'Global (wie in Einstellungen)',
      value: s.searchEngine ?? '',
      title: 'Optional: URL-Vorlage mit %s. Leer = globale Suchmaschine.',
    })
    search.setAttribute('aria-label', `Suchmaschine von ${s.name}`)
    search.addEventListener('change', () => void gus.invoke('space:search-engine', s.id, search.value.trim()))
    searchRow.append(searchLabel, search)
    entry.append(row, sleepRow, searchRow)
    return entry
  }))
}
$('space-add').addEventListener('click', async () => {
  const i = $<HTMLInputElement>('space-new')
  if (!i.value.trim()) { i.focus(); return } // nothing to add: the field is where the next step is
  await gus.invoke('space:add', i.value)
  i.value = ''
})
// ───── blocks: built-in and user-made widgets ─────
const LIVE = ['clock', 'date', 'greeting', 'tabcount', 'blocked']
let liveTimer: number | undefined
function updateLive(): void {
  const now = new Date()
  const h = now.getHours()
  document.querySelectorAll<HTMLElement>('.block[data-live]').forEach((el) => {
    const t = el.dataset.live
    const text = t === 'clock' ? now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
      : t === 'date' ? now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
      : t === 'greeting' ? (h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 17 ? 'Guten Tag' : 'Guten Abend')
      : t === 'tabcount' ? `${tabsState.tabs.length} ${tabsState.tabs.length === 1 ? 'Tab' : 'Tabs'}`
      : `${tabsState.blocked} blockiert`
    el.querySelector('.block-label')!.textContent = text
  })
  clearTimeout(liveTimer)
  if (document.querySelector('.block[data-live="clock"], .block[data-live="date"], .block[data-live="greeting"]')) liveTimer = window.setTimeout(updateLive, 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds())) // once a minute, only while such a block is shown
}
// ───── layout: zones hold parts (the shell's own controls) and blocks in the user's order; in layout mode every item can be dragged ─────
const zones: Record<Zone, HTMLElement> = { topbar: $('blocks-topbar'), bottombar: $('blocks-bottombar'), sidebar: $('blocks-sidebar'), sidetop: $('blocks-sidetop'), start: $('blocks-start') }
const partEl = new Map(PARTS.map((p) => [p.id, $(p.el)])) // looked up once: getElementById cannot find a part that a zone just took out of the document
const park = Object.assign(document.createElement('div'), { className: 'park' }) // hidden parts wait here, still alive, so their code keeps working
body.append(park)
const xBtn = $('layout-x')
let dragItem: string | null = null
let xFor: HTMLElement | null = null
// Quick move: drag an element further than DRAG_THRESHOLD and it comes along. Every zone shows where it can land, and the mode
// ends with the release or Escape. A double click does nothing special. No library window involved.
let lifted: HTMLElement | null = null
const arranging = () => screen === 'layout' || lifted !== null
function liftItem(item: HTMLElement): void {
  if (lifted === item) return
  endMove()
  lifted = item
  item.setAttribute('data-lifted', '')
  body.setAttribute('data-moving', '')
  extras.hideTip()
}
function endMove(): void {
  if (!lifted) return
  lifted.draggable = screen === 'layout'
  lifted.removeAttribute('data-lifted')
  lifted = null
  body.removeAttribute('data-moving')
  clearBlockDrop()
}

// Moves only what is out of order, so focus and running animations of untouched elements survive.
function syncChildren(parent: HTMLElement, wanted: HTMLElement[]): void {
  const want = new Set<Element>(wanted)
  for (const c of [...parent.children]) if (!want.has(c)) c.remove()
  let cursor = parent.firstElementChild
  for (const el of wanted) { if (cursor === el) cursor = cursor.nextElementSibling; else parent.insertBefore(el, cursor) }
}
// In the sidebar a run of small controls shares one row, like back, forward and reload in other browsers.
const rowPool: HTMLElement[] = [document.querySelector<HTMLElement>('#blocks-sidebar > .zone-row')!]
function sidebarNodes(items: { el: HTMLElement; inline: boolean }[]): HTMLElement[] {
  const out: HTMLElement[] = []
  let run: HTMLElement[] = []
  let n = 0
  const flush = () => {
    if (!run.length) return
    const row = (rowPool[n] ??= Object.assign(document.createElement('div'), { className: 'zone-row' }))
    n++
    syncChildren(row, run)
    out.push(row)
    run = []
  }
  for (const it of items) { if (it.inline) run.push(it.el); else { flush(); out.push(it.el) } }
  flush()
  return out
}

const clearBlockDrop = () => document.querySelectorAll('[data-drop], [data-over]').forEach((e) => { e.removeAttribute('data-drop'); e.removeAttribute('data-axis'); e.removeAttribute('data-over') })
function hideX(): void { xBtn.hidden = true; xFor = null }
function startDrag(ev: DragEvent, id: string, el: HTMLElement): void {
  dragItem = id
  ev.dataTransfer!.setData('text/plain', id)
  ev.dataTransfer!.effectAllowed = 'move'
  el.classList.add('dragging')
  body.setAttribute('data-dragging', '')
  for (const [name, z] of Object.entries(zones)) z.toggleAttribute('data-no', !allowedIn(id, name))
  void gus.invoke('drag:set', id, 'ui') // the library window learns what is in the air, so dropping on it can hide the item
  hideX()
}
function endDrag(notify = true): void {
  endMove()
  if (notify && dragItem) void gus.invoke('drag:set', null, 'ui')
  dragItem = null
  document.querySelectorAll('.dragging').forEach((e) => e.classList.remove('dragging'))
  body.removeAttribute('data-dragging')
  document.querySelectorAll('[data-no]').forEach((e) => e.removeAttribute('data-no'))
  clearBlockDrop()
}
window.addEventListener('dragend', () => endDrag())
// An item picked up in the library window: it arrives by event, the drag itself runs between the two windows.
gus.on('drag', (d: { id: string | null; src: 'ui' | 'lib' }) => {
  if (d.src === 'ui') return
  if (!d.id) { endDrag(false); return }
  dragItem = d.id
  body.setAttribute('data-dragging', '')
  for (const [name, z] of Object.entries(zones)) z.toggleAttribute('data-no', !allowedIn(d.id, name))
})
const wired = new WeakSet<HTMLElement>()
function wireItem(el: HTMLElement): void {
  el.draggable = screen === 'layout'
  if (wired.has(el)) return
  wired.add(el)
  el.addEventListener('dragstart', (e) => { if (arranging() && e.target === el) startDrag(e, el.dataset.item!, el) })
}

// Where would the dragged item land? The nearest item decides, before or after it; the others keep their order.
function dropAt(zone: HTMLElement, e: MouseEvent): { index: number; el: HTMLElement | null; after: boolean; axis: 'x' | 'y' } {
  const els = [...zone.querySelectorAll<HTMLElement>('[data-item]')].filter((x) => x.dataset.item !== dragItem)
  let best = -1
  let bestD = Infinity
  els.forEach((el, i) => {
    const r = el.getBoundingClientRect()
    const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right)
    const dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom)
    if (dx * dx + dy * dy < bestD) { bestD = dx * dx + dy * dy; best = i }
  })
  if (best < 0) return { index: 0, el: null, after: false, axis: 'x' }
  const el = els[best]!
  const r = el.getBoundingClientRect()
  const axis = getComputedStyle(zone).flexDirection === 'column' && el.parentElement === zone ? 'y' : 'x' // rows of small controls run sideways even in the sidebar
  const after = axis === 'x' ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2
  return { index: best + (after ? 1 : 0), el, after, axis }
}
Object.values(zones).forEach((zone) => {
  const slot = zone.dataset.slot!
  zone.addEventListener('dragover', (e) => {
    if (!dragItem || !arranging() || !allowedIn(dragItem, slot)) return
    e.preventDefault()
    e.dataTransfer!.dropEffect = 'move'
    clearBlockDrop()
    zone.dataset.over = ''
    const d = dropAt(zone, e)
    if (d.el) { d.el.dataset.drop = d.after ? 'after' : 'before'; d.el.dataset.axis = d.axis }
  })
  zone.addEventListener('dragleave', (e) => { if (!zone.contains(e.relatedTarget as Node | null)) clearBlockDrop() })
  zone.addEventListener('drop', (e) => {
    if (!dragItem || !arranging() || !allowedIn(dragItem, slot)) return
    e.preventDefault()
    const id = dragItem
    const d = dropAt(zone, e)
    endDrag()
    void gus.invoke('block:place', id, slot, d.index)
  })
})
// While arranging, nothing acts: a click on the back button must not go back. A small cross hides the item under the pointer.
document.addEventListener('click', (e) => { if (arranging() && (e.target as Element).closest?.('[data-item]')) { e.preventDefault(); e.stopPropagation() } }, true)
document.addEventListener('submit', (e) => { if (arranging()) e.preventDefault() }, true)
const MOVE_SKIP = '.tab, .tab-group, .pin, .new-tab, #tabs, #spaces button, input, textarea, #site, .card-float, .find' // these keep their own double click
// A click often wobbles by a few pixels: only a clear pull starts the move.
const DRAG_THRESHOLD = 24
let dragStart: { x: number; y: number; el: HTMLElement } | null = null
// The zone under the pointer that accepts the item being moved.
function zoneAt(e: MouseEvent): HTMLElement | undefined {
  const t = document.elementFromPoint(e.clientX, e.clientY)
  const zone = t ? Object.values(zones).find((z) => z.contains(t)) : undefined
  return zone && dragItem && allowedIn(dragItem, zone.dataset.slot!) ? zone : undefined
}
const stopQuickMove = () => { dragStart = null; if (lifted) endDrag(false) }
document.addEventListener('mousedown', (e) => {
  stopQuickMove() // a release that never arrived
  if (screen !== 'browse' || e.button !== 0 || !(e.target instanceof Element)) return
  const item = e.target.closest<HTMLElement>('[data-item]')
  if (!item || e.target.closest(MOVE_SKIP) || partById(item.dataset.item!)?.locked) return
  dragStart = { x: e.clientX, y: e.clientY, el: item }
}, true)
// Mouse events, not HTML drag and drop: that only starts if the element was already draggable at the press.
document.addEventListener('mousemove', (e) => {
  if (!dragStart) return
  if (!(e.buttons & 1)) { stopQuickMove(); return }
  if (!lifted) {
    const dx = e.clientX - dragStart.x
    const dy = e.clientY - dragStart.y
    if (dx * dx + dy * dy < DRAG_THRESHOLD * DRAG_THRESHOLD) return
    liftItem(dragStart.el)
    dragItem = dragStart.el.dataset.item!
    getSelection()?.removeAllRanges()
    hideX()
  }
  clearBlockDrop()
  const zone = zoneAt(e)
  if (!zone) return
  zone.dataset.over = ''
  const d = dropAt(zone, e)
  if (d.el) { d.el.dataset.drop = d.after ? 'after' : 'before'; d.el.dataset.axis = d.axis }
})
document.addEventListener('mouseup', (e) => {
  dragStart = null
  if (!lifted) return
  const zone = zoneAt(e)
  if (zone) void gus.invoke('block:place', dragItem, zone.dataset.slot, dropAt(zone, e).index)
  setTimeout(() => endDrag(false)) // after the click of this release, which must not press the moved button
}, true)
document.addEventListener('dragstart', (e) => { if (screen === 'browse' && dragStart) e.preventDefault() }, true) // a link or picture inside the element
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && lifted) { e.preventDefault(); stopQuickMove() } })
document.addEventListener('mouseover', (e) => {
  if (screen !== 'layout' || !(e.target instanceof Element) || e.target.closest('#layout-x')) return
  const it = e.target.closest<HTMLElement>('[data-item]')
  if (!it || dragItem || partById(it.dataset.item!)?.locked) { hideX(); return }
  const r = it.getBoundingClientRect()
  xFor = it
  xBtn.style.left = `${Math.min(r.right - 10, window.innerWidth - 26)}px`
  xBtn.style.top = `${Math.max(r.top - 10, 2)}px`
  xBtn.setAttribute('aria-label', `${it.title || it.getAttribute('aria-label') || it.dataset.item || ''} ausblenden`)
  xBtn.hidden = false
})
xBtn.addEventListener('click', () => { if (xFor?.dataset.item) void gus.invoke('block:toggle', xFor.dataset.item, false); hideX() })
// Right click on the address pill: copy, paste-and-open, clean copy. It must run before the bar's own listener below.
$('site').addEventListener('contextmenu', (e) => {
  if (screen === 'layout') return
  e.preventDefault()
  void gus.invoke('menu:address')
})
// Right click on a bar: the same menu Zen offers on its toolbar.
for (const sel of ['.topbar', '.bottombar', '.side']) {
  document.querySelector(sel)!.addEventListener('contextmenu', (e) => {
    const t = e.target as Element
    if (screen === 'layout' || e.defaultPrevented || t.closest('input, textarea, browser-action-list')) return // a tab, pin or group already opened its own menu
    e.preventDefault()
    void gus.invoke('menu:shell')
  })
}
// The start page has a dedicated empty-area menu. Interactive controls keep their own menu.
$('start').addEventListener('contextmenu', (e) => {
  const t = e.target as Element
  if (screen === 'layout' || e.defaultPrevented || t.closest('button, input, textarea, a')) return
  e.preventDefault()
  void gus.invoke('menu:start')
})

// settings switches that show or hide a part of the shell, same state as layout mode
const partSwitches = [...document.querySelectorAll<HTMLElement>('.switch[data-part]')]
for (const s of partSwitches) s.addEventListener('click', () => void gus.invoke('block:toggle', s.dataset.part, s.getAttribute('aria-checked') !== 'true'))

function renderBlocks(): void {
  const list = [...(cfg?.blocks ?? [])].sort((a, b) => a.order - b.order)
  for (const s of partSwitches) s.setAttribute('aria-checked', String(list.find((b) => b.id === s.dataset.part)?.enabled ?? true))
  const editing = screen === 'layout'
  if (!editing) hideX()
  const made = new Map<string, HTMLElement>()
  for (const b of list) {
    if (!b.enabled || b.error || b.type === 'style' || b.type === 'part') continue
    if (b.type === 'extension') { // a pinned extension: its own toolbar button, built once and moved like any other element
      const x = extras.extensionEl(b.id.slice(4))
      x.dataset.block = b.id
      x.dataset.item = b.id
      wireItem(x)
      made.set(b.id, x)
      continue
    }
    if (b.type === 'widget') {
      const w = widgets.element(b, editing)
      if (w) { wireItem(w); made.set(b.id, w) }
      continue
    }
    const button = b.type === 'link' || b.type === 'command'
    const el = document.createElement(b.type === 'search' ? 'form' : button ? 'button' : 'span')
    el.className = 'block'
    el.dataset.block = b.id
    el.dataset.item = b.id
    if (LIVE.includes(b.type)) el.dataset.live = b.type
    if (b.icon || b.type === 'search') el.append(svg(`i-${b.icon || 'search'}`))
    if (b.type === 'search') {
      const input = Object.assign(document.createElement('input'), { type: 'text', placeholder: b.label || 'Suchen', autocomplete: 'off', spellcheck: false, disabled: editing })
      input.setAttribute('aria-label', b.name)
      el.append(input)
      el.addEventListener('submit', (e) => { e.preventDefault(); if (input.value.trim()) { void gus.invoke('nav:go', input.value, false); input.value = '' } })
    } else if (b.type === 'note') { // a small notepad that keeps its text on this device
      el.classList.add('note-block')
      const area = Object.assign(document.createElement('textarea'), { placeholder: b.label || 'Notiz …', rows: 3, spellcheck: false, disabled: editing })
      area.setAttribute('aria-label', b.name)
      try { area.value = localStorage.getItem(`note:${b.id}`) ?? '' } catch { /* storage unavailable */ }
      area.dataset.store = `note:${b.id}`
      area.addEventListener('input', () => { try { localStorage.setItem(`note:${b.id}`, area.value) } catch { /* storage unavailable */ } mirrorStore(gus) })
      el.append(area)
    } else el.append(Object.assign(document.createElement('span'), { className: 'block-label', textContent: b.label }))
    el.title = b.label || b.name
    if (b.type === 'link') el.addEventListener('click', () => void gus.invoke('nav:go', b.url, false))
    else if (b.type === 'command') el.addEventListener('click', () => void gus.invoke('cmd:run', b.command))
    wireItem(el)
    made.set(b.id, el)
  }
  if (cfg) {
    const placed = new Set<string>()
    const layout = cfg.config.appearance.layout
    const noSideTop = layout !== 'left' // compact and top have no strip there; on the right the window buttons sit in it
    // In its default place the star sits inside the address bar. Moved by the user, or while arranging, it is a button of its own.
    const starDef = partById('ui-bookmark')!
    const star = list.find((b) => b.id === starDef.id)
    const address = list.find((b) => b.id === 'ui-address')
    const starInPill = !editing && !!star?.enabled && star.slot === starDef.slot && star.order === starDef.order && address?.slot === star.slot
    const starEl = partEl.get(starDef.id)!
    starEl.classList.toggle('sm', starInPill)
    for (const zone of Object.keys(zones) as Zone[]) {
      const items: { el: HTMLElement; inline: boolean }[] = []
      for (const b of list) {
        const slot = b.id === 'ui-profile' && b.slot === 'sidetop' && noSideTop ? 'sidebar' : b.slot
        if (!b.enabled || b.error || b.type === 'style' || slot !== zone) continue
        if (b.id === starDef.id && starInPill) {
          starEl.dataset.item = b.id
          starEl.dataset.zone = zone
          wireItem(starEl)
          $('pill').after(starEl)
          placed.add(b.id)
          continue
        }
        const def = b.type === 'part' ? partById(b.id) : undefined
        if (b.type === 'part' && (!def || !def.slots.includes(b.slot as Zone))) continue
        const el = def ? partEl.get(def.id) : made.get(b.id)
        if (!el) continue
        el.dataset.item = b.id
        el.dataset.zone = zone
        wireItem(el)
        items.push({ el, inline: !!def?.inline })
        placed.add(b.id)
      }
      syncChildren(zones[zone], zone === 'sidebar' ? sidebarNodes(items) : items.map((i) => i.el))
    }
    // Parts the user hid: out of sight, parked; the library lists them.
    for (const def of PARTS) {
      if (placed.has(def.id)) continue
      const el = partEl.get(def.id)!
      delete el.dataset.item
      delete el.dataset.zone
      el.draggable = false
      if (el.parentElement !== park) park.append(el)
    }
    reportRect() // a bar appearing or vanishing moves the page
  }
  updateLive()
}
$('layout-open').addEventListener('click', () => void gus.invoke('screen:set', 'layout'))
$('layout-done').addEventListener('click', () => void gus.invoke('screen:set', 'browse'))
$('layout-reset').addEventListener('click', () => void gus.invoke('layout:reset'))
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && screen === 'layout') { e.preventDefault(); void gus.invoke('screen:set', 'browse') } })

// ───── library ─────
// The small cross at the right edge of a list row: shown while the row is hovered or the cross has keyboard focus.
function libX(label: string): HTMLButtonElement {
  const b = Object.assign(document.createElement('button'), { className: 'icon-btn sm lib-x', type: 'button', title: 'Löschen' })
  b.setAttribute('aria-label', label)
  b.append(svg('i-x'))
  return b
}
let libKind: 'bookmark' | 'history' | 'download' | 'snapshot' | 'collected' | 'today' = 'bookmark'
let libSeq = 0
new ResizeObserver(() => syncSegs()).observe($('lib-kind')) // wrapping moves the pressed button: the marker follows
// Rows: one Tab stop for the whole list, arrows move between them, Entf removes (the cross is then a mouse target).
function roveLibrary(): void {
  $('lib-list').querySelectorAll<HTMLElement>('.lib-open').forEach((b, i) => { b.tabIndex = i ? -1 : 0; if (b.parentElement!.querySelector('.lib-x')) b.setAttribute('aria-keyshortcuts', 'Delete') })
  $('lib-list').querySelectorAll<HTMLElement>('.lib-x').forEach((x) => { x.tabIndex = -1 })
}
$('lib-list').addEventListener('keydown', (e) => {
  const row = (e.target as HTMLElement).closest('.lib-row')
  if (!row || e.ctrlKey || e.altKey || e.metaKey) return
  if (e.key === 'Delete') { const x = row.querySelector<HTMLElement>('.lib-x'); if (x) { e.preventDefault(); x.click() } return }
  const all = [...$('lib-list').querySelectorAll<HTMLElement>('.lib-open')]
  const at = all.indexOf(row.querySelector<HTMLElement>('.lib-open')!)
  const to = ({ ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 } as Record<string, number>)[e.key]
  if (to === undefined) return
  e.preventDefault()
  all[Math.max(0, Math.min(all.length - 1, to))]?.focus()
})

// A removed row is only hidden at first. It is really removed when the toast with "Rückgängig" goes away.
// shortcut: quitting within those seconds keeps the entry, which is the harmless direction.
let pendingDelete: { key: string; commit: () => Promise<unknown> } | null = null
const removed = (id: string): boolean => pendingDelete?.key === `${libKind}:${id}`
function commitDelete(): void {
  const p = pendingDelete
  if (!p) return
  pendingDelete = null
  void p.commit()
}
window.addEventListener('pagehide', commitDelete)
function undoDelete(): void {
  pendingDelete = null
  void renderLibrary()
}
function removeLater(row: HTMLElement, id: string, text: string, commit: () => Promise<unknown>): void {
  commitDelete() // one undo at a time
  const at = [...$('lib-list').querySelectorAll('.lib-row')].indexOf(row)
  const hadFocus = row.contains(document.activeElement)
  pendingDelete = { key: `${libKind}:${id}`, commit }
  showToast({ id: 'libundo', text, done: true, ok: false, undo: true })
  void dismiss(row, async () => {
    await renderLibrary()
    if (!hadFocus) return
    const rest = $('lib-list').querySelectorAll<HTMLElement>('.lib-open')
    ;(rest[Math.min(at, rest.length - 1)] ?? $('lib-q')).focus() // the focus stays in the list, on the row that moved up
  })
}
async function renderLibrary(fresh = false): Promise<void> {
  await paintLibrary(fresh)
  roveLibrary()
}
function setLibKind(kind: typeof libKind): void {
  if (kind !== libKind) $<HTMLInputElement>('lib-q').value = '' // a filter typed for one list must not empty the next
  libKind = kind
  $('lib-kind').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === kind)))
  syncSegs()
  void renderLibrary(true)
}
async function paintLibrary(fresh: boolean): Promise<void> {
  const n = ++libSeq
  const q = $<HTMLInputElement>('lib-q').value
  $('snap-bar').hidden = libKind !== 'snapshot'
  $('snap-hint').hidden = libKind !== 'snapshot'
  const list = $('lib-list')
  list.toggleAttribute('data-fresh', fresh) // a new list runs in; typing in the filter or deleting a row redraws without it
  if (libKind === 'snapshot') {
    const snaps = await gus.invoke<{ id: string; name: string; ts: number; tabs: { url: string; title: string }[] }[]>('snap:list')
    if (n !== libSeq) return
    const filtered = snaps.filter((s) => !removed(s.id) && (!q || s.name.toLowerCase().includes(q.toLowerCase())))
    if (!filtered.length) { list.replaceChildren(Object.assign(document.createElement('p'), { className: 'lib-empty', textContent: q ? 'Nichts gefunden.' : 'Noch keine Sitzung. Speichere deine offenen Tabs, dann holst du sie jederzeit zurück.' })); return }
    list.replaceChildren(...filtered.map((s) => {
      const row = document.createElement('div')
      row.className = 'lib-row'
      const open = document.createElement('button')
      open.className = 'lib-open'
      const sample = s.tabs.slice(0, 3).map((t) => t.title || displayUrl(t.url)).join(' · ')
      open.append(
        Object.assign(document.createElement('b'), { textContent: s.name }),
        Object.assign(document.createElement('small'), { textContent: `${s.tabs.length} Tabs · ${new Date(s.ts).toLocaleString(dateLocale(), { dateStyle: 'short', timeStyle: 'short' })}` }),
      )
      if (sample) open.append(Object.assign(document.createElement('small'), { textContent: sample, title: sample }))
      open.addEventListener('click', () => void gus.invoke('snap:open', s.id))
      const rm = libX(`${s.name} entfernen`)
      rm.addEventListener('click', () => removeLater(row, s.id, 'Sitzung gelöscht', () => gus.invoke('snap:remove', s.id)))
      row.append(open, rm)
      return row
    }))
    return
  }
  if (libKind === 'today') {
    const t = await gus.invoke<Today>('lib:list', 'today', '')
    if (n === libSeq) list.replaceChildren(...calm.today(t, (b, url) => extras.linkTo(b, url, true)))
    return
  }
  if (libKind === 'collected') {
    const rows = await gus.invoke<CollectedRow[]>('collected:list', q)
    if (n !== libSeq) return
    if (!rows.length) {
      list.replaceChildren(Object.assign(document.createElement('p'), { className: 'lib-empty', textContent: q ? 'Nichts gefunden.' : 'Noch nichts behalten. Strg+D behält eine Seite; Notizen, Markierungen und Zurückgestelltes stehen auch hier.' }))
      return
    }
    list.replaceChildren(...rows.map((r) => {
      const row = document.createElement('div')
      row.className = 'lib-row'
      const open = document.createElement('button')
      open.className = 'lib-open'
      const kind = { read: 'Leseliste', note: 'Seitennotiz', highlight: 'Markierung', kept: 'Lesezeichen', later: 'Kommt wieder' }[r.kind]
      const date = new Date(r.ts).toLocaleString(dateLocale(), { dateStyle: 'short', timeStyle: 'short' })
      const description = r.text || displayUrl(r.url)
      open.append(
        Object.assign(document.createElement('b'), { textContent: r.title || displayUrl(r.url) }),
        Object.assign(document.createElement('small'), { textContent: `${kind} · ${date}` }),
        Object.assign(document.createElement('small'), { textContent: description, title: description }),
      )
      extras.linkTo(open, r.url, true)
      row.append(open)
      return row
    }))
    return
  }
  const listed = await gus.invoke<{ url: string; title: string; ts: number; notes?: number }[]>('lib:list', libKind, q)
  if (n !== libSeq) return
  const rows = listed.filter((r) => !removed(r.url))
  const kind = libKind, now = new Date()
  let day = ''
  if (!rows.length) { list.replaceChildren(Object.assign(document.createElement('p'), { className: 'lib-empty', textContent: q ? 'Nichts gefunden. Versuch ein anderes Wort.' : libKind === 'bookmark' ? 'Noch keine Lesezeichen. Der Stern oben rechts merkt sich die Seite, auf der du gerade bist.' : libKind === 'download' ? 'Noch nichts heruntergeladen. Was du lädst, liegt hier und lässt sich pausieren.' : 'Der Verlauf ist leer. Was du besuchst, bleibt nur auf diesem Rechner.' })); return }
  list.replaceChildren(...rows.flatMap((r) => {
    const row = document.createElement('div')
    row.className = 'lib-row'
    const open = document.createElement('button')
    open.className = 'lib-open'
    const time = kind === 'history' ? `${new Date(r.ts).toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' })} · ` : ''
    open.append(Object.assign(document.createElement('b'), { textContent: r.title || displayUrl(r.url) }), Object.assign(document.createElement('small'), { textContent: time + displayUrl(r.url) + (r.notes ? ` · ${r.notes === 1 ? '1 Notiz' : `${r.notes} Notizen`}` : '') }))
    if (libKind === 'download') open.addEventListener('click', () => void gus.invoke('download:reveal', r.url)) // a download opens its folder, not a tab
    else extras.linkTo(open, r.url, true)
    const rm = libX(`${r.title || displayUrl(r.url)} entfernen`)
    rm.addEventListener('click', () => removeLater(row, r.url, kind === 'bookmark' ? 'Lesezeichen entfernt' : kind === 'download' ? 'Download aus der Liste entfernt' : 'Aus dem Verlauf entfernt', () => gus.invoke('lib:remove', kind, r.url)))
    row.append(open, rm)
    if (kind !== 'history') return [row]
    const label = dayLabel(r.ts, now, dateLocale())
    if (label === day) return [row]
    day = label
    return [Object.assign(document.createElement('h4'), { className: 'lib-day', textContent: label }), row]
  }))
}
$('snap-save').addEventListener('click', async () => {
  const input = $<HTMLInputElement>('snap-name')
  if (!await gus.invoke('snap:save', input.value)) { showToast({ id: 'snap', text: 'Keine offenen Webseiten zum Speichern', done: true, ok: false }); return }
  input.value = ''
  extras.flash($('snap-save'), 'Gespeichert')
  void renderLibrary()
})
$('lib-kind').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-v]')
  if (b) setLibKind(b.dataset.v as typeof libKind)
})
$('lib-q').addEventListener('input', () => void renderLibrary())

// ───── sync ─────
function renderSync(s: SyncStatus): void {
  $('sync-off').hidden = s.enabled
  $('sync-on').hidden = !s.enabled
  if (!s.enabled) return
  for (const b of $('sync-groups').querySelectorAll<HTMLElement>('[data-group]')) b.setAttribute('aria-checked', String(s.groups.includes(b.dataset.group as SyncGroup)))
  $('sync-server').textContent = s.url.replace(/^https?:\/\//, '')
  $('sync-last').textContent = s.busy ? 'Gleicht ab …' : s.lastSync ? `Zuletzt abgeglichen: ${new Date(s.lastSync).toLocaleString(dateLocale(), { dateStyle: 'short', timeStyle: 'short' })}` : 'Noch nicht abgeglichen'
  $('sync-error-row').hidden = !s.lastError
  $('sync-error').textContent = s.lastError ?? ''
  $('sync-blocked-row').hidden = s.blocked.length === 0
  const names = { bookmark: 'Lesezeichen', space: 'Spaces', pin: 'Pins', snapshot: 'Sitzungen', note: 'Notizen', history: 'Verlauf', password: 'Passwörter', ext: 'Erweiterungen', file: 'Einstellungsdateien' }
  $('sync-blocked').textContent = `${s.blocked.map((k) => names[k]).join(', ')}: Nichts wurde auf dem Server gelöscht.`
  ;($('sync-now') as HTMLButtonElement).disabled = s.busy
  $('sync-now').textContent = s.busy ? 'Gleicht ab …' : 'Jetzt abgleichen'
}
// A destructive button asks once ("Wirklich löschen?") before it acts. Losing focus or waiting 4 s takes the question back; the icon comes back with the label.
$('sync-enable').addEventListener('click', async () => {
  const msg = $('sync-msg')
  const btn = $('sync-enable')
  if (btn.dataset.busy) return // connecting takes a moment: one try at a time, and the button says so
  const url = $<HTMLInputElement>('sync-url')
  if (!url.value.trim()) { url.setAttribute('aria-invalid', 'true'); url.focus(); return }
  btn.dataset.busy = ''
  btn.textContent = 'Verbindet …'
  const r = await gus.invoke<{ ok: boolean; error?: string }>('sync:enable', $<HTMLInputElement>('sync-url').value, $<HTMLInputElement>('sync-key').value || undefined).finally(() => { delete btn.dataset.busy; btn.textContent = 'Verbinden' })
  msg.classList.toggle('bad', !r.ok)
  msg.textContent = r.ok ? 'Verbunden' : r.error ?? 'Fehlgeschlagen'
  if (r.ok) $<HTMLInputElement>('sync-key').value = ''
})
$('sync-groups').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-group]')
  if (b) void gus.invoke('sync:group', b.dataset.group, b.getAttribute('aria-checked') !== 'true')
})
$('sync-now').addEventListener('click', () => void gus.invoke('sync:now'))
const force = async (action: 'restore' | 'delete') => { for (const k of tabsSyncBlocked()) await gus.invoke('sync:force', k, action) }
$('sync-restore').addEventListener('click', async () => {
  const b = $<HTMLButtonElement>('sync-restore')
  b.disabled = true
  b.textContent = 'Stellt wieder her …'
  try {
    await force('restore')
    if (lastSync && !lastSync.lastError && !lastSync.blocked.length) showToast({ id: 'sync', text: 'Vom Server wiederhergestellt', done: true, ok: false })
  } finally {
    b.disabled = false
    b.textContent = 'Wiederherstellen'
  }
})
let lastSync: SyncStatus | null = null
const tabsSyncBlocked = () => lastSync?.blocked ?? []
const syncKeyHint = $('sync-key-show').textContent
$('sync-reveal').addEventListener('click', async () => {
  const btn = $('sync-reveal')
  if (btn.getAttribute('aria-pressed') === 'true') { $('sync-key-show').textContent = syncKeyHint; btn.textContent = 'Anzeigen'; btn.setAttribute('aria-pressed', 'false'); return }
  const k = await gus.invoke<string | null>('sync:key')
  $('sync-key-show').textContent = k ? `Schlüssel: ${k}` : 'Schlüssel nicht lesbar'
  if (k) {
    btn.textContent = 'Verbergen'
    btn.setAttribute('aria-pressed', 'true')
    const copied = await extras.copyText(k)
    $('sync-key-show').textContent = copied ? `Schlüssel (kopiert): ${k}` : `Schlüssel: ${k} (Kopieren fehlgeschlagen)`
  }
})
$('sync-disable').addEventListener('click', () => void gus.invoke('sync:disable'))
twoStep($('sync-takeover'), 'Andere Geräte überschreiben?', () => void gus.invoke('sync:takeover'))
twoStep($('sync-wipe'), 'Wirklich löschen?', () => void gus.invoke('sync:wipe'))
twoStep($('sync-delete'), 'Wirklich löschen?', () => void force('delete'))

async function renderPerms(): Promise<void> {
  const list = await gus.invoke<{ origin: string; perm: string; label: string; decision: string }[]>('perm:list')
  $('perm-list').replaceChildren(...list.map((p) => {
    const row = document.createElement('div')
    row.className = 'row'
    const lbl = Object.assign(document.createElement('div'), { className: 'lbl' })
    lbl.append(Object.assign(document.createElement('b'), { textContent: p.origin.replace(/^https?:\/\//, '') }), Object.assign(document.createElement('small'), { textContent: `${p.decision === 'allow' ? 'Erlaubt' : 'Blockiert'}: ${p.label}` }))
    const rm = Object.assign(document.createElement('button'), { className: 'ghost', textContent: 'Zurücksetzen' })
    rm.addEventListener('click', () => void dismiss(row, async () => { await gus.invoke('perm:forget', p.origin, p.perm); void renderPerms() }))
    row.append(lbl, rm)
    return row
  }))
}
// Which permissions and sites in words a person can weigh; what is not listed shows its own name.
const PERMISSION_TEXT: Record<string, string> = {
  tabs: 'Offene Tabs sehen', scripting: 'Seiten verändern', storage: 'Eigene Daten speichern', unlimitedStorage: 'Unbegrenzt speichern', cookies: 'Cookies lesen und ändern',
  webRequest: 'Netzwerkverkehr beobachten', webNavigation: 'Seitenwechsel sehen', contextMenus: 'Einträge im Rechtsklick-Menü', notifications: 'Benachrichtigungen', clipboardRead: 'Zwischenablage lesen',
  clipboardWrite: 'In die Zwischenablage schreiben', downloads: 'Downloads verwalten', history: 'Verlauf lesen', bookmarks: 'Lesezeichen lesen und ändern', privacy: 'Datenschutz-Einstellungen ändern',
  debugger: 'Seiten fernsteuern (Debugger)', nativeMessaging: 'Mit Programmen auf dem PC sprechen', activeTab: 'Zugriff auf den aktiven Tab', alarms: 'Zeitgesteuerte Aufgaben', idle: 'Erkennen, ob du am PC bist',
  offscreen: 'Unsichtbar im Hintergrund arbeiten', sidePanel: 'Eigene Seitenleiste zeigen', webRequestAuthProvider: 'Anmeldefenster von Servern beantworten', tabGroups: 'Tabs gruppieren', identity: 'Dich bei Diensten anmelden', favicon: 'Website-Symbole lesen', declarativeNetRequestWithHostAccess: 'Netzwerkanfragen ändern',
}
function extensionDetails(e: ExtInfo, d: ExtDetails): HTMLElement {
  const box = Object.assign(document.createElement('div'), { className: 'ext-details' })
  const line = (title: string, text: string): void => {
    if (!text) return
    const p = document.createElement('p')
    p.append(Object.assign(document.createElement('b'), { textContent: title }), Object.assign(document.createElement('span'), { textContent: text }))
    box.append(p)
  }
  const sites = d.sites.includes('<all_urls>') || d.sites.some((s) => /^(\*|https?):\/\/\*\//.test(s)) ? 'Alle Websites' : d.sites.join(', ')
  line('Darf', d.permissions.map((p) => PERMISSION_TEXT[p] ?? p).join(', '))
  line('Websites', sites || 'Keine')
  line('Kurzbefehle', d.shortcuts.map((s) => `${s.key}: ${s.what}`).join(', '))
  line('Private Tabs', 'Aus. Die Browser-Engine lädt Erweiterungen dort nicht.')
  line('Kennung', e.id)
  const actions = Object.assign(document.createElement('div'), { className: 'inline' })
  const button = (text: string, run: () => void): void => { const b = Object.assign(document.createElement('button'), { type: 'button', className: 'ghost', textContent: text }); b.addEventListener('click', run); actions.append(b) }
  if (d.options) button('Optionen öffnen', () => void gus.invoke('ext:options', e.id))
  if (!e.builtin) button('Im Web Store ansehen', () => void gus.invoke('ext:store', e.id))
  box.append(actions)
  return box
}
const openDetails = new Set<string>()
async function renderExtensions(): Promise<void> {
  const list = await gus.invoke<ExtInfo[]>('ext:list')
  $('ext-auto').setAttribute('aria-checked', String(await gus.invoke<boolean>('ext:auto')))
  $('ext-list').replaceChildren(...list.map((e) => {
    const item = Object.assign(document.createElement('div'), { className: 'ext-item' })
    const row = Object.assign(document.createElement('div'), { className: 'row ext-row' })
    const lbl = Object.assign(document.createElement('div'), { className: 'lbl' })
    lbl.append(Object.assign(document.createElement('b'), { textContent: e.name }), Object.assign(document.createElement('small'), { textContent: e.enabled ? `Version ${e.version}` : 'Ausgeschaltet' }))
    const side = Object.assign(document.createElement('div'), { className: 'inline' })
    if (e.enabled) {
      const more = Object.assign(document.createElement('button'), { type: 'button', className: 'ghost', textContent: 'Details' })
      const show = async (open: boolean): Promise<void> => {
        more.setAttribute('aria-expanded', String(open))
        item.querySelector('.ext-details')?.remove()
        if (!open) { openDetails.delete(e.id); return }
        openDetails.add(e.id)
        const d = await gus.invoke<ExtDetails | null>('ext:details', e.id)
        if (d && openDetails.has(e.id) && !item.querySelector('.ext-details')) item.append(extensionDetails(e, d))
      }
      more.addEventListener('click', () => void show(more.getAttribute('aria-expanded') !== 'true'))
      void show(openDetails.has(e.id))
      side.append(more)
    }
    if (!e.builtin) {
      const rm = Object.assign(document.createElement('button'), { className: 'ghost', textContent: 'Entfernen' })
      twoStep(rm, 'Wirklich entfernen?', () => void dismiss(item, async () => { await gus.invoke('ext:remove', e.id); void renderExtensions() }))
      side.append(rm)
      const pin = e.enabled ? extras.pinSwitch(e.id) : null
      if (pin) side.append(Object.assign(document.createElement('span'), { className: 'ext-label', textContent: 'In der Leiste' }), pin)
      const power = Object.assign(document.createElement('button'), { type: 'button', className: 'switch' })
      power.setAttribute('role', 'switch')
      power.setAttribute('aria-checked', String(e.enabled))
      power.setAttribute('aria-label', `${e.name} einschalten`)
      power.addEventListener('click', async () => {
        power.disabled = true
        power.setAttribute('aria-checked', String(!e.enabled))
        if (!await gus.invoke('ext:enable', e.id, !e.enabled)) showToast({ id: 'ext', text: 'Erweiterung ließ sich nicht umschalten. Nach einem Neustart erneut versuchen', done: true, ok: false })
        void renderExtensions()
      })
      side.append(Object.assign(document.createElement('span'), { className: 'ext-label', textContent: 'Aktiv' }), power)
    }
    row.append(lbl, side)
    item.append(row)
    return item
  }))
}
$('ext-auto').addEventListener('click', async () => { $('ext-auto').setAttribute('aria-checked', String(await gus.invoke<boolean>('ext:auto', $('ext-auto').getAttribute('aria-checked') !== 'true'))) })
$('ext-update').addEventListener('click', async () => {
  const btn = $<HTMLButtonElement>('ext-update')
  btn.disabled = true
  $('ext-update-msg').textContent = 'Lädt von Google …'
  const n = await gus.invoke<number>('ext:update').catch(() => -1)
  btn.disabled = false
  $('ext-update-msg').textContent = n < 0 ? 'Update-Suche fehlgeschlagen. Internetverbindung prüfen' : n ? `${n} aktualisiert` : 'Alles ist aktuell'
  void renderExtensions()
})
$('ext-install').addEventListener('click', async () => {
  const btn = $<HTMLButtonElement>('ext-install')
  const msg = $('ext-msg')
  const field = $<HTMLInputElement>('ext-input')
  if (!field.value.trim()) { field.focus(); return } // nothing to ask Google for
  btn.disabled = true
  msg.classList.remove('bad')
  msg.textContent = 'Lädt von Google …'
  const r = await gus.invoke<{ ok: boolean; error?: string }>('ext:install', $<HTMLInputElement>('ext-input').value)
  btn.disabled = false
  msg.textContent = r.ok ? 'Installiert' : r.error ?? 'Fehlgeschlagen'
  msg.classList.toggle('bad', !r.ok)
  if (r.ok) { $<HTMLInputElement>('ext-input').value = ''; void renderExtensions() }
})
$('cfg-open').addEventListener('click', () => void gus.invoke('config:open'))
$('code-toggle').addEventListener('click', () => { const on = !$('settings').hasAttribute('data-code'); $('settings').toggleAttribute('data-code', on); $('code-toggle').setAttribute('aria-checked', String(on)) })
twoStep($('hist-clear'), 'Wirklich löschen?', () => void gus.invoke('history:clear').then(() => { $('hist-msg').textContent = 'Verlauf gelöscht' }))

// ───── appearance from config ─────
let themeSeen = false // the first config only sets the scheme, it does not fade
let wheelPreview: string | null = null // colour under the wheel, shown until the saved config catches up

// Which accent is in force: the wheel while dragging, then the page's own colour (if asked for), then the space's colour, then the global one.
function effectiveAccent(): string {
  const a = cfg!.config.appearance
  if (wheelPreview) return wheelPreview
  if (a.accent_from_page) {
    const t = tabsState.tabs.find((x) => x.id === tabsState.active)
    const p = t?.themeColor ? pageAccent(t.themeColor) : null
    if (p) return p
  }
  return tabsState.spaces.find((s) => s.id === tabsState.space)?.color ?? a.accent
}
// Scheme + accent. Cheap enough to run on every tab update, so a page or space change recolours at once.
function applyColors(): void {
  if (!cfg) return
  const a = cfg.config.appearance
  if (wheelPreview && wheelPreview.toLowerCase() === a.accent.toLowerCase()) wheelPreview = null
  const theme = cfg.dark ? 'dark' : 'light' // main resolves "system" and "schedule"; matchMedia in this view did not follow Windows
  const acc = effectiveAccent()
  const paint = (): void => {
    root.dataset.theme = theme
    root.dataset.tint = a.sidebar_tint
    applyAccent(root, acc, cfg!.dark)
  }
  if (themeSeen && root.dataset.theme !== theme && liquidOn() && typeof document.startViewTransition === 'function') { // a new scheme spreads as a circle instead of fading
    revealScheme(paint, theme === 'dark')
    return
  }
  if (themeSeen && motionOn() && (root.dataset.theme !== theme || root.dataset.accent !== (isHex(acc) ? 'custom' : acc) || root.style.getPropertyValue('--accent').toUpperCase() !== (isHex(acc) ? acc.toUpperCase() : ''))) { // colours fade for a moment instead of snapping
    root.setAttribute('data-switching', '')
    window.setTimeout(() => root.removeAttribute('data-switching'), 350)
  }
  themeSeen = true
  paint()
}
function applyAppearance(): void {
  if (!cfg) return
  const a = cfg.config.appearance
  root.toggleAttribute('data-fast', a.fast_mode)
  root.toggleAttribute('data-liquid', a.liquid && !a.fast_mode)
  body.toggleAttribute('data-hide-controls', a.hide_controls)
  body.toggleAttribute('data-collapse-bar', a.collapse_bar)
  body.toggleAttribute('data-scroll-hide', a.scroll_hide_bar)
  body.toggleAttribute('data-immersive', a.immersive)
  body.toggleAttribute('data-no-tab-close', !cfg.config.tabs.close_button)
  applyColors()
  root.dataset.icon = a.icon
  body.dataset.layout = a.layout
  body.dataset.density = a.density
  tabList.setAttribute('aria-orientation', a.layout === 'top' ? 'horizontal' : 'vertical')
  body.dataset.platform = cfg.platform
  applyShape(root, a.tab_radius)
  reportRect()
}

// ───── tab radius slider ─────
const radiusRange = $<HTMLInputElement>('radius-range')
radiusRange.addEventListener('input', () => { // live while dragging, saved on release
  applyShape(root, Number(radiusRange.value))
  reportRect()
  $('radius-val').textContent = `${radiusRange.value} px`
})
radiusRange.addEventListener('change', () => void gus.invoke('config:set', 'appearance', 'tab_radius', Number(radiusRange.value)))

// ───── accent wheel ─────
const accentPop = $('accent-pop')
const accentCustom = $('accent-custom')
const accentHex = (): string => { const a = cfg!.config.appearance.accent; return isHex(a) ? a : PRESETS[a] ?? PRESETS.orange! }
const wheel = mountWheel({
  root: $('wheel'), ring: $('wheel-ring'), sv: $('wheel-sv'), hex: $<HTMLInputElement>('accent-hex'),
  onLive: (hex) => { wheelPreview = hex; applyAppearance() }, // preview only, nothing written while dragging
  onCommit: (hex) => { wheelPreview = hex; void gus.invoke('config:set', 'appearance', 'accent', hex) },
})
function toggleWheel(open: boolean): void {
  accentPop.hidden = !open
  accentCustom.setAttribute('aria-expanded', String(open))
  if (open && cfg) { wheel.set(accentHex()); accentPop.scrollIntoView({ block: 'nearest' }) } // never open below the fold
  if (!open) { wheelPreview = null; applyAppearance() }
}
accentCustom.addEventListener('click', () => toggleWheel(!!accentPop.hidden))
$('accent-pop-close').addEventListener('click', () => { toggleWheel(false); accentCustom.focus() })
accentPop.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); toggleWheel(false); accentCustom.focus() } })

// ───── toast ─────
const toastEl = $('toast')
let toastTimer: number | undefined
let toastId = ''
let toastUndo = false
let toastOpen = false
let toastStay = false
let toastDone = false
const quiet = new Set<string>() // running downloads whose card has left: progress does not bring it back, the button shows it
const downloads = mountDownloads({
  invoke: (channel, ...args) => gus.invoke(channel, ...args), setShown: (el, shown) => setShown(el, shown), bump: (el, peak) => bump(el, peak), svg: (icon) => svg(icon),
  opened: () => { if (isDownload(toastId)) setShown(toastEl, false) },
})
function showToast(t: Toast): void {
  if (t.gone) { // the reason for it is over: take it back, unless another message has its place already
    if (t.id === toastId) { clearTimeout(toastTimer); toastEnd = null; setShown(toastEl, false) }
    return
  }
  downloads.track(t)
  const loading = isDownload(t.id) && !t.done
  if (isDownload(t.id) && (downloads.isOpen() || (loading && quiet.has(t.id)))) return
  if (t.done) quiet.delete(t.id)
  if (t.id !== 'libundo') commitDelete() // another message takes the undo button away
  toastId = t.id
  setShown(toastEl, true)
  $('toast-ico').setAttribute('href', t.undo ? '#i-undo' : isDownload(t.id) ? (!t.done ? '#i-download' : t.ok ? '#i-check' : '#i-x') : t.saved ? '#i-check' : '#i-info')
  const msg = t.pausable && t.paused ? t.text : t.done ? (t.ok ? `${t.saved ? 'Gespeichert' : 'Geladen'}: ${t.text}` : t.text) : `Lädt: ${t.text}`
  if ($('toast-text').textContent !== msg) $('toast-text').textContent = msg // the toast is a live region: a progress tick must not read the same words again
  const bar = $('toast-bar')
  bar.hidden = !!t.done || t.progress === undefined
  $('toast-fill').style.setProperty('--p', String(t.progress ?? 0)) // CSSOM, allowed under the CSP
  toastUndo = !!t.undo
  $('toast-reveal').textContent = t.undo ? 'Rückgängig' : 'Im Ordner zeigen'
  $('toast-reveal').hidden = !(t.done && (t.ok || t.undo))
  toastOpen = !!t.open
  if (t.open) { $('toast-reveal').textContent = t.open; $('toast-reveal').hidden = false }
  $('toast-pause').hidden = !t.pausable || !!t.done
  toastStay = !!t.stay
  $('toast-cancel').hidden = !t.stay && (!t.cancellable || !!t.done)
  $('toast-cancel').textContent = t.stay ? 'Warten' : 'Abbrechen'
  $('toast-pause').textContent = t.paused ? 'Fortsetzen' : 'Pausieren'
  if (!!t.done !== toastDone) { toastDone = !!t.done; if (toastDone) { slideIn($('toast-text')); bump($('toast-reveal'), 1.12) } } // the result arrives with a little motion
  // A running download shows its card for a moment only. Its progress ticks must not restart that moment.
  if (!(loading && toastEnd?.id === t.id && toastEnd.loading)) {
    clearTimeout(toastTimer)
    toastEnd = loading ? { id: t.id, ms: 6000, loading } : t.done ? { id: t.id, ms: t.stay ? Infinity : t.undo ? 6000 : t.open ? 30_000 : 10_000 } : null
    toastRun(toastEnd?.ms ?? 0)
  }
  cards.paint()
}
// A message that is being read or aimed at does not vanish under the pointer or the keyboard focus; it leaves a moment after both are gone.
let toastEnd: { id: string; ms: number; loading?: boolean } | null = null
function toastRun(ms: number): void {
  clearTimeout(toastTimer)
  if (!toastEnd || toastEnd.ms === Infinity || toastEl.matches(':hover, :focus-within') || 'held' in toastEl.dataset) return
  const { id, loading } = toastEnd
  toastTimer = window.setTimeout(() => { if (loading) quiet.add(id); if (id === 'libundo') commitDelete(); setShown(toastEl, false); void gus.invoke('toast:dismiss', id) }, ms)
}
toastEl.addEventListener('mouseenter', () => clearTimeout(toastTimer))
toastEl.addEventListener('focusin', () => clearTimeout(toastTimer))
for (const ev of ['mouseleave', 'focusout']) toastEl.addEventListener(ev, () => toastRun(Math.min(toastEnd?.ms ?? 0, 4000)))
toastEl.addEventListener('keydown', (e) => { if (e.key === 'Escape' && toastEnd) { e.stopPropagation(); if (toastEnd.id === 'libundo') commitDelete(); setShown(toastEl, false); void gus.invoke('toast:dismiss', toastEnd.id); toastEnd = null } })
// What is seen floats over the page in views of their own (ui/cards.ts); these elements stay the source of truth.
const cards = mountCards([
  // A page could ask for a click where "Erlauben" is about to appear: the pointer has to wait a moment.
  { slot: 'perm', el: $('perm'), accepts: (id) => id !== 'perm-allow' || performance.now() - permShownAt > 600 },
  { slot: 'dl', el: downloads.panel, anchor: () => downloads.button, enter: downloads.enter, leave: downloads.leave },
  { slot: 'toast', el: toastEl, enter: () => clearTimeout(toastTimer), leave: () => toastRun(Math.min(toastEnd?.ms ?? 0, 4000)) },
], {
  send: (slot, model) => void gus.invoke('toast:paint', slot, model),
  hidden: () => screen === 'command', // the command bar takes the place under the address
  zoom: () => (cfg?.config.appearance.ui_scale ?? 100) / 100,
})
gus.on('toast-act', (raw: string) => cards.act(raw))
$('toast-pause').addEventListener('click', () => void gus.invoke('toast:pause', toastId))
$('toast-cancel').addEventListener('click', () => { if (toastStay) setShown(toastEl, false); else void gus.invoke('toast:cancel', toastId) })
$('toast-reveal').addEventListener('click', () => {
  if (toastOpen) void gus.invoke('toast:open', toastId)
  else if (toastUndo) { setShown(toastEl, false); if (toastId === 'libundo') undoDelete(); else void gus.invoke('tab:reopen') } else void gus.invoke('toast:reveal', toastId)
})

// ───── page rect: tells main where the page view goes ─────
const stage = $('stage')
let lastRect = ''
// Which edges of the page border the frame or a panel, not the window's end (core/geometry.ts decides the corners from that).
// The notes drawer and the notebook beside a PDF are panels inside the stage: the page ends at them.
const frameEl = document.querySelector<HTMLElement>('.window')!
function pageEdges(r: DOMRect, drawer: boolean, book: boolean): string {
  const w = frameEl.getBoundingClientRect()
  const edges = [r.top - w.top > 1 && 'top', (book || r.left - w.left > 1) && 'left', w.bottom - r.bottom > 1 && 'bottom', (drawer || w.right - r.right > 1) && 'right'].filter(Boolean).join(' ')
  const round = roundedCorners(edges)
  const of = (c: 'tl' | 'tr' | 'br' | 'bl'): string => (round.includes(c) ? 'var(--radius-window)' : '0px')
  body.style.setProperty('--page-radius', (['tl', 'tr', 'br', 'bl'] as const).map(of).join(' ')) // the shell's own screens
  for (const side of ['tl', 'tr'] as const) body.style.setProperty(`--page-${side}`, of(side)) // the loading bar above the page
  return edges
}
function reportRect(): void {
  const r = stage.getBoundingClientRect()
  const nw = $('notes-drawer').hidden ? 0 : $('notes-drawer').offsetWidth + 8
  const k = (cfg?.config.appearance.ui_scale ?? 100) / 100 // the shell is zoomed; the page view is placed in real window pixels
  const nl = $('note-screen').hasAttribute('data-beside') ? $('note-screen').offsetWidth : 0 // the notebook beside a PDF
  const w = Math.max(0, r.width - nw - nl)
  const radius = Math.round(WINDOW_RADIUS * shapeVars(cfg?.config.appearance.tab_radius ?? 'round').round)
  const edges = pageEdges(r, nw > 0, nl > 0)
  const color = getComputedStyle(document.documentElement).getPropertyValue('--chrome').trim()
  const s = `${(r.x + nl) * k},${r.y * k},${w * k},${r.height * k},${edges},${color},${radius}`
  if (s === lastRect) return
  lastRect = s
  void gus.invoke('page:rect', { x: (r.x + nl) * k, y: r.y * k, width: w * k, height: r.height * k, edges, color, radius })
}
// ───── the person's own website on the start page: main lays the page over #home-view (main/homecard.ts) ─────
let homeState: HomeState = { phase: 'loading' }
let lastHome = ''
function reportHome(): void {
  const t = cfg?.config.tabs
  const on = !!t && t.new_tab === 'home' && !!t.home && !tabsState.priv && screen !== 'layout'
  const start = $('start')
  $('home-card').hidden = !on
  start.toggleAttribute('data-home', on)
  if (on) $('home-name').textContent = hostOfUrl(t.home).replace(/^www\./, '') || displayUrl(t.home)
  const box = $('home-view'), r = box.getBoundingClientRect(), s = start.getBoundingClientRect()
  const drawer = $('notes-drawer').hidden ? 0 : $('notes-drawer').offsetWidth + 8
  const w = Math.min(r.right, stage.getBoundingClientRect().right - drawer) - r.left
  const seen = on && screen === 'browse' && w > 0 && r.height > 0
  const round = parseFloat(getComputedStyle(box).borderTopLeftRadius) || 0
  // The start page is painted, the website lies behind it as soon as a menu or a tooltip lifts the shell: a hole keeps it in sight.
  const x = r.left - s.left, y = r.top - s.top, a = Math.min(round, w / 2, r.height / 2), arc = (dx: number, dy: number): string => `a${a} ${a} 0 0 1 ${dx} ${dy}`
  start.style.clipPath = seen && homeState.phase === 'live'
    ? `path(evenodd, "M0 0H${s.width}V${s.height}H0Z M${x + a} ${y}h${w - 2 * a}${arc(a, a)}v${r.height - 2 * a}${arc(-a, a)}h${2 * a - w}${arc(-a, -a)}v${2 * a - r.height}${arc(a, -a)}Z")` : ''
  const k = (cfg?.config.appearance.ui_scale ?? 100) / 100
  const rect = seen ? { x: r.left * k, y: r.top * k, width: w * k, height: r.height * k, radius: round * k } : null
  const key = JSON.stringify(rect)
  if (key === lastHome) return
  lastHome = key
  void gus.invoke('home:rect', rect)
}
gus.on('home', (s: HomeState) => {
  homeState = s
  $('home-note').textContent = s.phase === 'loading' ? 'Lädt …' : s.phase === 'error' ? s.text ?? '' : ''
  $('home-retry').hidden = s.phase !== 'error'
  reportHome()
})
$('home-reload').addEventListener('click', () => { kick($('home-reload'), 'spin', 520); void gus.invoke('home:reload') })
$('home-retry').addEventListener('click', () => void gus.invoke('home:reload'))
$('home-open').addEventListener('click', () => void gus.invoke('home:open'))
new ResizeObserver(reportHome).observe($('home-view'))

const onMove = (): void => { reportRect(); reportHome(); cards.paint() } // the message follows the address bar wherever it goes
const moved = new ResizeObserver(onMove)
moved.observe(stage)
moved.observe($('site'))
new MutationObserver(onMove).observe(body, { attributes: true, attributeFilter: ['data-layout', 'data-sidebar', 'data-focus'] })
new MutationObserver(onMove).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] }) // the corners take the frame colour

// ───── peek bar & split handle ─────
$('peek-keep').addEventListener('click', () => void gus.invoke('peek:keep'))
$('peek-close').addEventListener('click', () => void gus.invoke('peek:close'))
const splitHandle = $('split-handle')
splitHandle.addEventListener('mousedown', (e) => {
  e.preventDefault()
  splitHandle.classList.add('dragging')
  void gus.invoke('ui:top', true)
  const move = (ev: MouseEvent) => {
    const r = stage.getBoundingClientRect()
    const nw = $('notes-drawer').hidden ? 0 : $('notes-drawer').offsetWidth + 8
    const w = Math.max(100, r.width - nw)
    const ratio = Math.max(0.2, Math.min(0.8, (ev.clientX - r.left) / w))
    splitHandle.style.setProperty('--split-r', String(ratio))
    void gus.invoke('split:ratio', ratio)
  }
  const up = () => {
    splitHandle.classList.remove('dragging')
    window.removeEventListener('mousemove', move)
    window.removeEventListener('mouseup', up)
    void gus.invoke('ui:top', false)
  }
  window.addEventListener('mousemove', move)
  window.addEventListener('mouseup', up)
})

// ───── inline tab rename ─────
gus.on('rename', ({ id, title }: { id: number; title: string }) => {
  const el = tabEls.get(id)
  if (!el) return
  const titleSpan = el.querySelector('.title')
  if (!titleSpan) return
  const inp = Object.assign(document.createElement('input'), { className: 'tab-rename-input', value: title, maxLength: 80 })
  titleSpan.replaceChildren(inp)
  inp.focus(); inp.select()
  inp.addEventListener('click', (e) => e.stopPropagation()) // placing the caret must not activate the tab, which takes the focus away
  let done = false
  const finish = (save: boolean) => {
    if (done) return
    done = true
    const name = inp.value
    inp.remove() // a row that still holds a field is never repainted
    if (save && name !== title) void gus.invoke('tab:rename', id, name) // unchanged: the tab keeps following the page's title
    renderTabs()
  }
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.key === 'Enter') { e.preventDefault(); finish(true) }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false) }
  })
  inp.addEventListener('blur', () => finish(true))
})

// ───── site info inspector ─────
const siteInfoOverlay = $('site-info-overlay')
function renderSiteInfo(s: SiteInfoState | null): void {
  if (!s) return
  $('si-host').textContent = s.host
  const badge = $('si-sec')
  badge.textContent = s.secure ? 'Verschlüsselt' : s.local ? 'Lokal' : 'Nicht verschlüsselt'
  badge.dataset.sec = s.secure ? 'secure' : s.local ? 'local' : 'insecure'
  $('si-blocked').hidden = s.blocked < 0
  $('si-blocked').textContent = s.blocked === 0 ? 'Bisher nichts blockiert' : `${s.blocked} Tracker und Werbeanfragen blockiert`
  const hostBox = $('si-hosts')
  hostBox.hidden = s.blockedHosts.length === 0
  hostBox.replaceChildren(...s.blockedHosts.map((h) => {
    const row = document.createElement('div')
    row.append(Object.assign(document.createElement('span'), { textContent: h.host }), Object.assign(document.createElement('b'), { textContent: String(h.count) }))
    return row
  }))
  const resetHidden = $('si-reset-hidden')
  resetHidden.hidden = s.hiddenElements === 0
  resetHidden.textContent = s.hiddenElements ? `Zurücksetzen (${s.hiddenElements})` : 'Zurücksetzen'
  const zoom = $<HTMLSelectElement>('si-zoom')
  const exact = [...zoom.options].some((o) => Number(o.value) === s.zoom)
  if (exact) zoom.value = String(s.zoom)
  else { zoom.value = '100'; zoom.title = `Aktuell ${s.zoom} %; wähle einen Wert zum Speichern` }
  $('si-dusk').setAttribute('aria-checked', String(s.dusk))
  const blockerBtn = $<HTMLButtonElement>('si-blocker')
  blockerBtn.setAttribute('aria-checked', String(!s.blockerOff && !s.blockerSiteOff))
  blockerBtn.disabled = s.blockerOff // off for everyone: the site switch has nothing to add
  blockerBtn.title = s.blockerOff ? 'Der Blocker ist in den Einstellungen für alle Websites ausgeschaltet' : ''
  $('si-js').setAttribute('aria-checked', String(!s.jsOff))
  $('si-awake').setAttribute('aria-checked', String(s.keepAwake))
  $('si-history').setAttribute('aria-checked', String(!s.noHistory))
  const permBox = $('si-permissions')
  permBox.hidden = s.permissions.length === 0
  permBox.replaceChildren(...s.permissions.map((p) => {
    const row = document.createElement('div')
    row.append(Object.assign(document.createElement('b'), { textContent: p.label }), document.createTextNode(p.decision === 'allow' ? ' · erlaubt' : ' · blockiert'))
    return row
  }))
  $('si-clear-perms').hidden = s.permissions.length === 0
  setShown(siteInfoOverlay, true)
  void calm.siteFacts()
  void gus.invoke('ui:top', true)
}
// The page is a view of its own above the shell: it may only come back to the top after the dialog has played its exit.
function closeModal(el: HTMLElement): void {
  if (el.hidden || el.hasAttribute('data-leaving')) return
  setShown(el, false)
  window.setTimeout(() => { if (siteInfoOverlay.hidden && qrOverlay.hidden) void gus.invoke('ui:top', false) }, motionOn() ? EXIT_MS + 30 : 0) // not while the other dialog took over (Website-Info → QR)
}
const closeSiteInfo = () => closeModal(siteInfoOverlay)
$('btn-site-info').addEventListener('click', () => void gus.invoke<SiteInfoState | null>('site:info').then(renderSiteInfo))
gus.on('site-info', renderSiteInfo)
$('si-close').addEventListener('click', closeSiteInfo)
siteInfoOverlay.addEventListener('mousedown', (e) => { if (e.target === siteInfoOverlay) closeSiteInfo() })
$('si-dusk').addEventListener('click', () => void gus.invoke<SiteInfoState | null>('site:toggle-dusk').then(renderSiteInfo))
$('si-blocker').addEventListener('click', () => void gus.invoke<SiteInfoState | null>('site:toggle-blocker').then(renderSiteInfo))
$('si-js').addEventListener('click', () => void gus.invoke<SiteInfoState | null>('site:toggle-js').then(renderSiteInfo))
$<HTMLSelectElement>('si-zoom').addEventListener('change', (e) => void gus.invoke<SiteInfoState | null>('site:set-zoom', Number((e.target as HTMLSelectElement).value)).then(renderSiteInfo))
$('si-awake').addEventListener('click', () => void gus.invoke<SiteInfoState | null>('site:toggle-awake').then(renderSiteInfo))
$('si-history').addEventListener('click', () => void gus.invoke<SiteInfoState | null>('site:toggle-history').then(renderSiteInfo))
const runSiteCommand = (id: string) => {
  closeSiteInfo()
  window.setTimeout(() => void gus.invoke('cmd:run', id), motionOn() ? EXIT_MS + 50 : 0)
}
$('si-hide').addEventListener('click', () => runSiteCommand('hide_element'))
$('si-reset-hidden').addEventListener('click', () => runSiteCommand('reset_hidden'))
$('si-clear-perms').addEventListener('click', () => void gus.invoke<SiteInfoState | null>('site:clear-permissions').then(renderSiteInfo))
twoStep($('si-clear'), 'Wirklich löschen?', () => { closeSiteInfo(); void gus.invoke('site:clear') })
$('si-qr').addEventListener('click', () => { closeSiteInfo(); void gus.invoke<{ url: string; title: string; svg: string } | null>('qr:get').then((q) => { if (q) showQr(q) }) })

// ───── QR code modal ─────
const qrOverlay = $('qr-overlay')
let qrUrl = ''
function showQr(q: { url: string; title: string; svg: string; phone?: boolean }): void {
  qrUrl = q.url
  $('qr-phone').hidden = $('qr-stop').hidden = !q.phone
  $('qr-title').textContent = q.title
  $('qr-url').textContent = q.url
  const doc = new DOMParser().parseFromString(q.svg, 'image/svg+xml')
  $('qr-box').replaceChildren(doc.documentElement)
  setShown(qrOverlay, true)
  void gus.invoke('ui:top', true)
}
const closeQr = () => closeModal(qrOverlay)
gus.on('qr', showQr)
$('qr-close').addEventListener('click', closeQr)
$('qr-stop').addEventListener('click', () => { void gus.invoke('phone:stop'); closeQr() })
qrOverlay.addEventListener('mousedown', (e) => { if (e.target === qrOverlay) closeQr() })
$('qr-copy').addEventListener('click', async () => {
  if (!qrUrl) return
  extras.flash($('qr-copy'), await extras.copyText(qrUrl) ? 'Kopiert' : 'Kopieren fehlgeschlagen') // the toast sits behind the dialog: the button itself confirms
})

// ───── notes: the drawer beside a page and the note tab (notes.ts) ─────
const notes = mountNotes({ gus, setShown: (el, shown) => setShown(el, shown), reportRect: () => { onMove(); window.setTimeout(onMove, EXIT_MS + 30) }, svg, confirm: twoStep, activeNote: () => noteIdOf(tabsState.tabs.find((t) => t.id === tabsState.active)?.url ?? ''), scale: () => (cfg?.config.appearance.ui_scale ?? 100) / 100 })
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeSiteInfo(); closeQr() }
})

// ───── wiring ─────
// ───── spaces by swipe, and the direction they come in from ─────
let slide = 0 // set by a swipe or a click on a space, not by the keyboard: that one stays instant
let swipe = 0, swiped = false, swipeRest: number | undefined
$('side-el').addEventListener('wheel', (e) => {
  if (body.dataset.layout === 'top' || tabsState.priv || tabsState.spaces.length < 2 || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
  e.preventDefault()
  clearTimeout(swipeRest)
  swipeRest = window.setTimeout(() => { swipe = 0; swiped = false }, 200) // one swipe is one step, however long the touchpad keeps rolling
  if (swiped) return
  swipe += e.deltaX
  if (Math.abs(swipe) < 80) return
  swiped = true
  slide = Math.sign(swipe)
  void gus.invoke('space:set', neighbourSpace(tabsState, tabsState.space, slide > 0 ? 1 : -1))
}, { passive: false })

// ───── mini player for the page that plays out of sight ─────
function renderMedia(): void {
  const m = tabsState.media
  const t = m && tabsState.tabs.find((x) => x.id === m.id)
  setShown($('media'), !!t)
  if (!m || !t) return
  const go = $('media-go')
  go.textContent = t.customTitle || t.title || displayUrl(t.url)
  const toggle = $('media-toggle'), mute = $('media-mute')
  toggle.setAttribute('aria-label', m.playing ? 'Pause' : 'Abspielen')
  toggle.querySelector('use')!.setAttribute('href', m.playing ? '#i-pause' : '#i-play')
  mute.setAttribute('aria-label', t.muted ? 'Ton einschalten' : 'Stumm schalten')
  mute.querySelector('use')!.setAttribute('href', t.muted ? '#i-mute' : '#i-sound')
}
$('media-go').addEventListener('click', () => { if (tabsState.media) void gus.invoke('tab:activate', tabsState.media.id) })
$('media-toggle').addEventListener('click', () => void gus.invoke('media:toggle'))
$('media-mute').addEventListener('click', () => { if (tabsState.media) void gus.invoke('tab:mute', tabsState.media.id) })

gus.on('tabs', (s: TabsState) => {
  const left = tabsState.space
  tabsState = s
  renderTabState()
  if (slide && s.space !== left) {
    if (motionOn()) tabList.animate([{ opacity: 0, translate: `${slide * 24}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 250, easing: 'cubic-bezier(.22, 1, .36, 1)' }) // --dur-base and --ease-out: the length of the list-swap class that renderTabs plays too
    slide = 0
  }
})
function renderTabState(): void {
  applyColors()
  body.toggleAttribute('data-priv', tabsState.priv); renderSpaces(); renderSpaceChip(); renderPins(); renderTabs(); renderTopbar(); renderSpaceSettings(); renderMedia(); updateLive()
  if (!tabOverlay.hidden) renderTabOverlay() // the overview follows the tabs: a tab closed from it leaves the list
  if (shellNotes !== ownNotes()) notes.screen((shellNotes = !shellNotes))
  notes.beside(pdfFront())
  notes.refresh()
}
$('profile-switch').addEventListener('click', () => void gus.invoke('space:menu'))
gus.on('settings-page', (p: string) => extras.showPage(p))
gus.on('cookie-guide', () => { extras.showPage('import'); void extras.startCookieGuide() })
gus.on('screen', applyScreen)
gus.on('settings-back', () => { if (!extras.back()) void gus.invoke('screen:set', 'browse') })
gus.on('config', (c: ConfigState) => { cfg = c; setLanguage(c.config.appearance.language); applyAppearance(); extras.onConfig(); renderSettings(); renderBlocks(); renderTabs(); renderTopbar() })
gus.on('find', renderFind)
gus.on('toast', showToast)
gus.on('favicon', (host: string) => { favCache.delete(host); renderTabs(); renderPins() })
gus.on('sidebar', toggleSidebar)
// A hidden sidebar: main watches the pointer and says when it is at the edge.
function reportHiddenSide(): void {
  const hidden = body.dataset.sidebar === 'hidden' || body.hasAttribute('data-reveal')
  void gus.invoke('sidebar:hidden', !hidden ? null : body.dataset.layout === 'right' ? 'right' : body.dataset.layout === 'top' ? 'top' : 'left')
}
new MutationObserver(reportHiddenSide).observe(body, { attributes: true, attributeFilter: ['data-sidebar', 'data-reveal', 'data-layout'] })
gus.on('reveal', (on: boolean) => {
  if (on && (body.dataset.sidebar === 'hidden' || sideTimer !== undefined)) { body.setAttribute('data-reveal', ''); setSideHidden(false) }
  else if (!on && body.hasAttribute('data-reveal')) setSideHidden(true, () => body.removeAttribute('data-reveal'))
})
gus.on('focus-set', (on: boolean) => body.toggleAttribute('data-focus', !!on))
gus.on('near', (on: boolean) => body.toggleAttribute('data-near', on))
gus.on('focus', () => {
  if (screen !== 'browse') return
  body.toggleAttribute('data-focus')
  if (body.hasAttribute('data-focus')) showToast({ id: 'focus', text: 'Fokus an. Zurück mit Strg+Umschalt+F', done: true, ok: false })
})
$('win-min').addEventListener('click', () => void gus.invoke('win:min'))
$('win-max').addEventListener('click', () => void gus.invoke('win:max'))
$('win-close').addEventListener('click', () => void gus.invoke('win:close'))
gus.on('window', (s: { maximized: boolean; fullscreen: boolean }) => {
  body.toggleAttribute('data-fullscreen', s.fullscreen)
  const b = $('win-max')
  b.setAttribute('aria-label', s.maximized ? 'Verkleinern' : 'Maximieren')
  b.firstElementChild!.firstElementChild!.setAttribute('href', s.maximized ? '#i-win-restore' : '#i-win-max')
})
gus.on('library', (kind: typeof libKind) => { extras.showPage('daten'); setLibKind(kind) })
gus.on('sync', (s: SyncStatus) => { lastSync = s; renderSync(s) })
void gus.invoke<SyncStatus>('sync:status').then((s) => { lastSync = s; renderSync(s) })

// ───── tab overlay: visual grid of all open tabs (Strg+Umschalt+A) ─────
const tabOverlay = $('tab-overlay')
const tabOverlayInput = $<HTMLInputElement>('tab-overlay-input')
const tabOverlayList = $('tab-overlay-list')
const tabOverlayCount = $('tab-overlay-count')

function openTabOverlay(): void {
  if (screen !== 'browse') return
  setShown(tabOverlay, true)
  tabOverlayInput.focus()
  tabOverlayInput.select()
  renderTabOverlay()
  void gus.invoke('ui:top', true)
}

function closeTabOverlay(): void {
  setShown(tabOverlay, false)
  void gus.invoke('ui:top', false)
}

function renderTabOverlay(): void {
  const q = tabOverlayInput.value.toLowerCase()
  const tabs = tabsState.tabs.filter((t) =>
    !q || t.title.toLowerCase().includes(q) || t.url.toLowerCase().includes(q) || displayUrl(t.url).toLowerCase().includes(q)
  )
  tabOverlayCount.textContent = `${tabs.length} ${tabs.length === 1 ? 'Tab' : 'Tabs'}`
  const at = overlayRows().indexOf(document.activeElement as HTMLElement) // a row that disappears (closed here, or by a page) hands its focus to a neighbour
  if (!tabs.length) { tabOverlayList.replaceChildren(Object.assign(document.createElement('p'), { className: 'lib-empty', textContent: q ? 'Kein Tab gefunden. Versuch ein anderes Wort.' : 'Keine Tabs offen.' })); if (at >= 0) tabOverlayInput.focus(); return }
  tabOverlayList.replaceChildren(...tabs.map((t) => {
    const row = document.createElement('div')
    row.className = 'tab-grid-row'
    row.setAttribute('role', 'option')
    row.setAttribute('aria-selected', String(t.id === tabsState.active))
    row.tabIndex = 0
    const fav = document.createElement('span')
    fav.className = 'fav'
    paintFav(fav, t.url, initial(t))
    const title = document.createElement('span')
    title.className = 't'
    title.textContent = t.customTitle || t.title || displayUrl(t.url) || 'Neuer Tab'
    const url = document.createElement('span')
    url.className = 'u'
    url.textContent = displayUrl(t.url)
    const state = document.createElement('span')
    state.className = 'state'
    const st = t.priv ? 'private' : t.audible || t.muted ? 'audio' : t.sleeping ? 'sleeping' : ''
    state.title = st === 'private' ? 'Privater Tab: Verlauf und Cookies werden nicht gespeichert'
      : st === 'audio' ? (t.muted ? 'Tab ist stumm. Klick schaltet den Ton wieder an' : 'Tab spielt Ton. Klick schaltet ihn stumm')
      : st === 'sleeping' ? 'Tab schläft und braucht keinen Speicher. Klick weckt ihn' : ''
    if (st === 'private') state.append(svg('i-private'))
    else if (st === 'audio') state.append(svg(t.muted ? 'i-mute' : 'i-sound'))
    const close = document.createElement('button')
    close.className = 'close'
    close.setAttribute('aria-label', `Tab schließen: ${title.textContent}`)
    close.append(svg('i-x'))
    close.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); void gus.invoke('tab:close', t.id) })
    row.append(fav, title, url, state, close)
    row.addEventListener('click', () => { void gus.invoke('tab:activate', t.id); closeTabOverlay() })
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); void gus.invoke('tab:activate', t.id); closeTabOverlay() }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); void gus.invoke('tab:close', t.id) }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
        e.preventDefault()
        const all = overlayRows()
        const to = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : all.indexOf(row) + (e.key === 'ArrowDown' ? 1 : -1)
        if (to < 0) tabOverlayInput.focus(); else all[Math.min(to, all.length - 1)]!.focus()
      }
    })
    return row
  }))
  if (at >= 0 && !tabOverlayList.contains(document.activeElement)) (overlayRows()[Math.min(at, tabs.length - 1)] ?? tabOverlayInput).focus()
}
const overlayRows = (): HTMLElement[] => [...tabOverlayList.querySelectorAll<HTMLElement>('.tab-grid-row')]
tabOverlayInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); overlayRows()[0]?.focus() }
  else if (e.key === 'Enter') { e.preventDefault(); overlayRows()[0]?.click() } // type, Enter: the first hit
})

$('tab-overlay-close').addEventListener('click', closeTabOverlay)
tabOverlayInput.addEventListener('input', renderTabOverlay)
tabOverlay.addEventListener('mousedown', (e) => { if (e.target === tabOverlay) closeTabOverlay() })

// Closing everything cannot be undone with one key, so the button asks once.
twoStep($('tab-overlay-close-all'), 'Wirklich alle schließen?', () => {
  const toClose = [...tabsState.tabs].filter((t) => !t.sleeping)
  for (const t of toClose) void gus.invoke('tab:close', t.id)
  closeTabOverlay()
})

$('tab-overlay-focus').addEventListener('click', () => {
  body.toggleAttribute('data-focus')
  const on = body.hasAttribute('data-focus')
  showToast({ id: 'focus', text: on ? 'Fokus an. Zurück mit Strg+Umschalt+F' : 'Fokus aus', done: true, ok: false })
  closeTabOverlay()
})

// Keyboard: Strg+Umschalt+A öffnet die Tab-Übersicht, Escape schließt sie
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && e.key === 'A') { e.preventDefault(); openTabOverlay() }
  else if (e.key === 'Escape' && !tabOverlay.hidden) { e.preventDefault(); closeTabOverlay() }
})

// ───── dialogs: focus moves in, stays in (Tab) and goes back to where it came from ─────
const dialogs = ['welcome', 'tab-overlay', 'site-info-overlay', 'qr-overlay'].map((id) => $(id))
const dialogOpen = new Map(dialogs.map((d) => [d, !d.hidden]))
let lastOutside: HTMLElement | null = null // the last control outside every dialog that had focus: where a closing dialog hands it back
const focusables = (d: HTMLElement): HTMLElement[] => [...d.querySelectorAll<HTMLElement>('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !(x as HTMLButtonElement).disabled && x.offsetParent !== null)
document.addEventListener('focusin', (e) => { if (e.target instanceof HTMLElement && !dialogs.some((d) => d.contains(e.target as Node))) lastOutside = e.target })
const dialogWatch = new MutationObserver((list) => {
  for (const { target } of list) {
    const d = target as HTMLElement
    const open = !d.hidden
    if (open === dialogOpen.get(d)) continue
    dialogOpen.set(d, open)
    if (open) { if (!d.contains(document.activeElement)) { const f = focusables(d); (f.find((x) => x.matches('.ghost.solid')) ?? f[0])?.focus() } } // on the main button, so Enter confirms and Escape leaves
    else if (lastOutside?.isConnected && (!document.activeElement || document.activeElement === body || d.contains(document.activeElement))) lastOutside.focus({ preventScroll: true }) // the hidden button may still be the active element until the next frame
  }
})
dialogs.forEach((d) => dialogWatch.observe(d, { attributes: true, attributeFilter: ['hidden'] }))
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return
  const d = dialogs.find((x) => !x.hidden && !x.hasAttribute('data-leaving'))
  const f = d ? focusables(d) : []
  if (!d || !f.length) return
  const i = f.indexOf(document.activeElement as HTMLElement)
  if (e.shiftKey ? i <= 0 : i < 0 || i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0]!.focus() } // aria-modal is a promise: Tab does not walk out behind the dialog
})

// ───── forms: Enter does what the button beside the field does; the text of a switch is part of the switch ─────
document.addEventListener('input', (e) => { if (e.target instanceof HTMLInputElement && e.target !== findInput) e.target.removeAttribute('aria-invalid') })
for (const [field, button] of [['space-new', 'space-add'], ['profile-new', 'profile-add'], ['snap-name', 'snap-save'], ['start-link-url', 'start-link-add'], ['ext-input', 'ext-install'], ['sync-url', 'sync-enable'], ['sync-key', 'sync-enable']] as const) {
  $(field).addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $(button).click() } })
}
$('start-link-name').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('start-link-url').focus() } })
for (const box of [$('settings'), $('site-info')]) {
  box.addEventListener('click', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.row > .lbl, .row > .si-lbl')?.parentElement
    const sw = row?.querySelectorAll<HTMLElement>(':scope > .switch')
    if (sw?.length === 1 && getSelection()?.isCollapsed !== false) sw[0]!.click() // a drag over the words selects them and does not flip anything
  })
}
