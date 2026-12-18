// A corner of the page is round only where the frame or a panel goes around it; a corner at the window's edge stays square. A page view
// can only round all four, so it stays square and tiny views paint the rounding over it, in the colour of the window frame.
import { WebContentsView, session, type BaseWindow } from 'electron'
import { join } from 'node:path'
import { roundedCorners } from '../core/geometry.ts'

type Corner = 'tl' | 'tr' | 'br' | 'bl'
type Rect = { x: number; y: number; width: number; height: number }
type Patch = { view: WebContentsView; ready: Promise<unknown> }

const AT: Record<Corner, string> = { tl: '100% 100%', tr: '0 100%', br: '0 0', bl: '100% 0' } // centre of the circle that stays clear
const patches = new WeakMap<BaseWindow, { views: Partial<Record<Corner, Patch>>; shown: Corner[]; full?: boolean }>()

function patch(win: BaseWindow): Patch {
  const view = new WebContentsView({ webPreferences: { session: session.fromPartition('persist:main'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false } })
  view.setBackgroundColor('#00000000')
  win.once('closed', () => view.webContents.close())
  return { view, ready: view.webContents.loadFile(join(__dirname, 'ui', 'corner.html')) }
}

/** Puts the corners back above a page view that was just put on top. */
export function restackCorners(win: BaseWindow): void {
  const c = patches.get(win)
  if (c && !c.full) for (const k of c.shown) win.contentView.addChildView(c.views[k]!.view)
}

/** A page in fullscreen has no corners to round. */
export function fullscreenCorners(win: BaseWindow, full: boolean): void {
  const c = patches.get(win)
  if (!c) return
  c.full = full
  if (full) for (const k of c.shown) win.contentView.removeChildView(c.views[k]!.view)
  else restackCorners(win)
}

// What the shell last said about its frame, and what was painted for it: the side panel moves the page without the shell knowing.
const frames = new WeakMap<BaseWindow, { edges: string; color: string; R: number; painted?: string }>()

/** `edges`: those of the page that border the frame ("top left"); the shell knows where its frame is. */
export function frameCorners(win: BaseWindow, edges: string, color: string, R: number): void {
  frames.set(win, { ...frames.get(win), edges, color, R })
}

/** Paints the corners of the page where it really is. `panel`: a side panel borders it on the right. */
export function placeCorners(win: BaseWindow, r: Rect, panel: boolean): void {
  const f = frames.get(win)
  if (!f) return
  const names = f.R ? roundedCorners(panel ? `${f.edges} right` : f.edges) : []
  const painted = [r.x, r.y, r.width, r.height, names.join(' '), f.color, f.R].join()
  if (painted === f.painted) return
  f.painted = painted
  paintCorners(win, r, names, f.color, f.R)
}

function paintCorners(win: BaseWindow, r: Rect, want: Corner[], color: string, R: number): void {
  let c = patches.get(win)
  if (!c) {
    if (!want.length) return
    patches.set(win, c = { views: {}, shown: [] })
  }
  for (const k of c.shown) if (!want.includes(k)) win.contentView.removeChildView(c.views[k]!.view)
  c.shown = want
  for (const k of want) {
    const p = c.views[k] ??= patch(win)
    p.view.setBounds({ x: k.endsWith('l') ? r.x : r.x + r.width - R, y: k.startsWith('t') ? r.y : r.y + r.height - R, width: R, height: R })
    if (!c.full) win.contentView.addChildView(p.view) // a layout pass during fullscreen must not bring them back
    const background = `radial-gradient(circle at ${AT[k]}, transparent ${R - 0.5}px, ${color} ${R}px)`
    void p.ready.then(() => p.view.webContents.executeJavaScript(`Object.assign(document.documentElement.style, { height: '100%', background: ${JSON.stringify(background)} })`)).catch(() => {})
  }
}
