// Library window: every part and block, with icon, switch and drag handle. Runs in its own window; talks to main only through window.gus.
import { ZONES, ZONE_LABELS, partById } from '../core/layout.ts'
import { applyAccent } from './accent.ts'
import { setLanguage } from './i18n.ts'
import { mountPreview } from './preview.ts'
import type { BlockInfo, ConfigState } from '../shared/types.ts'

type Gus = { invoke: <T = unknown>(ch: string, ...a: unknown[]) => Promise<T>; on: (ch: string, cb: (p: never) => void) => () => void }
declare global { interface Window { gus: Gus } }
const gus = window.gus
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T
const root = document.documentElement

const TYPE_ICON: Record<string, string> = { extension: 'block', link: 'globe', command: 'cmd', search: 'search', text: 'info', style: 'brush', clock: 'clock', date: 'calendar', greeting: 'sun', tabcount: 'tabs', blocked: 'shield', note: 'note' }
const iconFor = (b: BlockInfo): string => partById(b.id)?.icon ?? (b.icon || TYPE_ICON[b.type] || 'block')
const svg = (id: string) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'ico'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', `#${id}`); s.append(u); return s }

let blocks: BlockInfo[] = []
let dragItem: string | null = null // set by main when an item is picked up in the shell window: dropping it here hides it
const peek = mountPreview($('block-list'), (id) => blocks.find((b) => b.id === id))

function make(b: BlockInfo): HTMLElement {
  const row = document.createElement('div')
  row.className = 'row'
  row.dataset.chip = b.id
  row.dataset.on = String(b.enabled)
  if (b.type !== 'style' && !b.error) { // everything with a place can be dragged out of here into a bar of the shell
    row.draggable = true
    row.addEventListener('dragstart', (e) => {
      if (e.target !== row) return
      e.dataTransfer!.setData('text/plain', b.id)
      e.dataTransfer!.effectAllowed = 'move'
      row.classList.add('dragging')
      void gus.invoke('drag:set', b.id, 'lib')
    })
    row.addEventListener('dragend', () => { row.classList.remove('dragging'); void gus.invoke('drag:set', null, 'lib') })
  }
  const ico = Object.assign(document.createElement('span'), { className: 'lib-ico' })
  ico.setAttribute('aria-hidden', 'true')
  ico.append(b.type === 'extension' ? Object.assign(new Image(18, 18), { src: `crx://extension-icon/${b.id.slice(4)}/32/2`, alt: '' }) : svg(`i-${iconFor(b)}`))
  const lbl = Object.assign(document.createElement('div'), { className: 'lbl' })
  const sub = b.error ? `Fehler: ${b.error}` : `${b.description || b.label}${b.builtin ? '' : ' · eigener Baustein'}`
  const small = Object.assign(document.createElement('small'), { textContent: sub, title: b.error ? sub : '' })
  small.classList.toggle('bad', !!b.error)
  lbl.append(Object.assign(document.createElement('b'), { textContent: b.name }), small)
  const right = Object.assign(document.createElement('div'), { className: 'inline' })
  if (!b.builtin) {
    const edit = Object.assign(document.createElement('button'), { className: 'ghost', textContent: 'Bearbeiten' })
    edit.addEventListener('click', () => void gus.invoke('block:open', b.id))
    right.append(edit)
  }
  const sw = document.createElement('button')
  sw.className = 'switch'
  sw.setAttribute('role', 'switch')
  sw.setAttribute('aria-checked', String(b.enabled))
  sw.setAttribute('aria-label', b.name)
  sw.dataset.id = b.id
  sw.disabled = !!b.error || !!partById(b.id)?.locked
  sw.addEventListener('click', () => void gus.invoke('block:toggle', b.id, !b.enabled))
  right.append(sw)
  row.append(ico, lbl, right)
  return row
}

// Four calm views instead of one long list: the shell's own elements, small blocks (groups folded), extensions, and what is on right now.
type View = 'parts' | 'blocks' | 'ext' | 'active'
let view: View = 'parts'
const open = new Set<string>(['Widgets']) // folded groups the user opened in the block view

