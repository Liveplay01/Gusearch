// The note screen as a page of its own, so Claude for Chrome can read and write notes. Same code and styles as in the
// shell (ui/notes.ts); build.mjs puts its markup together from index.html.
import { NOTE_PAGE } from '../core/address.ts'
import { applyAccent, applyShape } from './accent.ts'
import { setLanguage } from './i18n.ts'
import { mountNotes } from './notes.ts'
import type { ConfigState } from '../shared/types.ts'

type Gus = { invoke: <T = unknown>(ch: string, ...a: unknown[]) => Promise<T>; on: (ch: string, cb: (p: never) => void) => () => void }
const gus = (window as unknown as { gus: Gus }).gus
const root = document.documentElement

const svg = (id: string): Element => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'ico'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', `#${id}`); s.append(u); return s }

// The first click asks, a second one within three seconds does it.
function confirm(btn: HTMLElement, ask: string, run: () => void): void {
  let armed: number | undefined, label = ''
  btn.addEventListener('click', () => {
    if (armed === undefined) {
      label = btn.textContent ?? ''
      btn.textContent = ask
      armed = window.setTimeout(() => { armed = undefined; btn.textContent = label }, 3000)
      return
    }
    clearTimeout(armed)
    armed = undefined
    btn.textContent = label
    run()
  })
}

let id = decodeURIComponent(location.href.slice(NOTE_PAGE.length))
const notes = mountNotes({ gus, setShown: (el, shown) => { el.hidden = !shown }, reportRect: () => {}, svg, confirm, activeNote: () => id })

gus.on('note-show', (next: string) => { id = next; notes.refresh() })
let shown = false
gus.on('config', (c: ConfigState) => {
  const a = c.config.appearance
  setLanguage(a.language)
  root.dataset.theme = c.dark ? 'dark' : 'light'
  root.dataset.tint = a.sidebar_tint
  root.dataset.icon = a.icon
  root.toggleAttribute('data-fast', a.fast_mode)
  applyAccent(root, a.accent, c.dark)
  applyShape(root, a.tab_radius)
  document.body.dataset.platform = c.platform
  document.body.dataset.density = a.density
  if (!shown) { shown = true; notes.screen(true) }
})
