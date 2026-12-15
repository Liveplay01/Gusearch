// The library's preview card: a small drawn browser that shows where an entry sits and what it does.
// All movement comes from one attribute, data-after, switched back and forth; lib.css turns it into transitions.
import { previewOf } from '../core/preview.ts'
import type { BlockInfo } from '../shared/types.ts'
import { translateCurrent } from './i18n.ts'

const WAIT = 350 // pointing for this long opens the card; once open, the next row follows at once
const BEAT = 1500

export const el = (cls: string, ...children: (Node | string)[]): HTMLElement => { const e = document.createElement('i'); e.className = cls; e.append(...children); return e }
export const spot = (name: string, cls = 'm-btn', ...children: (Node | string)[]): HTMLElement => { const e = el(cls, ...children); e.dataset.el = name; return e }
export const many = (n: number, cls: string): HTMLElement[] => Array.from({ length: n }, () => el(cls))
const lines = (cls: string): HTMLElement => el(cls, ...many(5, 'm-line'), el('m-ad'))

// What a live block would read right now, as an example.
const VALUES: Record<string, string> = { clock: '14:32', date: 'Montag, 14. Dezember', greeting: 'Guten Tag', tabcount: '7 Tabs', blocked: '23 blockiert', text: 'Text' }

/** The drawn browser, with every part a scene may point at marked data-el. */
export function drawBrowser(): HTMLElement {
  const tab = (name: string, cls = ''): HTMLElement => el(`m-tab ${cls}`, name)
  return el('mini',
    el('m-side',
      spot('profile', 'm-wide'), spot('spaces', 'm-spaces', ...many(3, 'm-dot')), spot('pins', 'm-pins', ...many(4, 'm-pin')),
      spot('tabs', 'm-tabs', tab('Mail', 'm-on'), tab('Wiki'), tab('News', 'm-extra'), tab('+', 'm-newtab')),
      spot('side', 'm-wide m-generic'),
      el('m-foot', spot('newnote'), spot('stretch', 'm-btn m-stretch m-generic'), spot('settings'))),
    el('m-main',
      el('m-bar', spot('sidebtn'), spot('back'), spot('fwd'), spot('reload'), spot('address', 'm-address', el('m-typed')), spot('bar', 'm-btn m-generic'), spot('notes'), spot('star'), spot('menu')),
      el('m-page',
        lines('m-doc'), lines('m-doc m-two'),
        el('m-start', el('m-title'), el('m-field', el('m-typed')), spot('start', 'm-wide m-generic'), el('m-chips', ...many(3, 'm-chip'))),
        el('m-video'), el('m-panel', ...many(4, 'm-line')), el('m-toast'))))
}

function mini(b: BlockInfo): HTMLElement {
  const { scene, at } = previewOf(b)
  const box = drawBrowser()
  box.dataset.scene = scene
  box.dataset.id = b.id
  box.setAttribute('aria-hidden', 'true')
  if (scene !== 'style') { // a style changes the whole look, there is no single place to mark
    box.dataset.at = at
    const search = scene === 'type' && at === 'start' // the drawn start page already has a search field: that one is marked
    const target = box.querySelector<HTMLElement>(search ? '.m-field' : `[data-el="${at}"]`)
    if (target) {
      target.dataset.spot = ''
      if (scene === 'widget') target.append(translateCurrent(b.name), el('m-line'), el('m-line'))
      else if (scene === 'value') target.append(translateCurrent(VALUES[b.type] ?? b.label))
      else if (!search && target.classList.contains('m-generic') && at !== 'stretch') target.append(translateCurrent(b.label))
    }
  }
  return box
}

export function mountPreview(list: HTMLElement, lookup: (id: string) => BlockInfo | undefined): { hide: () => void } {
  const card = Object.assign(document.createElement('div'), { className: 'peek', id: 'peek', hidden: true })
  card.setAttribute('role', 'tooltip')
  document.body.append(card)
  let row: HTMLElement | null = null
  let timer = 0
  let beat = 0

  const release = (): void => { // timers and row state only; the card stays as it is
    clearTimeout(timer)
    clearInterval(beat)
    row?.querySelector('[aria-describedby]')?.removeAttribute('aria-describedby')
    row = null
  }
  const hide = (): void => {
    release()
    card.hidden = true
    card.replaceChildren()
  }

  function show(target: HTMLElement, now = false): void {
    const b = lookup(target.dataset.chip!)
    if (!b || !target.isConnected) return hide()
    clearInterval(beat)
    const stage = mini(b)
    card.replaceChildren(stage, Object.assign(document.createElement('p'), { textContent: translateCurrent(previewOf(b).text || b.name) }))
    card.hidden = false
    card.toggleAttribute('data-now', now) // what the keyboard opens does not fade
    const r = target.getBoundingClientRect()
    const h = card.offsetHeight
    const below = r.bottom + 6
    card.style.top = `${below + h <= innerHeight - 8 ? below : Math.max(8, r.top - 6 - h)}px`
    target.querySelector('.switch')?.setAttribute('aria-describedby', 'peek')
    // Reduced motion and fast mode: the finished picture, standing still.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.hasAttribute('data-fast')) stage.toggleAttribute('data-after', true)
    else beat = window.setInterval(() => stage.toggleAttribute('data-after'), BEAT)
  }

  function point(target: HTMLElement | null, now: boolean): void {
    if (target === row) return
    const open = !card.hidden
    if (open && target) release() // row to row: the card stays up, so it does not fade in again
    else hide()
    if (!target) return
    row = target
    if (now || open) show(target, now)
    else timer = window.setTimeout(() => show(target), WAIT)
  }

  const rowOf = (t: EventTarget | null): HTMLElement | null => (t as HTMLElement | null)?.closest<HTMLElement>('[data-chip]') ?? null
  list.addEventListener('pointerover', (e) => point(rowOf(e.target), false))
  list.addEventListener('pointerleave', hide)
  list.addEventListener('focusin', (e) => { if ((e.target as HTMLElement).matches(':focus-visible')) point(rowOf(e.target), true) })
  list.addEventListener('focusout', (e) => { if (!rowOf(e.relatedTarget)) hide() })
  list.addEventListener('scroll', hide, { passive: true })
  list.addEventListener('dragstart', hide)
  window.addEventListener('blur', hide)
  window.addEventListener('keydown', (e) => { // Escape closes the card first, not the library
    if (e.key === 'Escape' && !card.hidden) { e.preventDefault(); e.stopImmediatePropagation(); hide() }
  }, true)
  return { hide }
}
