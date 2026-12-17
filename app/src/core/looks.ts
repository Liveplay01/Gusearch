// The shape of all corners and the dice for a random design. Pure.
import { hsvToRgb, rgbToHex } from './color.ts'

export type LookSet = [section: string, key: string, value: string | number | boolean][]

/** appearance.tab_radius as CSS custom properties; null = the value from tokens.css applies. */
export function shapeVars(v: string | number): { tab: string; round: number; vars: Record<string, string | null> } {
  const n = typeof v === 'number' ? v : v === 'square' ? 4 : v === 'pill' ? 16 : 10 // 10 = the original look
  const round = Math.min(n, 20) / 10
  const tab = v === 'pill' ? '999px' : `${n}px`
  const small = n < 10 ? `${n}px` : null // below the original, pills and dots turn into boxes too
  return { tab, round, vars: { '--radius-tab': tab, '--round': round === 1 ? null : String(round), '--radius-pill': small, '--radius-dot': small } }
}

/** A random design, to show how far the look can be changed. Sets the same keys every time, so nothing is left over. */
export function randomLook(rnd: () => number = Math.random): LookSet {
  const pick = <T>(list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(rnd() * list.length))]!
  const accent = rgbToHex(hsvToRgb(rnd() * 360, 0.55 + rnd() * 0.35, 0.55 + rnd() * 0.35))
  const a: [string, string | number | boolean][] = [
    ['theme', pick(['light', 'dark'])],
    ['accent', accent],
    ['accent_from_page', false],
    ['style', pick(['solid', 'solid', 'aero', 'mica', 'acrylic'])],
    ['sidebar_tint', pick(['off', 'soft', 'bold'])],
    ['tab_radius', pick(['pill', 'round', 'square', 0, 16, 24])],
    ['density', pick(['compact', 'normal', 'roomy'])],
    ['layout', pick(['left', 'right', 'compact', 'top'])],
    ['liquid', pick([true, false])],
  ]
  return [...a.map(([k, v]): LookSet[number] => ['appearance', k, v]), ['start', 'background', pick(['none', 'dawn', 'ocean', 'forest', 'dusk', 'graphite'])]]
}

/** The look of a fresh install, for the same keys. */
export const ORIGINAL_LOOK: LookSet = [
  ...([['theme', 'system'], ['accent', 'orange'], ['accent_from_page', false], ['style', 'solid'], ['sidebar_tint', 'off'], ['tab_radius', 'round'], ['density', 'normal'], ['layout', 'left'], ['liquid', true]] as const).map(([k, v]): LookSet[number] => ['appearance', k, v]),
  ['start', 'background', 'none'],
]
