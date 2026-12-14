// Which sections the page's right-click menu shows. Pure: tabs.ts turns the names into menu items.
// Rule: the more specific the thing under the pointer, the shorter the menu. A link, picture or selection
// gets its own entries first and the generic page entries move into one submenu ("Seite").
import { evaluateCommandBar } from './calc.ts'

export type MenuTarget = {
  link: boolean
  image: boolean
  media: 'video' | 'audio' | null
  selection: string
  editable: boolean
  misspelled: boolean
  inFrame: boolean // the click landed in an embedded frame, not the top page
  page: boolean // the tab shows a web page (http/https), not about:blank or an internal screen
  password: boolean // a password field: never offer to search or calculate what is selected
}

export type Section = 'spelling' | 'edit' | 'selection' | 'link' | 'image' | 'media' | 'frame' | 'nav' | 'page' | 'page-more' | 'inspect'

export type MenuPlan = {
  sections: Section[] // top level, in order
  pageInSubmenu: boolean // 'nav', 'page' and 'page-more' are folded into one "Seite" submenu
}

/** What the right-click menu shows for this target. */
export function planMenu(t: MenuTarget): MenuPlan {
  const sections: Section[] = []
  if (t.misspelled) sections.push('spelling')
  if (t.editable) sections.push('edit')
  else if (t.selection.trim() && !t.password) sections.push('selection')
  if (t.link) sections.push('link')
  if (t.image) sections.push('image')
  if (t.media) sections.push('media')
  if (t.inFrame && t.page) sections.push('frame')
  const specific = sections.length > 0
  sections.push('nav', 'page')
  if (t.page) sections.push('page-more')
  sections.push('inspect')
  return { sections, pageInSubmenu: specific }
}

/** A selection that is worth a calculation entry: "= 42" next to "Kopieren". Null for plain text. */
export function selectionResult(sel: string): string | null {
  const s = sel.trim()
  if (!s || s.length > 80 || /\s{3,}/.test(s)) return null
  const r = evaluateCommandBar(s)
  return r ? r.value : null
}

/** What kind of thing the selection looks like, for an entry that fits it. */
export function selectionKind(sel: string): 'url' | 'email' | 'phone' | 'text' {
  const s = sel.trim()
  if (/^https?:\/\/\S+$/i.test(s)) return 'url'
  if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(s)) return 'email'
  if (/^\+?[\d\s()/-]{6,20}$/.test(s) && s.replace(/\D/g, '').length >= 6) return 'phone'
  return 'text'
}
