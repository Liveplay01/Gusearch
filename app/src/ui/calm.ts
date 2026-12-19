// The shell's side of "weniger, aber besser": the pause screen, counting button clicks, the performance page,
// the facts in Website-Info and the "Heute" list. Nothing here runs a timer unless its view is on screen.
import { formatBytes } from '../core/calm.ts'
import { formatSpan } from '../core/usage.ts'
import { displayUrl } from '../core/address.ts'
import type { PerfAdvice, PerfRow, PerfSnapshot } from '../core/perf.ts'

type Gus = { invoke: <T = unknown>(channel: string, ...args: unknown[]) => Promise<T> }
export type Today = { total: number; time: { host: string; seconds: number }[]; kept: Link[]; gone: Link[]; held: Link[] }
type Link = { url: string; title: string }

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', textContent = ''): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), { className, textContent })
const mb = (n: number): string => (n >= 1024 ? `${(n / 1024).toFixed(1).replace('.', ',')} GB` : `${n} MB`)
const pct = (n: number): string => `${String(n).replace('.', ',')} %`
const REFRESH_MS = 2000

export function mountCalm(gus: Gus) {
  // ───── which buttons are ever clicked (kept on this computer, for "Ausblenden?") ─────
  document.addEventListener('click', (e) => {
    const hit = (e.target as Element).closest?.<HTMLElement>('[data-item], #btn-star')
    if (hit) void gus.invoke('ui:used', hit.dataset.item ?? 'ui-bookmark')
  }, true)

  // ───── Atemzug ─────
  let breathKey = ''
  let breathTimer: number | undefined
  $('breathe-no').addEventListener('click', () => void gus.invoke('breathe:no'))
  $('breathe-go').addEventListener('click', () => void gus.invoke('breathe:go'))
  /** Shows the two answers under a paused page; "Weiter" opens up after the breath. `key` restarts the count. */
  function breathe(key: string, wait: number): void {
    $('fail').toggleAttribute('data-breathe', !!key)
    $('breathe').hidden = !key
    // The other buttons disappear here; a keyboard user standing on one must not fall to the page.
    if (key && document.activeElement?.closest('.fail-actions:not(#breathe)')) $('breathe-no').focus()
    if (key === breathKey) return
    breathKey = key
    clearInterval(breathTimer)
    if (!key) return
    const go = $<HTMLButtonElement>('breathe-go')
    let left = wait
    const paint = (): void => { go.disabled = left > 0; go.textContent = left > 0 ? `Weiter (${left})` : 'Weiter' }
    paint()
    breathTimer = window.setInterval(() => { left--; paint(); if (left <= 0) clearInterval(breathTimer) }, 1000)
  }

  // ───── Settings > Performance ─────
  let perfTimer: number | undefined
  const rows = new Map<string, HTMLElement>()
  const perfShown = (): boolean => !document.hidden && !$('settings').hidden && $('settings').dataset.at === 'performance'

  const act = async (a: PerfAdvice): Promise<void> => {
    if (a.set) await gus.invoke('config:set', ...a.set)
    else if (a.command?.startsWith('perf_sleep:')) await gus.invoke('perf:sleep', Number(a.command.slice(11)))
    else if (a.command) await gus.invoke('cmd:run', a.command)
    await refresh()
  }

  function paintRow(row: HTMLElement, r: PerfRow, max: number): void {
    const [name, meter, numbers, buttons] = row.children as unknown as HTMLElement[]
    name!.children[0]!.textContent = r.label
    name!.children[1]!.textContent = [r.detail, r.active ? 'gerade offen' : ''].filter(Boolean).join(' · ')
    meter!.style.setProperty('--share', String(max ? r.mb / max : 0))
    numbers!.children[0]!.textContent = mb(r.mb)
    numbers!.children[1]!.textContent = pct(r.cpu)
    // Tabs sharing a process go to sleep together (the one in front stays); closing is offered for a single tab only.
    const want = r.kind === 'tab' && !(r.active && r.tabs.length === 1) ? 'tab' : r.kind === 'extension' ? 'ext' : ''
    const key = `${want}:${r.tabs}`
    if (buttons!.dataset.for === key) return
    buttons!.dataset.for = key
    const sleepAll = async (): Promise<void> => { for (const id of r.tabs) await gus.invoke('perf:sleep', id); await refresh() }
    const button = (label: string, run: () => void): HTMLButtonElement => { const b = el('button', 'ghost', label); b.type = 'button'; b.addEventListener('click', run); return b }
    buttons!.replaceChildren(...(want === 'tab'
      ? [button('Schlafen', () => void sleepAll()), ...(r.tabs.length === 1 ? [button('Schließen', () => void gus.invoke('tab:close', r.tabs[0]).then(refresh))] : [])]
      : want === 'ext' ? [button('Verwalten', () => document.querySelector<HTMLElement>('[data-page-go="erweiterungen"]')?.click())] : []))
  }

  function paintPerf(s: PerfSnapshot): void {
    $('perf-mb').textContent = mb(s.mb)
    $('perf-cpu').textContent = pct(s.cpu)
    $('perf-tabs').textContent = `${s.awake} wach · ${s.sleeping} schlafen`
    $('perf-free').textContent = `${mb(s.freeMb)} von ${mb(s.totalMb)} frei`

    const advice = $('perf-advice')
    const key = s.advice.map((a) => `${a.id}${a.text.replace(/[\d,]+ %/, '')}`).join('|')
    if (advice.dataset.key !== key) { // only when the advice itself changes: a button must not vanish under the pointer
      advice.dataset.key = key
      advice.replaceChildren(...(s.advice.length ? s.advice.map((a) => {
        const row = el('div', 'row')
        const lbl = el('div', 'lbl')
        lbl.append(el('b', '', a.text))
        const b = el('button', 'ghost solid', a.button)
        b.type = 'button'
        b.addEventListener('click', () => void act(a))
        row.append(lbl, b)
        return row
      }) : [el('p', 'lede', 'Alles ruhig. Gerade gibt es nichts zu verbessern.')]))
    }

    const list = $('perf-list')
    const max = s.rows[0]?.mb ?? 0
    const seen = new Set<string>()
    const nodes = s.rows.map((r) => {
      const id = `${r.kind}:${r.tabs.join(',') || r.label}`
      seen.add(id)
      let row = rows.get(id)
      if (!row) {
        row = el('div', 'perf-row')
        const name = el('div', 'perf-name')
        name.append(el('b'), el('small'))
        const numbers = el('div', 'perf-num')
        numbers.append(el('span'), el('small'))
        row.append(name, el('div', 'perf-meter'), numbers, el('div', 'perf-act'))
        rows.set(id, row)
      }
      paintRow(row, r, max)
      return row
    })
    for (const [id, row] of rows) if (!seen.has(id)) { row.remove(); rows.delete(id) }
    // Reordering while someone aims at a button moves the target: then only the numbers change.
    if (list.matches(':hover, :focus-within')) { for (const n of nodes) if (!n.isConnected) list.append(n) }
    else if (nodes.some((n, i) => list.children[i] !== n)) list.replaceChildren(...nodes)
  }

  async function refresh(): Promise<void> {
    if (perfShown()) paintPerf(await gus.invoke<PerfSnapshot>('perf:snapshot'))
  }
  function watch(): void {
    if (!perfShown()) { clearInterval(perfTimer); perfTimer = undefined; return }
    if (perfTimer !== undefined) return
    void refresh()
    perfTimer = window.setInterval(() => { if (perfShown()) void refresh(); else watch() }, REFRESH_MS)
  }
  new MutationObserver(watch).observe($('settings'), { attributes: true, attributeFilter: ['data-at', 'hidden'] })
  document.addEventListener('visibilitychange', watch)

  // ───── Website-Info: what this page costs ─────
  async function siteFacts(): Promise<void> {
    const box = $('si-facts')
    box.hidden = true
    const f = await gus.invoke<{ bytes: number; seconds: number } | null>('site:facts')
    if (!f) return
    box.textContent = [f.bytes ? `Mindestens ${formatBytes(f.bytes)} geladen` : '', f.seconds >= 60 ? `heute ${formatSpan(f.seconds)} hier` : ''].filter(Boolean).join(' · ')
    box.hidden = !box.textContent
  }

  // ───── Ablage > Heute ─────
  function today(t: Today, linkTo: (button: HTMLElement, url: string) => void): HTMLElement[] {
    const line = (title: string, sub: string, url: string): HTMLElement => {
      const row = el('div', 'lib-row')
      const open = el('button', 'lib-open')
      open.append(el('b', '', title), el('small', '', sub))
      linkTo(open, url)
      row.append(open)
      return row
    }
    const part = (head: string, list: HTMLElement[]): HTMLElement[] => (list.length ? [el('h4', 'lib-day', head), ...list] : [])
    const out = [
      ...part(t.total >= 60 ? `Wo du warst · ${formatSpan(t.total)}` : 'Wo du warst', t.time.filter((x) => x.seconds >= 60).map((x) => line(x.host, formatSpan(x.seconds), `https://${x.host}/`))),
      ...part('Behalten', t.kept.map((k) => line(k.title, displayUrl(k.url), k.url))),
      ...part('Losgelassen', t.gone.map((g) => line(g.title, displayUrl(g.url), g.url))),
      ...part('Meldungen', t.held.map((h) => line(h.title, displayUrl(h.url), h.url))),
    ]
    return out.length ? out : [el('p', 'lib-empty', 'Heute ist noch nichts passiert. Auch schön.')]
  }

  return { breathe, siteFacts, today }
}
