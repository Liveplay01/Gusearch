// Library window: every part and block, sorted by what it does (core/library.ts). A click takes it into use or out; what is in use
// wears an accent frame. Runs in its own window; talks to main only through window.gus.
import { partById } from '../core/layout.ts'
import { CATS, libraryOf, partnersOf, type Entry } from '../core/library.ts'
import { applyAccent, applyShape } from './accent.ts'
import { setLanguage, translateCurrent } from './i18n.ts'
import { mountPreview } from './preview.ts'
import type { BlockInfo, ConfigState } from '../shared/types.ts'

type Gus = { invoke: <T = unknown>(ch: string, ...a: unknown[]) => Promise<T>; on: (ch: string, cb: (p: never) => void) => () => void }
declare global { interface Window { gus: Gus } }
const gus = window.gus
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T
const root = document.documentElement

const TYPE_ICON: Record<string, string> = { extension: 'block', link: 'globe', command: 'cmd', search: 'search', text: 'info', style: 'brush', clock: 'clock', date: 'calendar', greeting: 'sun', tabcount: 'tabs', blocked: 'shield', note: 'note' }
const iconFor = (b: BlockInfo): string => partById(b.id)?.icon ?? (b.icon || TYPE_ICON[b.type] || 'block')
const svg = (id: string) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'ico'); s.setAttribute('aria-hidden', 'true'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', `#${id}`); s.append(u); return s }
const node = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e }

let blocks: BlockInfo[] = []
let onlyUsed = false
let dragItem: string | null = null // set by main when an item is picked up in the shell window: dropping it here hides it
const peek = mountPreview($('block-list'), (id) => blocks.find((b) => b.id === id))

async function toggle(b: BlockInfo): Promise<void> {
  if (!b.enabled) for (const id of partnersOf(b.id)) if (blocks.find((x) => x.id === id)?.enabled) await gus.invoke('block:toggle', id, false)
  await gus.invoke('block:toggle', b.id, !b.enabled)
}

const WHERE: Record<string, string> = { topbar: 'oben', bottombar: 'unten', sidebar: 'seitlich', sidetop: 'seitlich', start: 'Start' }
const isUsed = (e: Entry): boolean => e.b.enabled && !e.b.error

// The shape of the face tells the kind: icon (button), little window (area), content (widget), letter (link), sample (look).
function face({ b, cat, name, sample }: Entry): HTMLElement {
  if (cat === 'areas') return node('span', { className: 'lib-pane', ariaHidden: 'true' }, node('i'))
  if (cat === 'links') return node('span', { className: 'lib-letter', ariaHidden: 'true', textContent: name.charAt(0).toUpperCase() })
  if (cat === 'widgets' || cat === 'looks') return node('span', { className: 'lib-sample', ariaHidden: 'true', textContent: sample || b.label || name })
  return node('span', { className: 'lib-ico' }, b.type === 'extension' ? Object.assign(new Image(18, 18), { src: `crx://extension-icon/${b.id.slice(4)}/32/2`, alt: '' }) : svg(`i-${iconFor(b)}`))
}

function make(e: Entry): HTMLElement {
  const { b, cat } = e
  const locked = !!partById(b.id)?.locked
  const used = isUsed(e)
  const tile = node('button', { type: 'button', className: 'tile' })
  Object.assign(tile.dataset, { chip: b.id, id: b.id, cat })
  if (b.error) { tile.dataset.broken = ''; tile.title = `Fehler: ${b.error}` }
  else tile.setAttribute('aria-pressed', String(used))
  if (locked) tile.setAttribute('aria-disabled', 'true') // not disabled: it still has to explain itself on hover and focus
  tile.addEventListener('click', () => { if (b.error) void gus.invoke('block:open', b.id); else if (!locked) void toggle(b) })
  if (b.type !== 'style' && !b.error) { // everything with a place can be dragged out of here into a bar of the shell
    tile.draggable = true
    tile.addEventListener('dragstart', (ev) => {
      ev.dataTransfer!.setData('text/plain', b.id)
      ev.dataTransfer!.effectAllowed = 'move'
      tile.classList.add('dragging')
      void gus.invoke('drag:set', b.id, 'lib')
    })
    tile.addEventListener('dragend', () => { tile.classList.remove('dragging'); void gus.invoke('drag:set', null, 'lib') })
  }
  const text = node('span', { className: 'lib-text' }, node('span', { className: 'lib-name', textContent: e.name }))
  if (b.error) text.append(node('small', { className: 'bad', textContent: `Fehler: ${b.error}` }))
  else if (used) text.append(node('small', { className: 'lib-where', textContent: cat === 'looks' ? 'aktiv' : `${locked ? 'fest · ' : ''}${WHERE[b.slot] ?? 'oben'}` }))
  if (!b.builtin) text.append(node('small', { textContent: 'eigenes' }))
  tile.append(face(e), text)
  if (b.builtin) return tile
  const edit = node('button', { type: 'button', className: 'icon-btn lib-edit', title: 'Bearbeiten', ariaLabel: 'Bearbeiten' }, svg('i-code'))
  edit.addEventListener('click', () => void gus.invoke('block:open', b.id))
  return node('div', { className: 'lib-cell' }, tile, edit)
}

