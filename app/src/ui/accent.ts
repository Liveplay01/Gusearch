// Accent colour in the UI: presets come from tokens.css, a custom #RRGGBB is derived here and set as inline custom properties
// (CSSOM, allowed under the CSP). Also the colour wheel: hue ring + saturation/value square.
import { deriveAccent, hexToRgb, hsvToRgb, isHex, rgbToHex, rgbToHsv } from '../core/color.ts'
import { shapeVars } from '../core/looks.ts'

const VARS = ['--accent', '--accent-text', '--accent-pale', '--accent-ink'] as const

export function applyAccent(root: HTMLElement, accent: string, dark: boolean): void {
  root.dataset.accent = isHex(accent) ? 'custom' : accent
  if (!isHex(accent)) { for (const v of VARS) root.style.removeProperty(v); return }
  const d = deriveAccent(accent, dark)
  root.style.setProperty('--accent', d.accent)
  root.style.setProperty('--accent-text', d.text)
  root.style.setProperty('--accent-pale', d.pale)
  root.style.setProperty('--accent-ink', d.ink)
}

export function applyShape(root: HTMLElement, shape: string | number): void {
  for (const [name, value] of Object.entries(shapeVars(shape).vars)) if (value === null) root.style.removeProperty(name); else root.style.setProperty(name, value)
}

type Wheel = { root: HTMLElement; ring: HTMLElement; sv: HTMLElement; hex: HTMLInputElement; onLive: (hex: string) => void; onCommit: (hex: string) => void }

const normHex = (t: string): string => { const x = t.trim(); return x.startsWith('#') ? x : '#' + x }

// h 0..360, s/v 0..1 are the single source of truth while the wheel is open.
export function mountWheel(w: Wheel): { set(hex: string): void; repaint(): void } {
  let [h, s, v] = [24, 0.9, 0.9]
  const knobH = w.ring.querySelector<HTMLElement>('.wheel-knob')!
  const knobSV = w.sv.querySelector<HTMLElement>('.wheel-knob')!
  const cur = (): string => rgbToHex(hsvToRgb(h, s, v))

  function paint(): void {
    const R = w.root.clientWidth / 2
    const a = (h * Math.PI) / 180
    const rr = R * 0.82 // middle of the ring
    knobH.style.setProperty('left', `${R + Math.sin(a) * rr}px`)
    knobH.style.setProperty('top', `${R - Math.cos(a) * rr}px`)
    knobH.style.setProperty('--k', rgbToHex(hsvToRgb(h, 1, 1)))
    w.sv.style.setProperty('--h', String(Math.round(h)))
    knobSV.style.setProperty('left', `${s * 100}%`)
    knobSV.style.setProperty('top', `${(1 - v) * 100}%`)
    knobSV.style.setProperty('--k', cur())
    w.ring.setAttribute('aria-valuenow', String(Math.round(h)))
    if (document.activeElement !== w.hex) w.hex.value = cur()
  }
  const live = (): void => { paint(); w.onLive(cur()) }
  const commit = (): void => w.onCommit(cur())

  function drag(el: HTMLElement, move: (e: PointerEvent) => void, accept: (e: PointerEvent) => boolean = () => true): void {
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !accept(e)) return
      el.setPointerCapture(e.pointerId)
      move(e)
      const mv = (ev: PointerEvent): void => move(ev)
      const up = (): void => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); commit() }
      el.addEventListener('pointermove', mv)
      el.addEventListener('pointerup', up)
      el.addEventListener('pointercancel', up)
    })
  }
  // The ring only reacts outside the inner square; the square sits on top and takes its own events.
  drag(w.ring, (e) => {
    const r = w.root.getBoundingClientRect()
    h = ((Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180) / Math.PI + 360) % 360
    live()
  }, (e) => { // only the coloured band starts a drag, not the hole around the square
    const r = w.root.getBoundingClientRect()
    return Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) >= (r.width / 2) * 0.64
  })
  drag(w.sv, (e) => {
    const r = w.sv.getBoundingClientRect()
    s = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
    v = 1 - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))
    live()
  })

  // Keyboard: arrows move the knob, Shift = bigger steps.
  w.ring.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 15 : 3
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? step : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -step : 0
    if (!d) return
    e.preventDefault()
    h = (h + d + 360) % 360
    live(); commit()
  })
  w.sv.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 0.1 : 0.02
    const k: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }
    const m = k[e.key]
    if (!m) return
    e.preventDefault()
    s = Math.max(0, Math.min(1, s + m[0])); v = Math.max(0, Math.min(1, v + m[1]))
    live(); commit()
  })

  w.hex.addEventListener('input', () => {
    const x = normHex(w.hex.value)
    if (!isHex(x)) return
    ;[h, s, v] = rgbToHsv(hexToRgb(x))
    paint(); w.onLive(cur())
  })
  w.hex.addEventListener('change', () => {
    const x = normHex(w.hex.value)
    if (isHex(x)) { ;[h, s, v] = rgbToHsv(hexToRgb(x)); paint(); commit() } else paint()
  })

  return {
    set(hex: string): void {
      if (!isHex(hex)) return
      const [nh, ns, nv] = rgbToHsv(hexToRgb(hex))
      if (ns > 0.01 && nv > 0.01) h = nh // keep the hue when the colour is grey/black
      s = ns; v = nv
      paint()
    },
    repaint: paint,
  }
}