function render(): void {
  peek.hide()
  const list = [...blocks].sort((a, b) => a.order - b.order)
  const rows = $('block-list')
  const focusedId = rows.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.id : undefined // keyboard users keep their place
  const q = $<HTMLInputElement>('block-q').value.trim().toLowerCase()
  const own = list.filter((b) => b.type !== 'part' && b.type !== 'extension')
  $('block-count').textContent = `${list.filter((b) => b.enabled).length} aktiv`
  document.querySelectorAll<HTMLElement>('#lib-view button').forEach((x) => x.setAttribute('aria-pressed', String(!q && x.dataset.v === view)))
  const inView = (b: BlockInfo): boolean => view === 'parts' ? b.type === 'part' : view === 'ext' ? b.type === 'extension' : view === 'active' ? b.enabled : b.type !== 'part' && b.type !== 'extension'
  const shown = q ? list.filter((b) => `${b.name} ${b.description} ${b.category}`.toLowerCase().includes(q)) : list.filter(inView) // a search looks everywhere
  const nodes: HTMLElement[] = []
  const grouped = q || view === 'blocks' || view === 'active'
  if (view === 'parts' && !q) { // the elements by the place they sit at, in the order they appear there
    for (const zone of ZONES) {
      const here = shown.filter((b) => b.slot === zone)
      if (here.length) nodes.push(Object.assign(document.createElement('h3'), { className: 'grp', textContent: ZONE_LABELS[zone] }), ...here.map(make))
    }
  } else if (!grouped) nodes.push(...shown.map(make))
  else {
    const cats = ['Oberfläche', 'Widgets', 'Knöpfe', 'Verknüpfungen', 'Info', 'Stil', 'Erweiterungen', ...new Set(shown.map((b) => b.category))].filter((c, i, a) => a.indexOf(c) === i)
    for (const c of cats) {
      const inCat = shown.filter((b) => b.category === c).sort((a, b) => (c === 'Oberfläche' ? a.order - b.order : a.name.localeCompare(b.name, 'de')))
      if (!inCat.length) continue
      const fold = !q && view === 'blocks' // only the block view folds; a search or "Aktiv" shows everything
      const isOpen = !fold || open.has(c)
      const on = inCat.filter((b) => b.enabled).length
      const head = Object.assign(document.createElement('button'), { className: 'grp grp-toggle', type: 'button' })
      head.append(Object.assign(document.createElement('span'), { textContent: c }), Object.assign(document.createElement('span'), { className: 'count', textContent: fold ? `${on ? `${on} an · ` : ''}${inCat.length}` : String(inCat.length) }))
      head.setAttribute('aria-expanded', String(isOpen))
      head.disabled = !fold
      head.addEventListener('click', () => { if (open.has(c)) open.delete(c); else open.add(c); render() })
      nodes.push(head)
      if (isOpen) nodes.push(...inCat.map(make))
    }
  }
  if (!nodes.length) {
    const hint = q ? 'Nichts gefunden.' : view === 'ext' ? 'Keine Erweiterung installiert. Installieren geht in den Einstellungen unter „Erweiterungen“.' : view === 'active' ? 'Noch nichts eingeschaltet.' : own.length ? 'Nichts hier.' : 'Noch keine Bausteine.'
    nodes.push(Object.assign(document.createElement('p'), { className: 'lib-empty', textContent: hint }))
  }
  rows.replaceChildren(...nodes)
  if (focusedId) rows.querySelector<HTMLElement>(`.switch[data-id="${focusedId}"]`)?.focus()
}
$('lib-view').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-v]')
  if (!b) return
  view = b.dataset.v as View
  $<HTMLInputElement>('block-q').value = ''
  render()
})

function apply(c: ConfigState): void {
  setLanguage(c.config.appearance.language, root)
  root.dataset.theme = c.dark ? 'dark' : 'light'
  applyAccent(root, c.config.appearance.accent, c.dark)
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
})
$('block-new').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('block-add').click() })
$('lib-close').addEventListener('click', () => void gus.invoke('lib:close'))
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !(document.activeElement instanceof HTMLInputElement)) void gus.invoke('lib:close') })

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
