// Questions from main (see askBox in main/menus.ts), drawn as a modal <dialog>: focus trap and Esc come with the element.
import { translateCurrent } from './i18n.ts'

type Gus = { invoke: <T = unknown>(ch: string, ...a: unknown[]) => Promise<T>; on: (ch: string, cb: (p: never) => void) => () => void }
type Question = { id: number; message: string; detail: string; buttons: string[]; defaultId: number; cancelId: number }

export function mountAsk(gus: Gus): void {
  gus.on('ask:show', ((q: Question) => {
    const box = document.createElement('dialog')
    box.className = 'ask'
    const title = Object.assign(document.createElement('h2'), { id: `ask-${q.id}`, textContent: translateCurrent(q.message) })
    box.setAttribute('aria-labelledby', title.id)
    box.append(title)
    if (q.detail) box.append(Object.assign(document.createElement('p'), { textContent: translateCurrent(q.detail) }))
    const answer = (response: number): void => { box.close(); box.remove(); void gus.invoke('ask:pick', q.id, response) }
    // The action is the first button that is not "cancel"; it sits at the right end, cancel next to it.
    const primary = q.buttons.findIndex((_, i) => i !== q.cancelId)
    const rank = (i: number): number => (i === primary ? 2 : i === q.cancelId ? 1 : 0)
    const row = Object.assign(document.createElement('div'), { className: 'ask-actions' })
    for (const i of q.buttons.map((_, i) => i).sort((a, b) => rank(a) - rank(b))) {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: i === primary ? 'ghost solid' : 'ghost', textContent: translateCurrent(q.buttons[i]!), autofocus: i === q.defaultId })
      b.addEventListener('click', () => answer(i))
      row.append(b)
    }
    box.append(row)
    box.addEventListener('cancel', (e) => { e.preventDefault(); answer(q.cancelId) })
    box.addEventListener('keydown', (e) => e.stopPropagation()) // the shell's own shortcuts stay out of an open question
    document.body.append(box)
    box.showModal()
  }) as (p: never) => void)
}
