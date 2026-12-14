// Only the two corners of the page that face the tabs are round; the others end with the window. A page view can only
// round all four, so it stays square and two tiny views paint the rounding over it, in the colour of the window frame.
import { WebContentsView, session, type BaseWindow } from 'electron'
import { join } from 'node:path'

export type CornerSide = 'left' | 'right' | 'top' | null // where the tabs are
type Rect = { x: number; y: number; width: number; height: number }
type Patch = { view: WebContentsView; ready: Promise<unknown> }

const R = 12 // keep in sync with --radius-md in tokens.css
const patches = new WeakMap<BaseWindow, { list: Patch[]; shown: boolean; full?: boolean }>()

function patch(win: BaseWindow): Patch {
  const view = new WebContentsView({ webPreferences: { session: session.fromPartition('persist:main'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false } })
  view.setBackgroundColor('#00000000')
  win.once('closed', () => view.webContents.close())
  return { view, ready: view.webContents.loadFile(join(__dirname, 'ui', 'corner.html')) }
}

/** Puts the corners back above a page view that was just put on top. */
export function restackCorners(win: BaseWindow): void {
  const c = patches.get(win)
  if (c?.shown && !c.full) for (const p of c.list) win.contentView.addChildView(p.view)
}

/** A page in fullscreen has no corners to round. */
export function fullscreenCorners(win: BaseWindow, full: boolean): void {
  const c = patches.get(win)
  if (!c) return
  c.full = full
  if (full) for (const p of c.list) win.contentView.removeChildView(p.view)
  else restackCorners(win)
}

export function paintCorners(win: BaseWindow, r: Rect, side: CornerSide, color: string): void {
  let c = patches.get(win)
  if (!side) {
    if (c?.shown) { c.shown = false; for (const p of c.list) win.contentView.removeChildView(p.view) }
    return
  }
  if (!c) patches.set(win, c = { list: [patch(win), patch(win)], shown: false })
  const right = r.x + r.width - R
  const bottom = r.y + r.height - R
  // [x, y, centre of the circle that stays clear]
  const spots: [number, number, string][] = side === 'left' ? [[r.x, r.y, '100% 100%'], [r.x, bottom, '100% 0']]
    : side === 'right' ? [[right, r.y, '0 100%'], [right, bottom, '0 0']]
    : [[r.x, r.y, '100% 100%'], [right, r.y, '0 100%']]
  c.shown = true
  c.list.forEach((p, i) => {
    const [x, y, at] = spots[i]!
    p.view.setBounds({ x, y, width: R, height: R })
    if (!c.full) win.contentView.addChildView(p.view) // a layout pass during fullscreen must not bring them back
    const background = `radial-gradient(circle at ${at}, transparent ${R - 0.5}px, ${color} ${R}px)`
    void p.ready.then(() => p.view.webContents.executeJavaScript(`Object.assign(document.documentElement.style, { height: '100%', background: ${JSON.stringify(background)} })`)).catch(() => {})
  })
}
