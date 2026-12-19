// The start page widgets. Personal data comes from main (widgets:data); tasks, countdown and the weather place stay in this window's storage.
import { daysUntil, monthGrid, parseTodos, weatherLabel, widgetKind, type Todo, type Weather, type WidgetData, type WidgetKind, type WidgetRow } from '../core/widgets.ts'
import type { BlockInfo } from '../shared/types.ts'
import { translateCurrent as t } from './i18n.ts'

type Gus = { invoke: <T = unknown>(ch: string, ...a: unknown[]) => Promise<T> }
type Card = { el: HTMLElement; title: HTMLElement; body: HTMLElement; kind: WidgetKind; seen: string }

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }
const icon = (id: string): SVGSVGElement => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'ico'); s.setAttribute('aria-hidden', 'true'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', `#i-${id}`); s.append(u); return s }
const empty = (text: string): HTMLElement => make('p', { className: 'w-empty', textContent: t(text) })
const iconButton = (id: string, label: string, run: () => void): HTMLButtonElement => { const b = make('button', { type: 'button', className: 'icon-btn sm', title: t(label), ariaLabel: t(label) }, icon(id)); b.addEventListener('click', run); return b }
const textButton = (label: string, run: () => void): HTMLButtonElement => { const b = make('button', { type: 'button', className: 'ghost', textContent: t(label) }); b.addEventListener('click', run); return b }
const read = (key: string): string | null => { try { return localStorage.getItem(key) } catch { return null } }
const write = (key: string, value: string): void => { try { localStorage.setItem(key, value) } catch { /* storage unavailable */ } }

// Sync carries these through main: localStorage stays the place the shell reads from.
const stored = (): string[] => { try { return Object.keys(localStorage).filter((k) => /^(widget|note):/.test(k)) } catch { return [] } }
let mirrorTimer: number | undefined
export function mirrorStore(gus: Gus): void {
  clearTimeout(mirrorTimer)
  mirrorTimer = window.setTimeout(() => void gus.invoke('widgets:store', Object.fromEntries(stored().map((k) => [k, read(k) ?? '']))), 800)
}
function takeStored(values: Record<string, string>): void {
  try { for (const k of stored()) if (!(k in values)) localStorage.removeItem(k) } catch { /* storage unavailable */ }
  for (const [k, v] of Object.entries(values)) write(k, v)
  for (const area of document.querySelectorAll<HTMLTextAreaElement>('textarea[data-store]')) if (area !== document.activeElement) area.value = values[area.dataset.store!] ?? ''
}
const locale = (): string => (document.documentElement.lang === 'en' ? 'en-GB' : 'de-DE')
const form = (submit: () => void, ...kids: Node[]): HTMLFormElement => { const f = make('form', { className: 'w-form' }, ...kids); f.addEventListener('submit', (e) => { e.preventDefault(); submit() }); return f }
const field = (type: string, label: string, value = ''): HTMLInputElement => make('input', { type, className: 'field', value, placeholder: t(label), ariaLabel: t(label), autocomplete: 'off', spellcheck: false, maxLength: 80, required: true })

export function mountWidgets(gus: Gus, start: HTMLElement): { element: (b: BlockInfo, editing: boolean) => HTMLElement | undefined; synced: (values: Record<string, string>) => void } {
  const cards = new Map<string, Card>()
  let data: WidgetData | null = null
  let language = ''
  let shown = false
  let beats = 0
  let today = new Date().toDateString()
  const month = { offset: 0, day: '' } // the calendar's paging and the opened day

  const list = (rows: WidgetRow[], none: string, open: (r: WidgetRow) => void, extra?: (r: WidgetRow) => HTMLElement): HTMLElement => {
    if (!rows.length) return empty(none)
    return make('ul', { className: 'w-list' }, ...rows.map((r) => {
      const b = make('button', { type: 'button', className: 'w-row', title: r.title }, make('span', { textContent: r.title }), make('small', { textContent: t(r.note) }))
      b.addEventListener('click', () => open(r))
      return make('li', {}, b, ...(extra ? [extra(r)] : []))
    }))
  }
  const go = (r: WidgetRow): void => void gus.invoke('nav:go', r.url, false)

  // Widgets fed by main: redrawn only when their slice changed, so focus stays where it is.
  const FED: Partial<Record<WidgetKind, (d: WidgetData) => { key: unknown; draw: () => Node }>> = {
    readlater: (d) => ({ key: d.readlater, draw: () => list(d.readlater, 'Noch nichts gemerkt. Rechtsklick auf einen Link, dann „Link zur Leseliste“.', go, (r) => iconButton('check', 'Erledigt', () => void gus.invoke('widgets:read-done', r.url).then(refresh))) }),
    snoozed: (d) => ({ key: d.snoozed, draw: () => list(d.snoozed, 'Nichts zurückgestellt. Tabs stellst du über die Befehlsleiste zurück.', go) }),
    downloads: (d) => ({ key: d.downloads, draw: () => list(d.downloads, 'Noch keine Downloads.', (r) => void gus.invoke('download:reveal', r.path)) }),
    marks: (d) => ({ key: d.marks, draw: () => list(d.marks, 'Noch nichts markiert. Markiere Text auf einer Seite über das Rechtsklick-Menü.', (r) => void gus.invoke('notes:scroll', r.noteId)) }),
    screentime: (d) => ({ key: d.screentime, draw: () => !d.screentime.on ? empty('Bildschirmzeit ist ausgeschaltet (privacy.screen_time).')
      : !d.screentime.total ? empty('Heute noch nichts gezählt.')
        : make('div', {}, make('p', { className: 'w-big', textContent: d.screentime.total }), make('ul', { className: 'w-list' }, ...d.screentime.top.map((r) => make('li', { className: 'w-stat' }, make('span', { textContent: r.title }), make('small', { textContent: r.note }))))) }),
    focus: (d) => {
      const left = Math.max(0, Math.ceil((d.focus.until - Date.now()) / 1000))
      return { key: [left, d.focus.minutes], draw: () => {
        const clock = left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `${d.focus.minutes}:00`
        const toggle = textButton(left ? 'Stopp' : 'Fokus starten', () => void gus.invoke('cmd:run', 'focus_timer').then(() => setTimeout(refresh, 200)))
        toggle.classList.add('solid')
        return make('div', { className: 'w-focus' }, make('p', { className: 'w-big', textContent: clock }), toggle)
      } }
    },
  }

  function drawTodo(body: HTMLElement): void {
    const todos = parseTodos(read('widget:todo'))
    const save = (next: Todo[]): void => { write('widget:todo', JSON.stringify(next)); mirrorStore(gus); drawTodo(body) }
    const input = field('text', 'Neue Aufgabe')
    const tasks = data?.tasks ?? [] // open boxes of the notes: ticked here or there, one and the same
    const fromNotes = tasks.map((task) => {
      const box = make('input', { type: 'checkbox', ariaLabel: task.text })
      box.addEventListener('change', () => void gus.invoke('widgets:task-done', task.noteId, task.line, task.text).then(refresh))
      const open = make('button', { type: 'button', className: 'w-row', title: t('Notiz öffnen') }, make('span', { textContent: task.text }), make('small', { textContent: t('Notiz') }))
      open.addEventListener('click', () => void gus.invoke('notes:open', task.noteId))
      return make('li', { className: 'w-todo w-task' }, box, open)
    })
    body.replaceChildren(
      todos.length || fromNotes.length ? make('ul', { className: 'w-list' }, ...todos.map((todo, i) => {
        const box = make('input', { type: 'checkbox', checked: todo.done })
        box.addEventListener('change', () => save(todos.map((x, j) => (j === i ? { ...x, done: box.checked } : x))))
        return make('li', { className: 'w-todo' }, make('label', {}, box, make('span', { textContent: todo.t })), iconButton('x', 'Löschen', () => save(todos.filter((_, j) => j !== i))))
      }), ...fromNotes) : empty('Noch keine Aufgabe.'),
      form(() => { if (input.value.trim()) { save([...todos, { t: input.value.trim(), done: false }]); body.querySelector<HTMLInputElement>('.field')?.focus() } }, input))
  }

  function drawCalendar(body: HTMLElement): void {
    const now = new Date()
    const at = new Date(now.getFullYear(), now.getMonth() + month.offset, 1)
    const step = (by: number): void => { month.offset += by; drawCalendar(body); body.querySelectorAll<HTMLButtonElement>('.w-cal-head button')[by < 0 ? 0 : 1]?.focus() }
    const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'short' }).slice(0, 2)) // 1 January 2024 was a Monday
    body.replaceChildren(
      make('div', { className: 'w-cal-head' }, iconButton('back', 'Voriger Monat', () => step(-1)), make('strong', { textContent: at.toLocaleDateString(locale(), { month: 'long', year: 'numeric' }) }), iconButton('fwd', 'Nächster Monat', () => step(1))),
      make('div', { className: 'w-cal' },
        ...weekdays.map((d) => make('small', { textContent: d })),
        ...monthGrid(at.getFullYear(), at.getMonth()).map((d) => {
          const date = d ? `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}` : ''
          const on = date ? entries().filter((e) => e.date === date) : []
          const cell = on.length
            ? make('button', { type: 'button', textContent: String(d), title: on.map((e) => e.title).join(', ') })
            : make('span', { textContent: d ? String(d) : '' })
          if (on.length) {
            cell.dataset.has = ''
            cell.setAttribute('aria-expanded', String(month.day === date))
            cell.addEventListener('click', () => { month.day = month.day === date ? '' : date; drawCalendar(body); body.querySelector<HTMLElement>('.w-cal [aria-expanded="true"]')?.focus() })
          }
          if (d === now.getDate() && !month.offset) cell.dataset.today = ''
          return cell
        })),
      ...entries().filter((e) => e.date === month.day && month.day.startsWith(`${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}`)).map((e) => {
        const row = make('button', { type: 'button', className: 'w-row', title: e.title }, make('span', { textContent: e.title }))
        if (e.url) row.addEventListener('click', () => void gus.invoke('nav:go', e.url, false))
        return row
      }))
  }

  // What the calendar marks: snoozed tabs (from main) and the countdown's day.
  function entries(): { date: string; title: string; url?: string }[] {
    let saved: { title?: unknown; date?: unknown } = {}
    try { saved = JSON.parse(read('widget:countdown') ?? '{}') ?? {} } catch { /* damaged: nothing to mark */ }
    return [...(data?.days ?? []), ...(typeof saved.date === 'string' ? [{ date: saved.date, title: String(saved.title ?? '') }] : [])]
  }

  function drawCountdown(body: HTMLElement, editing = false): void {
    let saved: { title?: unknown; date?: unknown } = {}
    try { saved = JSON.parse(read('widget:countdown') ?? '{}') ?? {} } catch { /* damaged: start over */ }
    const title = typeof saved.title === 'string' ? saved.title : ''
    const date = typeof saved.date === 'string' ? saved.date : ''
    const days = daysUntil(date, new Date())
    if (editing || days === null) {
      const name = field('text', 'Worauf wartest du?', title), when = field('date', 'Datum', date)
      body.replaceChildren(form(() => { write('widget:countdown', JSON.stringify({ title: name.value.trim(), date: when.value })); mirrorStore(gus); drawCountdown(body); for (const c of cards.values()) if (c.kind === 'calendar') drawCalendar(c.body) }, name, when, make('button', { className: 'ghost solid', textContent: t('Speichern') })))
      return
    }
    const line = days === 0 ? t('Heute') : days > 0 ? `${t(days === 1 ? 'Tag bis' : 'Tage bis')} ${title}` : `${t(days === -1 ? 'Tag seit' : 'Tage seit')} ${title}`
    body.replaceChildren(make('p', { className: 'w-big', textContent: days === 0 ? title : String(Math.abs(days)) }), make('p', { className: 'w-note', textContent: line }), textButton('Ändern', () => drawCountdown(body, true)))
  }

  async function drawWeather(body: HTMLElement, editing = false): Promise<void> {
    const place = read('widget:weather') ?? ''
    if (editing || !place) {
      const input = field('text', 'Ort', place)
      body.replaceChildren(form(() => { write('widget:weather', input.value.trim()); mirrorStore(gus); void drawWeather(body) }, input, make('button', { className: 'ghost solid', textContent: t('Anzeigen') })),
        empty('Open-Meteo erfährt den Ort und deine IP-Adresse.'))
      return
    }
    if (document.body.hasAttribute('data-priv')) return
    if (!body.childElementCount) body.replaceChildren(empty('Lädt …'))
    const w = await gus.invoke<Weather | { error: string } | null>('weather:get', place)
    if (!w || read('widget:weather') !== place) return
    const change = textButton('Ort ändern', () => void drawWeather(body, true))
    if ('error' in w) return body.replaceChildren(empty(w.error), change)
    const old = Date.now() - w.at > 31 * 60_000
    body.replaceChildren(
      make('p', { className: 'w-big', textContent: `${w.temp}°` }),
      make('p', { className: 'w-note', textContent: `${t(weatherLabel(w.code))} · ${w.place}${old ? ` · ${t('Stand')} ${new Date(w.at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}` : ''}` }),
      make('ul', { className: 'w-days' }, ...w.days.map((d) => make('li', {}, make('small', { textContent: new Date(`${d.date}T12:00`).toLocaleDateString(locale(), { weekday: 'short' }) }), make('span', { textContent: `${d.max}° ${d.min}°`, title: t(weatherLabel(d.code)) })))),
      make('div', { className: 'w-foot' }, change, make('small', { textContent: t('Wetterdaten: Open-Meteo') })))
  }

  function draw(card: Card): void {
    if (card.kind === 'todo') drawTodo(card.body)
    else if (card.kind === 'calendar') drawCalendar(card.body)
    else if (card.kind === 'countdown') drawCountdown(card.body)
    else if (card.kind === 'weather') void drawWeather(card.body)
    else feed(card)
  }
  function feed(card: Card): void {
    const slice = data && FED[card.kind]?.(data)
    if (!slice) return
    const key = JSON.stringify(slice.key)
    if (key === card.seen) return
    card.seen = key
    card.body.replaceChildren(slice.draw())
  }
  async function refresh(): Promise<void> {
    data = await gus.invoke<WidgetData>('widgets:data')
    for (const c of cards.values()) {
      // tasks and calendar draw themselves, and again only when their part of the data changed
      const own = c.kind === 'todo' ? data.tasks : c.kind === 'calendar' ? entries() : null
      if (!own) { feed(c); continue }
      const key = JSON.stringify(own)
      if (key !== c.seen) { c.seen = key; draw(c) }
    }
  }

  // One slow heartbeat for all of them, and only while the start page is on screen.
  setInterval(() => {
    const visible = !document.hidden && cards.size > 0 && start.getClientRects().length > 0
    if (!visible) { shown = false; return }
    beats++
    if (!shown || beats % 15 === 0) void refresh()
    else for (const c of cards.values()) if (c.kind === 'focus') feed(c)
    const day = new Date().toDateString()
    if (day !== today) { today = day; for (const c of cards.values()) if (c.kind === 'calendar' || c.kind === 'countdown') draw(c) }
    if (!shown || beats % 1800 === 0) for (const c of cards.values()) if (c.kind === 'weather' && !c.body.querySelector('form')) void drawWeather(c.body)
    shown = true
  }, 1000)

  function element(b: BlockInfo, editing: boolean): HTMLElement | undefined {
    const kind = widgetKind(b.id)
    if (!kind) return undefined
    if (language !== document.documentElement.lang) { language = document.documentElement.lang; cards.clear() }
    let card = cards.get(b.id)
    if (!card) {
      const title = make('h3', { id: `h-${b.id}` })
      const body = make('div', { className: 'w-body' })
      const el = make('section', { className: 'widget' }, title, body)
      el.setAttribute('aria-labelledby', title.id)
      el.dataset.w = kind
      card = { el, title, body, kind, seen: '' }
      cards.set(b.id, card)
      draw(card)
      shown = false // fetch with the next beat
      if (FED[kind]) void refresh()
    }
    card.title.textContent = t(b.name)
    card.el.dataset.block = card.el.dataset.item = b.id
    card.body.inert = editing // in layout mode the whole card is something to drag
    return card.el
  }

  const synced = (values: Record<string, string>): void => {
    takeStored(values)
    for (const c of cards.values()) if (!c.body.contains(document.activeElement)) draw(c)
  }
  // At the start: what sync brought while the window was closed, or the first copy of what is already here.
  void gus.invoke<Record<string, string> | null>('widgets:stored').then((v) => { if (v) synced(v); else mirrorStore(gus) })

  return { element, synced }
}
