// The download button: absent until something is downloaded, then a ring around the arrow shows the progress. Its card lists
// the downloads of this run. Fed by the same messages as the toast.
import type { Toast } from '../shared/types.ts'
import { canOpen, formatSpeed } from '../core/openable.ts'
import { translateCurrent } from './i18n.ts'

type Deps = {
  invoke: (channel: string, ...args: unknown[]) => Promise<unknown>
  setShown: (el: HTMLElement, shown: boolean) => void
  bump: (el: Element, peak: number) => void
  svg: (icon: string) => SVGElement
  opened: () => void // the list takes the place of the toast
}
export const isDownload = (id: string): boolean => /^dl\d+$/.test(id)
const ROWS = 4

export function mountDownloads(d: Deps): { track: (t: Toast) => void; isOpen: () => boolean; close: () => void; panel: HTMLElement; button: HTMLElement; leave: () => void; enter: () => void } {
  const button = document.getElementById('btn-downloads')!
  const level = document.getElementById('dl-level') as unknown as SVGElement
  const count = document.getElementById('dl-count')!
  const panel = document.getElementById('dl-panel')!
  const list = document.getElementById('dl-list')!
  const all = new Map<string, Toast>() // in the order they began
  let unseen: 'done' | 'failed' | '' = ''
  let shape = '' // what the list shows, without the progress: a tick must not rebuild the button under the pointer
  let leaveTimer: number | undefined

  const isOpen = (): boolean => !panel.hidden && !panel.hasAttribute('data-leaving')

  function renderButton(): void {
    const active = [...all.values()].filter((t) => !t.done)
    const state = active.some((t) => !t.paused) ? 'loading' : active.length ? 'paused' : unseen || 'idle'
    const p = active.length ? active.reduce((sum, t) => sum + (t.progress ?? 0), 0) / active.length : 0
    button.hidden = all.size === 0
    button.dataset.state = state
    button.toggleAttribute('data-unknown', p === 0)
    level.style.setProperty('--p', String(p)) // CSSOM, allowed under the CSP
    count.textContent = active.length > 1 ? String(active.length) : ''
    const label = state === 'loading' ? 'Downloads: lädt' : state === 'paused' ? 'Downloads: pausiert' : state === 'done' ? 'Downloads: fertig' : state === 'failed' ? 'Downloads: fehlgeschlagen' : 'Downloads'
    if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label)
  }

  function act(label: string, id: string, run: () => void, icon?: string): HTMLButtonElement {
    const b = Object.assign(document.createElement('button'), { type: 'button', id, className: 'ghost' })
    if (icon) { b.append(d.svg(icon)); b.setAttribute('aria-label', label) } else b.textContent = label
    b.addEventListener('click', run)
    return b
  }

  // the second line of a running download: what it does, and how fast
  const state = (t: Toast): string => t.paused ? translateCurrent('Pausiert') : [translateCurrent('Lädt'), formatSpeed(t.speed)].filter(Boolean).join(' · ')

  function row(t: Toast): HTMLLIElement {
    const li = document.createElement('li')
    li.className = 'dl-row'
    const openable = !!t.done && !!t.ok && canOpen(t.text)
    const name = Object.assign(document.createElement(openable ? 'button' : 'span'), { className: 'dl-name', textContent: t.paused ? t.text.replace(/ \(pausiert\)$/, '') : t.text })
    if (openable) {
      Object.assign(name, { type: 'button', id: `dln-${t.id}`, title: 'Datei öffnen' })
      name.addEventListener('click', () => void d.invoke('toast:open-file', t.id))
    }
    const sub = Object.assign(document.createElement('span'), { className: 'dl-sub', id: `dls-${t.id}`, textContent: !t.done ? state(t) : t.ok ? 'Geladen' : '' })
    const actions = document.createElement('span')
    actions.className = 'msg-actions'
    if (!t.done) actions.append(act(t.paused ? 'Fortsetzen' : 'Pausieren', `dlp-${t.id}`, () => void d.invoke('toast:pause', t.id)), act('Abbrechen', `dlc-${t.id}`, () => void d.invoke('toast:cancel', t.id), 'i-x'))
    else if (t.ok) actions.append(act('Im Ordner zeigen', `dlo-${t.id}`, () => void d.invoke('toast:reveal', t.id), 'i-folder'))
    else if (t.open) actions.append(act(t.open, `dlr-${t.id}`, () => { all.delete(t.id); void d.invoke('toast:open', t.id); renderList(); renderButton() }))
    li.append(name, sub, actions)
    if (!t.done) {
      const bar = Object.assign(document.createElement('span'), { className: 'toast-bar' })
      const fill = Object.assign(document.createElement('span'), { id: `dlf-${t.id}` })
      fill.dataset.fill = ''
      bar.append(fill)
      li.append(bar)
    }
    return li
  }

  function renderList(): void {
    const rows = [...all.values()].slice(-ROWS).reverse()
    const next = JSON.stringify(rows.map((t) => [t.id, t.text, !!t.done, !!t.ok, !!t.paused, t.open]))
    if (next !== shape) { shape = next; list.replaceChildren(...rows.map(row)) }
    for (const t of rows) if (!t.done) {
      document.getElementById(`dlf-${t.id}`)!.style.setProperty('--p', String(t.progress ?? 0))
      const sub = document.getElementById(`dls-${t.id}`)!
      if (sub.textContent !== state(t)) sub.textContent = state(t)
    }
  }

  function close(): void {
    clearTimeout(leaveTimer)
    if (!isOpen()) return
    const focused = panel.contains(document.activeElement)
    d.setShown(panel, false)
    button.setAttribute('aria-expanded', 'false')
    if (focused) button.focus()
  }

  function open(byKeyboard: boolean): void {
    d.opened()
    unseen = ''
    renderButton()
    shape = ''
    d.setShown(panel, true)
    renderList()
    button.setAttribute('aria-expanded', 'true')
    if (byKeyboard) panel.querySelector<HTMLElement>('button')?.focus()
  }

  button.addEventListener('click', (e) => { if (isOpen()) close(); else open(e.detail === 0) })
  document.getElementById('dl-all')!.addEventListener('click', () => { close(); void d.invoke('cmd:run', 'downloads') })
  for (const el of [button, panel]) el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) { e.stopPropagation(); close() } })
  document.addEventListener('mousedown', (e) => { if (isOpen() && !button.contains(e.target as Node) && !panel.contains(e.target as Node)) close() })
  // A click into the page takes the focus from the shell; a click into the card does too, but the pointer is on the card then.
  window.addEventListener('blur', () => { window.setTimeout(() => { if (!('held' in panel.dataset) && !document.hasFocus()) close() }, 120) })

  return {
    button, panel, isOpen, close,
    enter: () => clearTimeout(leaveTimer),
    leave: () => { clearTimeout(leaveTimer); leaveTimer = window.setTimeout(close, 4000) },
    track(t) {
      if (!isDownload(t.id)) return
      const before = all.get(t.id)
      all.set(t.id, t)
      if (t.done && !before?.done && !isOpen()) unseen = t.ok ? 'done' : 'failed'
      renderButton()
      if (!before || (t.done && !before.done)) d.bump(button, 1.3)
      if (isOpen()) renderList()
    },
  }
}
