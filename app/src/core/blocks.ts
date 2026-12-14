// UI building blocks ("Bausteine"): small declarative widgets users can write as TOML files. No scripts, no HTML. Pure.
import { parse } from 'smol-toml'
import { ALL_COMMANDS } from './commands.ts'
import { WIDGETS, widgetKind } from './widgets.ts'

export const SLOTS = ['sidebar', 'topbar', 'bottombar', 'sidetop', 'start'] as const
// link/command are buttons, text is a label, style is CSS only. clock, date, tabcount, blocked, greeting show live values; search is an inline search field; note is a small notepad.
export const TYPES = ['link', 'command', 'text', 'style', 'clock', 'date', 'tabcount', 'blocked', 'greeting', 'search', 'note', 'widget'] as const
const NEEDS_LABEL = ['link', 'command', 'text']
export const ICONS = ['plus', 'search', 'panel', 'book', 'split', 'lock', 'go', 'cmd', 'star', 'gear', 'moon', 'sound', 'reload', 'more',
  'sleep', 'private', 'eye-off', 'key', 'trash', 'print', 'user', 'reader', 'archive', 'download', 'globe', 'copy', 'pip', 'undo', 'zoom-in', 'zoom-out', 'zoom-reset', 'layout', 'spaces', 'home', 'keyboard', 'sync', 'code', 'sliders', 'bookmark', 'sun', 'folder', 'shield', 'note', 'tabs', 'calendar', 'clock', 'image', 'puzzle', 'pin', 'info', 'qr'] as const

export type Block = {
  id: string
  name: string
  description: string
  slot: (typeof SLOTS)[number]
  type: (typeof TYPES)[number]
  label: string
  category: string
  icon: string
  url: string
  command: string
  css: string
}
export type BlockResult = { block: Block; error?: undefined } | { block?: undefined; error: string }

export const defaultCategory = (type: string): string => (type === 'command' ? 'Knöpfe' : type === 'link' ? 'Verknüpfungen' : type === 'style' ? 'Stil' : type === 'widget' ? 'Widgets' : 'Info')
export const validId = (id: string): boolean => /^[a-z0-9][a-z0-9-]{0,39}$/.test(id)

// Mod CSS runs with the shell's rights: it may not pull in anything from the network.
export function safeCss(css: string): boolean {
  return css.length <= 4000 && !/@import/i.test(css) && !/url\(\s*['"]?(?!data:)/i.test(css) && !/expression\(|javascript:/i.test(css)
}

export function parseBlock(id: string, text: string): BlockResult {
  if (!validId(id)) return { error: 'Dateiname: nur a–z, 0–9 und Bindestrich' }
  let t: Record<string, unknown>
  try { t = parse(text) } catch (e) { return { error: `TOML: ${e instanceof Error ? e.message.split('\n')[0] : 'Syntaxfehler'}` } }
  const s = (k: string, max: number): string => (typeof t[k] === 'string' ? (t[k] as string).trim().slice(0, max) : '')
  const slot = s('slot', 20) as Block['slot']
  const type = s('type', 20) as Block['type']
  if (!SLOTS.includes(slot)) return { error: `slot muss ${SLOTS.join(', ')} sein` }
  if (!TYPES.includes(type)) return { error: `type muss ${TYPES.join(', ')} sein` }
  const label = s('label', 40)
  if (!label && NEEDS_LABEL.includes(type)) return { error: 'label fehlt' }
  if (type === 'style' && !(typeof t.css === 'string' && t.css.trim())) return { error: 'type style braucht css' }
  const icon = s('icon', 20)
  if (icon && !ICONS.includes(icon as never)) return { error: `icon muss eines von ${ICONS.join(', ')} sein` }
  let url = ''
  let command = ''
  if (type === 'link') {
    url = s('url', 2000)
    try { if (!/^https?:$/.test(new URL(url).protocol)) throw new Error() } catch { return { error: 'url muss mit http:// oder https:// beginnen' } }
  } else if (type === 'command') {
    command = s('command', 40)
    if (!ALL_COMMANDS.some((c) => c.id === command)) return { error: `command „${command}“ ist unbekannt` }
  }
  if (type === 'widget' && !widgetKind(id)) return { error: `Ein Widget heißt wie seine Art: widget-${WIDGETS.join(', widget-')}` }
  const css = typeof t.css === 'string' ? t.css : ''
  if (css && !safeCss(css)) return { error: 'css: höchstens 4000 Zeichen, kein @import, kein url() außer data:' }
  return { block: { id, name: s('name', 40) || id, description: s('description', 120), slot: type === 'widget' ? 'start' : slot, type, label, category: s('category', 20) || defaultCategory(type), icon, url, command, css } }
}

export const TEMPLATE = (name: string): string => `# Ein Baustein. Speichern genügt, er erscheint sofort in Einstellungen > Bibliothek.
name = "${name.replace(/["\\\n]/g, '')}"
description = "Was der Baustein tut"
slot = "sidebar"        # sidebar | sidetop | topbar | bottombar | start
type = "link"           # link | command | text | style | clock | date | tabcount | blocked | greeting | search | note
label = "Beispiel"
icon = "go"             # optional: ${ICONS.join(' | ')}
url = "https://example.org"   # nur bei type = "link"
# category = "Meine"  # optional: Gruppe in der Bibliothek
# command = "reader"    # nur bei type = "command": eine Aktion oder ein Befehl aus der Palette (Strg+L, dann >)

# Optional: eigenes CSS für diesen Baustein (kein @import, kein url() außer data:)
css = """
[data-block="${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'baustein'}"] { }
"""
`

// Layout mode: where the user dropped a block. Slot and position per id, stored next to the on/off switches.
export type Placement = Record<string, { slot: Block['slot']; order: number }>
export function parsePlacement(v: unknown): Placement {
  const out: Placement = {}
  if (!v || typeof v !== 'object') return out
  for (const [id, p] of Object.entries(v as Record<string, unknown>)) {
    const q = p as { slot?: unknown; order?: unknown }
    if (validId(id) && SLOTS.includes(q?.slot as never) && typeof q.order === 'number' && Number.isFinite(q.order)) out[id] = { slot: q.slot as Block['slot'], order: q.order }
  }
  return out
}
/** `shown` = the visible blocks in their current order. Returns the new placement for every block that is now in `slot`. */
export function placeBlock(shown: { id: string; slot: Block['slot'] }[], id: string, slot: Block['slot'], index: number): Placement {
  const target = shown.filter((b) => b.slot === slot && b.id !== id).map((b) => b.id)
  target.splice(Math.max(0, Math.min(index, target.length)), 0, id)
  return Object.fromEntries(target.map((x, i) => [x, { slot, order: i }]))
}