function render(): void {
  peek.hide()
  const list = $('block-list')
  const focusedId = list.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.id : undefined // keyboard users keep their place
  const q = $<HTMLInputElement>('block-q').value.trim().toLowerCase()
  $('lib-only').setAttribute('aria-pressed', String(onlyUsed))
  const nodes: HTMLElement[] = []
  for (const c of libraryOf(blocks)) {
    const all = c.groups.flatMap((g) => g.items)
    // a search also finds the category, the old full name and what the thing does, in either language
    const hit = (e: Entry): boolean => (!onlyUsed || isUsed(e)) && (!q || [e.name, e.b.name, e.b.description, c.name].some((s) => `${s} ${translateCurrent(s)}`.toLowerCase().includes(q)))
    const groups = c.groups.map((g) => ({ name: g.name, items: g.items.filter(hit) })).filter((g) => g.items.length)
    if (!groups.length) continue
    const head = node('header', { className: 'lib-cat' },
      node('h3', { textContent: c.name }), node('span', { textContent: c.rule }),
      node('span', { className: 'count', textContent: `${all.filter(isUsed).length} / ${all.length}` }))
    const section = node('section', {}, head, ...groups.flatMap((g) => [
      ...(g.name ? [node('h4', { className: 'grp', textContent: g.name })] : []),
      node('div', { className: 'lib-grid' }, ...g.items.map(make)),
    ]))
    section.dataset.cat = c.id
    nodes.push(section)
  }
  if (!nodes.length) nodes.push(node('p', { className: 'lib-empty', textContent: q ? 'Nichts gefunden.' : 'Noch nichts eingeschaltet.' }))
  list.replaceChildren(...nodes)
  $('lib-jump').querySelectorAll<HTMLButtonElement>('button').forEach((x) => { x.disabled = !list.querySelector(`section[data-cat="${x.dataset.v}"]`) })
  if (focusedId) list.querySelector<HTMLElement>(`.tile[data-id="${focusedId}"]`)?.focus()
}

$('lib-jump').append(...CATS.map((c) => {
  const b = node('button', { type: 'button', textContent: c.name })
  b.dataset.v = c.id
  b.addEventListener('click', () => $('block-list').querySelector(`section[data-cat="${c.id}"]`)?.scrollIntoView({ block: 'start' }))
  return b
}))
$('lib-only').addEventListener('click', () => { onlyUsed = !onlyUsed; render() })

function apply(c: ConfigState): void {
  setLanguage(c.config.appearance.language, root)
  root.dataset.theme = c.dark ? 'dark' : 'light'
  applyAccent(root, c.config.appearance.accent, c.dark)
  applyShape(root, c.config.appearance.tab_radius)
  root.toggleAttribute('data-fast', c.config.appearance.fast_mode)
  blocks = c.blocks
  render()
}
gus.on('config', apply)
void gus.invoke<ConfigState>('config:state').then(apply)

$('block-q').addEventListener('input', render)
$('block-add').addEventListener('click', async () => {
  const i = $<HTMLInputElement>('block-new')
  await gus.invoke('block:new', i.value)
  i.value = ''
  $('lib-new').hidePopover()
})
$('block-new').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('block-add').click() })
$('lib-close').addEventListener('click', () => void gus.invoke('lib:close'))
window.addEventListener('keydown', (e) => { // Escape closes what is on top first: the new-entry field, only then the library
  if (e.key === 'Escape' && !$('lib-new').matches(':popover-open') && !(document.activeElement instanceof HTMLInputElement)) void gus.invoke('lib:close')
})

// Things picked up in the shell can be dropped on this window to hide them.
const win = $('libwin')
gus.on('drag', (d: { id: string | null; src: 'ui' | 'lib' }) => { dragItem = d.src === 'ui' ? d.id : null; if (!dragItem) win.removeAttribute('data-over') })
win.addEventListener('dragover', (e) => { if (dragItem && !partById(dragItem)?.locked) { e.preventDefault(); win.dataset.over = '' } })
win.addEventListener('dragleave', (e) => { if (!win.contains(e.relatedTarget as Node | null)) win.removeAttribute('data-over') })
win.addEventListener('drop', (e) => {
  e.preventDefault()
  win.removeAttribute('data-over')
  if (dragItem && !partById(dragItem)?.locked) void gus.invoke('block:toggle', dragItem, false)
  dragItem = null
})
