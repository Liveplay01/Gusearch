// Messages that hang into the page: the permission question, the download list and the toast. The page is a native view
// above the shell, so each card has a small view of its own (main/toastview.ts). The element here stays the source of
// truth (timers, buttons, keyboard focus); a picture of it is sent there, and clicks come back by element id.
export type CardSlot = 'perm' | 'dl' | 'toast'
export type Card = {
  slot: CardSlot
  el: HTMLElement
  anchor?: () => Element // hangs under this instead of under the address bar
  enter?: () => void
  leave?: () => void // the pointer left the card, or the card went away under it
  accepts?: (id: string) => boolean // false: this pointer click is ignored
}
type Env = { send: (slot: CardSlot, model: unknown) => void; hidden: () => boolean; zoom: () => number }

const GAP = 16, STACK = 10

export function mountCards(cards: readonly Card[], env: Env): { paint: () => void; act: (raw: string) => void } {
  const sent = new Map<CardSlot, string>()

  // The picture has no icon sprite and its CSP refuses style attributes: icons are copied in, styles are left out.
  function picture(el: HTMLElement): string {
    const copy = el.cloneNode(true) as HTMLElement
    for (const use of copy.querySelectorAll('use')) {
      const symbol = document.querySelector(use.getAttribute('href') ?? '')
      const svg = use.parentElement!
      if (!symbol) continue
      svg.setAttribute('viewBox', symbol.getAttribute('viewBox') ?? '0 0 24 24')
      svg.innerHTML = symbol.innerHTML
    }
    for (const n of [copy, ...copy.querySelectorAll('[style]')]) n.removeAttribute('style')
    return copy.outerHTML
  }

  function paint(): void {
    const pill = document.getElementById('pill')!.getBoundingClientRect()
    const at = pill.width ? pill : document.getElementById('site')!.getBoundingClientRect() // find bar in its place, or no bar at all
    const up = at.width > 0 && at.top > window.innerHeight / 2 // address bar at the bottom: the cards rise above it
    const mid = at.width ? at.x + at.width / 2 : window.innerWidth / 2
    const inside = (x: number, width: number): number => Math.max(8, Math.min(window.innerWidth - width - 8, x))
    let edge = up ? at.top - GAP : Math.max(0, at.bottom) + GAP
    for (const c of cards) {
      const { el, slot } = c
      let model: Record<string, unknown> | null = null
      if (!el.hidden && !el.hasAttribute('data-leaving') && !env.hidden()) {
        const width = el.offsetWidth
        const height = el.offsetHeight
        const own = c.anchor?.().getBoundingClientRect()
        let x: number, y: number
        if (own?.width) {
          x = inside(own.right - width, width)
          y = own.top > window.innerHeight / 2 ? own.top - height - GAP : own.bottom + GAP
        } else {
          x = inside(mid - width / 2, width)
          y = up ? edge - height : edge
          edge = up ? y - STACK : y + height + STACK
        }
        el.style.left = `${x}px`
        el.style.top = `${y}px`
        const fills: Record<string, number> = {}
        for (const n of el.querySelectorAll<HTMLElement>('[data-fill]')) fills[n.id] = Number(n.style.getPropertyValue('--p') || 0)
        const focused = document.hasFocus() && el.contains(document.activeElement)
        model = { x, y, width, height, zoom: env.zoom(), html: picture(el), fills, theme: { ...document.documentElement.dataset }, vars: document.documentElement.style.cssText, focus: focused ? document.activeElement!.id : '' }
      } else if ('held' in el.dataset) { delete el.dataset.held; c.leave?.() }
      const next = JSON.stringify(model)
      if (next === (sent.get(slot) ?? 'null')) continue
      sent.set(slot, next)
      env.send(slot, model)
    }
  }

  function act(raw: string): void {
    const cut = raw.indexOf(':')
    const c = cards.find((x) => x.slot === raw.slice(0, cut))
    const what = raw.slice(cut + 1)
    if (!c) return
    if (what === 'enter') { c.el.dataset.held = ''; c.enter?.() }
    else if (what === 'leave') { delete c.el.dataset.held; c.leave?.() }
    else if (c.accepts?.(what) !== false) [...c.el.querySelectorAll('button')].find((b) => b.id === what)?.click()
  }

  for (const c of cards) {
    new MutationObserver(paint).observe(c.el, { attributes: true, attributeFilter: ['hidden', 'data-leaving'], childList: true, characterData: true, subtree: true })
    for (const ev of ['focusin', 'focusout']) c.el.addEventListener(ev, () => queueMicrotask(paint))
  }
  window.addEventListener('resize', paint)
  return { paint, act }
}
