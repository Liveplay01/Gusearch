// Where windows may open and where a dragged edge settles. Pure.
export type Box = { x: number; y: number; width: number; height: number }

/** Rounds both edges to pixels so fractional positions cannot leave a one-pixel gap. */
export function roundRect(box: Box): Box {
  const x = Math.round(box.x)
  const y = Math.round(box.y)
  return { x, y, width: Math.max(0, Math.round(box.x + box.width) - x), height: Math.max(0, Math.round(box.y + box.height) - y) }
}

/** The box inside `area`: shrunk if larger than it, then moved in from whichever side it sticks out. */
export function fitRect(box: Box, area: Box, pad = 8): Box {
  const width = Math.min(box.width, area.width - pad * 2)
  const height = Math.min(box.height, area.height - pad * 2)
  const inside = (v: number, from: number, size: number, own: number) => Math.round(Math.max(from + pad, Math.min(v, from + size - own - pad)))
  return { x: inside(box.x, area.x, area.width, width), y: inside(box.y, area.y, area.height, height), width, height }
}

export type Snap = { at: number; name: string }
export const SIDEBAR_SNAPS: Snap[] = [{ at: 150, name: 'Schmal' }, { at: 196, name: 'Normal' }, { at: 260, name: 'Breit' }, { at: 340, name: 'Sehr breit' }]
export const PANEL_SNAPS: Snap[] = [{ at: 320, name: 'Schmal' }, { at: 400, name: 'Normal' }, { at: 520, name: 'Breit' }, { at: 680, name: 'Sehr breit' }]

/** A width near a common point settles on it; `name` is set only then. */
export function snap(width: number, points: Snap[], reach = 12): { width: number; name: string } {
  const near = points.find((p) => Math.abs(p.at - width) <= reach)
  return near ? { width: near.at, name: near.name } : { width: Math.round(width), name: '' }
}

/** A hidden sidebar (or tab strip on top) shows while the pointer is at that edge and stays while the pointer is over it. */
export function revealNext(open: boolean, side: 'left' | 'right' | 'top', p: { x: number; y: number }, b: { x: number; y: number; width: number; height: number }, size: number): boolean {
  if (p.x < b.x || p.x >= b.x + b.width || p.y < b.y || p.y >= b.y + b.height) return false
  const depth = side === 'left' ? p.x - b.x : side === 'right' ? b.x + b.width - 1 - p.x : p.y - b.y
  return open ? depth < size + 24 : depth <= 3
}

/** Windows 11 rounds its windows by 8 px; the page does the same (times appearance.tab_radius). */
export const WINDOW_RADIUS = 8

/** A corner of the page is round only if both of its edges border the frame or a panel, not the window's end. `edges`: "top left". */
export function roundedCorners(edges: string): ('tl' | 'tr' | 'br' | 'bl')[] {
  const e = edges.split(' ')
  const both = { tl: ['top', 'left'], tr: ['top', 'right'], br: ['bottom', 'right'], bl: ['bottom', 'left'] } as const
  return (Object.keys(both) as (keyof typeof both)[]).filter((k) => both[k].every((x) => e.includes(x)))
}
