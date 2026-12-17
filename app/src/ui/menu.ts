// Menus and dropdowns drawn by the shell: right-click menus and the three-dot menu (the entries come from main, see main/menus.ts)
// and every `select.pick` (the list replaces the Windows popup). One small component, one look.
import type { MenuNode } from '../shared/types.ts'
import { translateCurrent } from './i18n.ts'

type Gus = { invoke: <T = unknown>(ch: string, ...a: unknown[]) => Promise<T>; on: (ch: string, cb: (p: never) => void) => () => void }
type Anchor = { left: number; top: number; bottom: number; width: number }
type Session = { layer: HTMLElement; panels: HTMLElement[]; openers: HTMLElement[]; finish: (id: number | null) => void; opener: HTMLElement | null }

const SVG = 'http://www.w3.org/2000/svg'
const icon = (id: string, cls: string): SVGSVGElement => {
  const s = document.createElementNS(SVG, 'svg')
  s.setAttribute('class', `ico ${cls}`)
  s.setAttribute('aria-hidden', 'true')
  const u = document.createElementNS(SVG, 'use')
  u.setAttribute('href', `#i-${id}`)
  s.append(u)
  return s
}
const EDGE = 8 // a menu keeps this far from the window edge

export function mountMenus(gus: Gus): void {
  let cur: Session | null = null

  const itemsOf = (panel: HTMLElement): HTMLButtonElement[] => [...panel.querySelectorAll<HTMLButtonElement>(':scope > .ctx-item:not(:disabled), :scope > .ctx-tiles > .ctx-item:not(:disabled)')]
  const activePanel = (s: Session): HTMLElement => s.panels.find((p) => p.contains(document.activeElement)) ?? s.panels[s.panels.length - 1]!

  function close(id: number | null): void {
    const s = cur
    if (!s) return
    cur = null
    if (s.opener?.isConnected && s.layer.contains(document.activeElement)) s.opener.focus({ preventScroll: true }) // back to the button the menu came from
    if (document.documentElement.hasAttribute('data-fast')) s.layer.remove()
    else { s.layer.setAttribute('data-leaving', ''); setTimeout(() => s.layer.remove(), 120) } // --dur-exit
    document.removeEventListener('keydown', onKey, true)
    window.removeEventListener('blur', onBlur)
    window.removeEventListener('resize', onBlur)
    s.finish(id)
  }
  const onBlur = (): void => close(null)

  /** Puts a panel at (x, y); when it would leave the window it flips to the other side of the anchor, then is clamped. */
  function place(panel: HTMLElement, x: number, y: number, flipX: number, flipY: number): void {
    const w = panel.offsetWidth
    const h = panel.offsetHeight
    const fx = x + w > window.innerWidth - EDGE
    const fy = y + h > window.innerHeight - EDGE
    const left = Math.max(EDGE, fx ? flipX - w : x)
    const top = Math.max(EDGE, Math.min(fy ? flipY - h : y, window.innerHeight - h - EDGE))
    panel.style.left = `${left}px`
    panel.style.top = `${top}px`
    panel.style.setProperty('--ox', fx ? '100%' : '0')
    panel.style.setProperty('--oy', fy ? '100%' : '0')
  }

  function closeFrom(s: Session, depth: number): void {
    while (s.panels.length > depth) { s.panels.pop()!.remove(); s.openers.pop()?.removeAttribute('data-open') }
  }

  function openSub(s: Session, opener: HTMLElement, nodes: MenuNode[], depth: number): HTMLElement {
    closeFrom(s, depth)
    const panel = build(s, nodes, depth)
    s.layer.append(panel)
    s.panels.push(panel)
    s.openers.push(opener)
    opener.setAttribute('data-open', '')
    const pr = opener.parentElement!.getBoundingClientRect()
    const r = opener.getBoundingClientRect()
    place(panel, pr.right - 2, r.top - 5, pr.left + 2, r.bottom + 5) // the submenu overlaps its parent by a hair so the pointer never crosses a gap
    return panel
  }

  function build(s: Session, nodes: MenuNode[], depth: number, minWidth = 0): HTMLElement {
    const panel = document.createElement('div')
    panel.className = 'ctx-menu'
    panel.setAttribute('role', 'menu')
    panel.tabIndex = -1
    if (minWidth) panel.style.minWidth = `${minWidth}px`
    if (nodes.some((n) => !n.tile && (n.type === 'checkbox' || n.type === 'radio'))) panel.dataset.marks = ''
    let tiles: HTMLElement | null = null
    for (const n of nodes) {
      if (n.type === 'separator') {
        const sep = document.createElement('div')
        sep.className = 'ctx-sep'
        sep.setAttribute('role', 'separator')
        panel.append(sep)
        continue
      }
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'ctx-item'
      b.tabIndex = -1
      b.disabled = !n.enabled
      b.setAttribute('role', n.type === 'checkbox' ? 'menuitemcheckbox' : n.type === 'radio' ? 'menuitemradio' : 'menuitem')
      if (n.type === 'checkbox' || n.type === 'radio') b.setAttribute('aria-checked', String(n.checked))
      const mark = document.createElement('span')
      mark.className = 'ctx-mark'
      if (!n.tile && n.type === 'checkbox' && n.checked) mark.append(icon('check', 'ctx-check'))
      const label = document.createElement('span')
      label.className = 'ctx-label'
      label.textContent = translateCurrent(n.label)
      if (n.tile) {
        // large buttons side by side: a round symbol, the name, the state
        b.classList.add('ctx-tile')
        const dot = document.createElement('span')
        dot.className = 'ctx-dot'
        dot.append(icon(n.tile, ''))
        const state = document.createElement('span')
        state.className = 'ctx-state'
        state.textContent = translateCurrent(n.sub ?? '')
        b.append(dot, label, state)
      } else b.append(mark, label)
      if (n.accel) { const a = document.createElement('span'); a.className = 'ctx-accel'; a.textContent = n.accel; b.append(a) }
      if (n.submenu) {
        b.setAttribute('aria-haspopup', 'menu')
        b.append(icon('chevron', 'ctx-chev'))
      }
      b.addEventListener('mouseenter', () => {
        if (b.disabled) return
        b.focus({ preventScroll: true })
        if (n.submenu) { if (!b.hasAttribute('data-open')) openSub(s, b, n.submenu, depth + 1) } else closeFrom(s, depth + 1)
      })
      b.addEventListener('click', () => {
        if (n.submenu) { openSub(s, b, n.submenu, depth + 1); itemsOf(s.panels[depth + 1]!)[0]?.focus(); return }
        close(n.id)
      })
      if (!n.tile) { panel.append(b); continue }
      if (!tiles) { tiles = document.createElement('div'); tiles.className = 'ctx-tiles'; tiles.setAttribute('role', 'group'); panel.append(tiles) }
      tiles.append(b)
    }
    return panel
  }

  function onKey(e: KeyboardEvent): void {
    const s = cur
    if (!s) return
    const panel = activePanel(s)
    const items = itemsOf(panel)
    const at = items.indexOf(document.activeElement as HTMLButtonElement)
    const go = (i: number): void => items[(i + items.length) % items.length]?.focus()
    let handled = true
    switch (e.key) {
      case 'Escape': if (s.panels.length > 1) { const op = s.openers[s.panels.length - 2]; closeFrom(s, s.panels.length - 1); op?.focus() } else close(null); break
      case 'ArrowDown': go(at + 1); break
      case 'ArrowUp': go(at < 0 ? -1 : at - 1); break
      case 'Home': go(0); break
      case 'End': go(-1); break
      case 'ArrowRight': {
        const f = document.activeElement as HTMLElement | null
        if (f?.classList.contains('ctx-tile')) go(at + 1)
        else if (f?.getAttribute('aria-haspopup')) f.click()
        break
      }
      case 'ArrowLeft': if (document.activeElement?.classList.contains('ctx-tile')) go(at - 1); else if (s.panels.length > 1) { const op = s.openers[s.panels.length - 2]; closeFrom(s, s.panels.length - 1); op?.focus() } break
      case 'Tab': close(null); break
      case 'Enter': case ' ': { const f = document.activeElement; if (f instanceof HTMLElement && f.classList.contains('ctx-item')) f.click(); break }
      default: handled = false
    }
    if (handled) { e.preventDefault(); e.stopPropagation() }
  }

  /** Opens a menu. `finish` gets the picked id, or null when it was dismissed. */
  function show(x: number, y: number, nodes: MenuNode[], finish: (id: number | null) => void, anchor?: Anchor, focusFirst = false): void {
    close(null)
    document.querySelectorAll('.ctx-layer[data-leaving]').forEach((l) => l.remove()) // only one menu in the document
    const layer = document.createElement('div')
    layer.className = 'ctx-layer'
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
    const s: Session = { layer, panels: [], openers: [], finish, opener }
    const panel = build(s, nodes, 0, anchor?.width ?? 0)
    layer.append(panel)
    document.body.append(layer)
    s.panels.push(panel)
    cur = s
    if (anchor) place(panel, anchor.left, anchor.bottom + 4, anchor.left, anchor.top - 4)
    else place(panel, x, y, x, y)
    layer.addEventListener('mousedown', (e) => { if (e.target === layer) close(null) })
    layer.addEventListener('contextmenu', (e) => { e.preventDefault(); if (e.target === layer) close(null) })
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('blur', onBlur)
    window.addEventListener('resize', onBlur)
    const first = focusFirst ? panel.querySelector<HTMLElement>('[aria-checked="true"]:not(:disabled)') ?? itemsOf(panel)[0] : null
    ;(first ?? panel).focus({ preventScroll: true })
    first?.scrollIntoView({ block: 'nearest' })
  }

  gus.on('menu:show', ((p: { x: number; y: number; items: MenuNode[] }) => {
    show(p.x, p.y, p.items, (id) => { void gus.invoke('menu:pick', id) })
  }) as (p: never) => void)

  // Every dropdown of the settings: the Windows list is replaced by ours. Arrow keys on a closed select still change it natively.
  const openSelect = (sel: HTMLSelectElement): void => {
    const opts = [...sel.options]
    const r = sel.getBoundingClientRect()
    const nodes: MenuNode[] = opts.map((o, i) => ({ id: i + 1, type: 'checkbox', label: o.textContent ?? o.value, enabled: !o.disabled, checked: o.selected }))
    sel.setAttribute('aria-expanded', 'true')
    show(r.left, r.bottom, nodes, (id) => {
      sel.removeAttribute('aria-expanded')
      sel.focus({ preventScroll: true })
      if (id === null) return
      sel.value = opts[id - 1]!.value
      sel.dispatchEvent(new Event('change', { bubbles: true }))
    }, { left: r.left, top: r.top, bottom: r.bottom, width: r.width }, true)
  }
  document.addEventListener('mousedown', (e) => {
    const sel = e.target instanceof Element ? e.target.closest<HTMLSelectElement>('select.pick') : null
    if (!sel || sel.disabled) return
    e.preventDefault()
    openSelect(sel) // while a menu is open its layer covers the select, so this never sees a second press
  }, true)
  document.addEventListener('keydown', (e) => {
    if (cur || !(e.target instanceof HTMLSelectElement) || !e.target.matches('select.pick')) return
    if (e.key === 'Enter' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown')) { e.preventDefault(); openSelect(e.target) }
  })
}
