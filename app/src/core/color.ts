// Custom accent colour: validation, HSV/HEX maths and the derived text/pale/ink colours. Pure.
export const PRESETS: Record<string, string> = { orange: '#E8651A', blue: '#2F6FE4', green: '#1D9A5C', violet: '#7C4DDB', rose: '#D6336C' }

export const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)
export const isAccent = (v: unknown): boolean => typeof v === 'string' && (Object.hasOwn(PRESETS, v) || isHex(v))

export type Rgb = [number, number, number]
export const hexToRgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb
export const rgbToHex = (c: Rgb): string => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase()

// h 0..360, s and v 0..1
export function rgbToHsv([r, g, b]: Rgb): [number, number, number] {
  const R = r / 255, G = g / 255, B = b / 255
  const max = Math.max(R, G, B), d = max - Math.min(R, G, B)
  let h = 0
  if (d) h = max === R ? ((G - B) / d + 6) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4
  return [h * 60, max ? d / max : 0, max]
}
export function hsvToRgb(h: number, s: number, v: number): Rgb {
  const f = (n: number): number => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)) }
  return [f(5) * 255, f(3) * 255, f(1) * 255]
}

function lum([r, g, b]: Rgb): number {
  const c = [r, g, b].map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!
}
export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}
const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, i) => v + (b[i]! - v) * t) as Rgb

const SURFACE_LIGHT: Rgb = [255, 255, 255]
const SURFACE_DARK: Rgb = [42, 39, 36] // --surface in dark theme

export type Derived = { accent: string; text: string; pale: string; ink: string }

// Text colour that stays AA (4.5:1) on the surface and on the pale tint: darker in light, lighter in dark.
export function deriveAccent(hex: string, dark: boolean): Derived {
  const base = hexToRgb(hex)
  const surface = dark ? SURFACE_DARK : SURFACE_LIGHT
  const pale = mix(surface, base, dark ? 0.14 : 0.12)
  const [h, s, v0] = rgbToHsv(base)
  let text = base
  for (let i = 0, v = v0, sat = s; i < 40 && Math.min(contrast(text, surface), contrast(text, pale)) < 4.5; i++) {
    if (dark) { sat = Math.max(0, sat - 0.02); v = Math.min(1, v + 0.03) } else v = Math.max(0, v - 0.03)
    text = hsvToRgb(h, sat, v)
  }
  const dark1D: Rgb = [29, 29, 31]
  const ink = contrast(base, [255, 255, 255]) >= contrast(base, dark1D) ? '#FFFFFF' : '#1D1D1F'
  return { accent: rgbToHex(base), text: rgbToHex(text), pale: rgbToHex(pale), ink }
}

// theme-color of a page ("#rgb", "#rrggbb", "rgb(r, g, b)") as a usable accent, or null.
// Greys, near-black and near-white say nothing about a brand: they are dropped. Saturation is capped so the UI never screams.
export function pageAccent(css: string, maxSat = 0.85): string | null {
  const t = css.trim()
  let rgb: Rgb | null = null
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t)
  if (h) rgb = hexToRgb('#' + (h[1]!.length === 3 ? [...h[1]!].map((c) => c + c).join('') : h[1]!))
  else {
    const m = /^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})/i.exec(t)
    if (m) rgb = [Number(m[1]), Number(m[2]), Number(m[3])]
  }
  if (!rgb || rgb.some((v) => v > 255)) return null
  const [hue, s, v] = rgbToHsv(rgb)
  if (s < 0.15 || v < 0.2) return null
  return rgbToHex(hsvToRgb(hue, Math.min(s, maxSat), v))
}

// The programme icon only exists in the preset colours: pick the closest one for a custom colour.
export function nearestPreset(accent: string): string {
  if (Object.hasOwn(PRESETS, accent)) return accent
  const c = hexToRgb(accent)
  let best = 'orange', bd = Infinity
  for (const [name, p] of Object.entries(PRESETS)) {
    const q = hexToRgb(p)
    const d = (c[0] - q[0]) ** 2 + (c[1] - q[1]) ** 2 + (c[2] - q[2]) ** 2
    if (d < bd) { bd = d; best = name }
  }
  return best
}
