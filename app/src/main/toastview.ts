// Cards (message, permission question, download list) float over the page, hanging from the address bar. The page is a native view above the shell, so the toast needs
// a small view of its own per card, sized to it. The shell keeps the real element (timers, buttons) and sends a picture of
// it here; clicks and hovering go back to it.
import { WebContentsView, session, type BaseWindow, type WebContents } from 'electron'
import { join } from 'node:path'

export type ToastPaint = { x: number; y: number; width: number; height: number; zoom: number; html: string; fills: Record<string, number>; theme: Record<string, string>; vars: string; focus: string }

export const CARD_SLOTS = ['perm', 'dl', 'toast'] as const
export type CardSlot = (typeof CARD_SLOTS)[number]
const PAD = { x: 32, top: 16, bottom: 48 } // room around a card for its shadow and its drop; matches .toast-float in shell.css
type Float = { view: WebContentsView; ready: Promise<unknown>; shown: boolean }
const floats = new WeakMap<BaseWindow, Map<CardSlot, Float>>()

// Runs in toast.html, which has no script of its own. What the pointer does is reported through the console.
const WIRE = `{
  let last = ''
  window.gusPaint = (m) => {
    const root = document.documentElement
    Object.assign(root.dataset, m.theme)
    root.style.cssText = m.vars
    if (m.html !== last || m.fresh) document.body.innerHTML = last = m.html // a progress tick must not replace the button under the pointer
    const t = document.body.firstElementChild
    t.toggleAttribute('data-fresh', m.fresh)
    t.style.width = m.width + 'px'
    for (const [id, p] of Object.entries(m.fills)) t.querySelector('#' + id)?.style.setProperty('--p', p)
    for (const b of t.querySelectorAll('button')) b.toggleAttribute('data-focus', b.id === m.focus)
  }
  addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) console.log('gus:' + b.id) })
  document.documentElement.addEventListener('mouseenter', () => console.log('gus:enter'))
  document.documentElement.addEventListener('mouseleave', () => console.log('gus:leave'))
}`

/** Keeps the cards above a page view that was just put on top. */
export function restackToast(win: BaseWindow): void {
  for (const slot of [...CARD_SLOTS].reverse()) {
    const f = floats.get(win)?.get(slot)
    if (f?.shown) win.contentView.addChildView(f.view)
  }
}

export function paintToast(win: BaseWindow, shell: WebContents, slot: CardSlot, m: ToastPaint | null): void {
  let mine = floats.get(win)
  if (!mine) floats.set(win, (mine = new Map()))
  let f = mine.get(slot)
  if (!m) {
    if (f?.shown) { f.shown = false; win.contentView.removeChildView(f.view) }
    return
  }
  if (!f) {
    const view = new WebContentsView({ webPreferences: { session: session.fromPartition('persist:main'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false } })
    view.setBackgroundColor('#00000000')
    const wc = view.webContents
    wc.on('console-message', (e) => { if (e.message.startsWith('gus:') && !shell.isDestroyed()) shell.send('toast-act', `${slot}:${e.message.slice(4)}`) })
    win.once('closed', () => wc.close())
    f = { view, shown: false, ready: wc.loadFile(join(__dirname, 'ui', 'toast.html')).then(() => wc.executeJavaScript(WIRE)) }
    mine.set(slot, f)
  }
  const { view, ready } = f
  const fresh = !f.shown
  f.shown = true
  const k = m.zoom
  view.setBounds({ x: Math.round((m.x - PAD.x) * k), y: Math.round((m.y - PAD.top) * k), width: Math.ceil((m.width + 2 * PAD.x) * k), height: Math.ceil((m.height + PAD.top + PAD.bottom) * k) })
  win.contentView.addChildView(view)
  void ready.then(() => { view.webContents.setZoomFactor(k); return view.webContents.executeJavaScript(`gusPaint(${JSON.stringify({ ...m, fresh })})`) }).catch(() => {})
}
