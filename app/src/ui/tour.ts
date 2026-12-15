// The welcome tour: five stations, each a small scene in the drawn browser (the same one the library's preview card uses).
// The scene loops by itself until the person touches it; from then on it follows their clicks. Nothing here is required: Weiter always works.
import type { ActionName } from '../core/actions.ts'
import { drawBrowser, el, many } from './preview.ts'
import { translateCurrent } from './i18n.ts'

type Station = { id: string; title: string; lede: string; key?: ActionName; tip?: string; try: string }

export const STATIONS: Station[] = [
  { id: 'cmd', title: 'Willkommen bei Gusearch', lede: 'Alles beginnt mit einem Feld: Adresse, Suche, offene Tabs. Mit „>“ findest du Befehle, mit „=“ rechnest du.', key: 'focus_bar', tip: 'Oder per', try: 'Feld öffnen' },
  { id: 'space', title: 'Zwei Konten, ein Fenster', lede: 'Spaces trennen Arbeit und Privat. Schaltest du bei einem „Eigene Cookies“ ein, bist du auf derselben Seite mit beiden Konten zugleich angemeldet.', key: 'next_space', tip: 'Oder per', try: 'Space wechseln' },
  { id: 'notes', title: 'Notizen, wo du liest', lede: 'Ein Notizblock im Browser. Das Panel liegt neben der Seite, markierte Textstellen bekommen eine eigene Notiz. Die Seite liest nie mit.', key: 'notes', tip: 'Oder per', try: 'Notizen öffnen' },
  { id: 'shield', title: 'Ruhe, ohne etwas einzustellen', lede: 'Werbung und Tracker sind vom ersten Start an blockiert. Stört der Blocker eine Seite, schaltest du ihn nur dort aus.', try: 'Seite laden' },
  { id: 'build', title: 'Er gehört dir', lede: 'Look, Farbe, Layout und jeder Baustein lassen sich umbauen. Alles steht lesbar in einer Textdatei, eigene Bausteine sind kleine Dateien.', tip: 'Alles in', try: 'Look wechseln' },
]

const text = (cls: string, s: string): HTMLElement => el(cls, translateCurrent(s))

// What each scene adds to the drawn browser, and the one thing it marks.
const SCENES: Record<string, (b: HTMLElement) => string> = {
  cmd(b) {
    const address = b.querySelector<HTMLElement>('.m-address')!
    address.prepend(el('t-prompt', '>'))
    b.querySelector('.m-page')!.append(el('t-list', ...['Neuer Tab', 'Space wechseln', 'Neue Notiz', 'Schnellmodus'].map((n) => text('t-row', n))))
    return '[data-el="address"]'
  },
  space(b) {
    const on = b.querySelector<HTMLElement>('.m-on')!
    on.replaceChildren(el('t-swap', text('t-a', 'Mail · Arbeit'), text('t-b', 'Mail · Privat')))
    b.querySelector('.m-page')!.append(el('t-acct',
      el('t-head', el('t-ava', el('t-swap', el('t-a', 'A'), el('t-b', 'P'))), el('t-swap', el('t-a', 'anna@firma.de'), el('t-b', 'anna@privat.de')), text('t-chip', 'Eigene Cookies')),
      ...many(3, 't-mail')))
    b.querySelector<HTMLElement>('.m-dot:nth-child(2)')!.dataset.mark = ''
    return '[data-mark]'
  },
  notes(b) {
    b.querySelector('.m-page')!.append(el('t-notes',
      text('t-title', 'Fragen an Anna'),
      el('t-check', el('t-box'), el('t-line')), el('t-check t-done', el('t-box'), el('t-line')), el('t-check', el('t-box'), el('t-line'))))
    return '[data-el="notes"]'
  },
  shield(b) {
    const guard = el('m-btn t-guard')
    guard.dataset.el = 'guard'
    b.querySelector('[data-el="notes"]')!.before(guard)
    const page = b.querySelector('.m-page')!
    page.append(text('t-ad', 'Anzeige'), text('t-ad t-ad2', 'Anzeige'))
    page.querySelector('.m-toast')!.append(translateCurrent('23 blockiert'))
    return '[data-el="guard"]'
  },
  build(b) {
    b.querySelector('.m-foot')!.before(text('t-clock', '14:32'))
    return '[data-el="settings"]'
  },
}

/** Builds the five sections (data-step 1 to 5) and hands back a control that plays the scene of the step that is showing. */
export function mountTour(keyOf: (a: ActionName) => string): { sections: HTMLElement[]; show: (n: number) => void } {
  const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.hasAttribute('data-fast')
  const scenes: { stage: HTMLElement; reset: () => void }[] = []
  let beat = 0
  const stop = (): void => { clearInterval(beat); beat = 0 }

  const sections = STATIONS.map((s, i) => {
    const stage = drawBrowser()
    stage.dataset.tour = s.id
    stage.setAttribute('aria-hidden', 'true')
    stage.querySelector<HTMLElement>(SCENES[s.id]!(stage))!.dataset.spot = ''

    const sec = document.createElement('section')
    sec.className = 'w-step'
    sec.dataset.step = String(i + 1)
    if (i) sec.hidden = true
    const h = Object.assign(document.createElement('h2'), { textContent: translateCurrent(s.title) })
    if (!i) h.id = 'w-title'
    const lede = Object.assign(document.createElement('p'), { className: 'w-lede', textContent: translateCurrent(s.lede) })

    const press = Object.assign(document.createElement('button'), { type: 'button', className: 'ghost t-try', textContent: translateCurrent(s.try) })
    press.setAttribute('aria-pressed', 'false')
    const set = (on: boolean): void => { stage.toggleAttribute('data-after', on); press.setAttribute('aria-pressed', String(on)) }
    const touch = (): void => { stop(); set(!stage.hasAttribute('data-after')) }
    scenes.push({ stage, reset: () => set(false) })
    press.addEventListener('click', touch)
    stage.addEventListener('click', touch)

    const hint = document.createElement('span')
    hint.className = 't-tip'
    if (s.tip) hint.append(translateCurrent(s.tip) + ' ')
    if (s.key) hint.append(Object.assign(document.createElement('kbd'), { textContent: keyOf(s.key).replace(/arrowright/i, '→').replace(/arrowleft/i, '←') }))
    else if (s.id === 'build') hint.append(Object.assign(document.createElement('code'), { textContent: 'config.toml' }))

    const stageBox = Object.assign(document.createElement('div'), { className: 't-stage' })
    stageBox.append(stage)
    const row = Object.assign(document.createElement('div'), { className: 't-actions' })
    row.append(press, hint)
    sec.append(h, lede, stageBox, row)
    return sec
  })

  return {
    sections,
    show(n) {
      stop()
      scenes.forEach((x) => x.reset())
      const now = scenes[n - 1]
      if (!now || calm()) return
      beat = window.setInterval(() => now.stage.toggleAttribute('data-after'), 1900)
    },
  }
}
