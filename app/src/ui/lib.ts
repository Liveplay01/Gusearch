// Library window: every part and block, with icon, switch and drag handle. Runs in its own window; talks to main only through window.gus.
import { partById } from '../core/layout.ts'
import { applyAccent } from './accent.ts'
import type { BlockInfo, ConfigState } from '../shared/types.ts'

type Gus = { invoke: <T = unknown>(ch: string, ...a: unknown[]) => Promise<T>; on: (ch: string, cb: (p: never) => void) => () => void }
declare global { interface Window { gus: Gus } }
const gus = window.gus
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T
const root = document.documentElement

const TYPE_ICON: Record<string, string> = { link: 'go', command: 'cmd', search: 'search', text: 'info', style: 'brush', clock: 'clock', date: 'calendar', greeting: 'info', tabcount: 'tabs', blocked: 'lock' }
const iconFor = (b: BlockInfo): string => partById(b.id)?.icon ?? (b.icon || TYPE_ICON[b.type] || 'block')
const svg = (id: string) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'ico'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', `#${id}`); s.append(u); return s }

let blocks: BlockInfo[] = []
let dragItem: string | null = null // set by main when an item is picked up in the shell window: dropping it here hides it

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
  ico.append(svg(`i-${iconFor(b)}`))
  const lbl = Object.assign(document.createElement('div'), { className: 'lbl' })
  const sub = b.error ? `Fehler: ${b.error}` : `${b.description || b.label}${b.builtin ? '' : ' · eigener Baustein'}`
  const small = Object.assign(document.createElement('small'), { textContent: sub, title: sub })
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

function render(): void {
  const list = [...blocks].sort((a, b) => a.order - b.order)
  const rows = $('block-list')
  const focusedId = rows.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.id : undefined // keyboard users keep their place
  const q = $<HTMLInputElement>('block-q').value.trim().toLowerCase()
  const shown = list.filter((b) => !q || `${b.name} ${b.description} ${b.category}`.toLowerCase().includes(q))
  const own = list.filter((b) => b.type !== 'part')
  $('block-count').textContent = `${own.filter((b) => b.enabled).length} von ${own.length} Bausteinen aktiv`
  const cats = ['Oberfläche', 'Knöpfe', 'Verknüpfungen', 'Info', 'Stil', ...new Set(shown.map((b) => b.category))].filter((c, i, a) => a.indexOf(c) === i)
  rows.replaceChildren(...cats.flatMap((c) => {
    const inCat = shown.filter((b) => b.category === c).sort((a, b) => (c === 'Oberfläche' ? a.order - b.order : a.name.localeCompare(b.name, 'de')))
    return inCat.length ? [Object.assign(document.createElement('h4'), { className: 'grp', textContent: c }), ...inCat.map(make)] : []
  }), ...(shown.length ? [] : [Object.assign(document.createElement('p'), { className: 'lib-empty', textContent: 'Nichts gefunden.' })]))
  if (focusedId) rows.querySelector<HTMLElement>(`.switch[data-id="${focusedId}"]`)?.focus()
}

function apply(c: ConfigState): void {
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
