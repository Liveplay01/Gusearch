// How the library sorts its entries: by one question, "what does it do?". Five categories, every entry in exactly one. Pure.
import type { BlockInfo } from '../shared/types.ts'

export type Cat = 'buttons' | 'areas' | 'widgets' | 'links' | 'looks'
export const CATS: readonly { id: Cat; name: string; rule: string }[] = [
  { id: 'buttons', name: 'Knöpfe', rule: 'klicken, etwas passiert' },
  { id: 'areas', name: 'Bereiche', rule: 'Teile des Fensters' },
  { id: 'widgets', name: 'Widgets', rule: 'zeigen dir etwas' },
  { id: 'links', name: 'Links', rule: 'öffnen eine Website' },
  { id: 'looks', name: 'Aussehen', rule: 'ändern, wie es aussieht' },
]

export type Entry = { b: BlockInfo; cat: Cat; name: string; sample: string }
export type Section = { id: Cat; name: string; rule: string; groups: { name: string; items: Entry[] }[] }

// [group, [id, short name]]: the category already says "button", so the names drop it. Table order is list order.
type Table = [string, [string, string?][]][]
const TABLES: Record<Cat, Table> = {
  buttons: [
    ['Blättern', [['ui-back'], ['ui-forward'], ['ui-reload']]],
    ['Diese Seite', [['find-button', 'Suchen'], ['reader-button', 'Lesemodus'], ['ui-bookmark', 'Lesezeichen'], ['copy-url-button', 'Link kopieren'],
      ['zoom-in-button', 'Größer'], ['zoom-out-button', 'Kleiner'], ['zoom-reset-button', '100 %'], ['print-button', 'Drucken'], ['split-button', 'Geteilt'],
      ['pip-button', 'Bild-in-Bild'], ['hide-element-button', 'Verbergen'], ['reset-hidden-button', 'Alles zeigen']]],
    ['Tabs & Spaces', [['new-tab-button', 'Neuer Tab'], ['reopen-button', 'Tab zurück'], ['pin-button', 'Anpinnen'], ['private-button', 'Privater Tab'],
      ['prev-space-button', 'Space davor'], ['next-space-button', 'Space danach'], ['sidebar-button', 'Seitenleiste'], ['ui-sidebar-toggle', 'Leiste zurückholen']]],
    ['Notizen & Schutz', [['ui-notes'], ['ui-new-note'], ['vpn-button', 'VPN'], ['clear-history-button', 'Verlauf löschen']]],
    ['Gusearch selbst', [['ui-menu'], ['ui-downloads'], ['ui-settings', 'Einstellungen'], ['settings-button', 'Einstellungen-Knopf'], ['command-bar-button', 'Befehle'],
      ['layout-button', 'Layout'], ['import-button', 'Importieren'], ['config-button', 'Konfig-Datei'], ['profile-button', 'Profilordner']]],
  ],
  areas: [['', [['ui-address'], ['ui-tabs', 'Tab-Liste'], ['ui-pins', 'Pins'], ['ui-profile'], ['ui-spaces'], ['ui-status']]]],
  widgets: [
    ['Startseite oder Leiste', [['clock'], ['date'], ['greeting'], ['start-search', 'Suchfeld'], ['topbar-search', 'Suchfeld oben'], ['tab-count'], ['blocked-count'], ['note']]],
    ['Nur Startseite', [['widget-weather'], ['widget-calendar'], ['widget-todo'], ['widget-countdown'], ['widget-focus'], ['widget-readlater'],
      ['widget-snoozed'], ['widget-downloads'], ['widget-marks'], ['widget-screentime']]],
  ],
  links: [['', []]],
  looks: [
    ['Entweder oder', [['airy-tabs'], ['dense-tabs'], ['narrow-sidebar'], ['wide-sidebar'], ['mono-ui'], ['serif-ui']]],
    ['Frei kombinierbar', []],
  ],
}

// What a widget or a style would show, as an example.
const SAMPLES: Record<string, string> = {
  'clock': '09:41', 'date': 'Do, 17. Dezember', 'greeting': 'Guten Morgen', 'start-search': 'Suchen …', 'topbar-search': 'Suchen …', 'tab-count': '7 Tabs',
  'blocked-count': '14 blockiert', 'note': 'Milch kaufen', 'widget-weather': '4° · bewölkt', 'widget-calendar': 'Dezember 17', 'widget-todo': '1 von 3 erledigt',
  'widget-countdown': 'noch 7 Tage', 'widget-focus': '25:00', 'widget-readlater': '4 für später', 'widget-snoozed': '2 Tabs um 14:00',
  'widget-downloads': 'rechnung.pdf', 'widget-marks': '„less but …“', 'widget-screentime': '1 h 12 min',
  'airy-tabs': 'Tab   ·   Tab', 'dense-tabs': 'Tab·Tab·Tab', 'narrow-sidebar': '▏ Seite', 'wide-sidebar': '▍▍ Seite', 'mono-ui': 'Aa 123', 'serif-ui': 'Aa 123',
  'big-text': 'Aa', 'high-contrast': 'Aa', 'square-controls': '□ □ □', 'no-shadows': 'flach', 'no-motion': 'sofort da', 'accent-tabs': 'aktiver Tab',
  'tab-titles-bold': 'Titel', 'hide-new-tab-row': 'Zeile weg', 'quiet-footer': 'unten ruhig', 'hide-title-start': 'nur Suche',
}

// Two entries of a pair undo each other: switching one on switches the other off.
const PAIRS = [['airy-tabs', 'dense-tabs'], ['narrow-sidebar', 'wide-sidebar'], ['mono-ui', 'serif-ui']]
export const partnersOf = (id: string): string[] => PAIRS.filter((p) => p.includes(id)).flat().filter((x) => x !== id)

// Entries that do what another one does. They are listed only while they differ from how Gusearch ships, so nobody loses one:
// the duplicates while switched on, the automatic sidebar button while taken away.
const isSpare = (b: BlockInfo): boolean => b.id === 'ui-sidebar-toggle' ? b.enabled : (b.id === 'settings-button' || b.id === 'topbar-search') && !b.enabled

const AREA_IDS = new Set(TABLES.areas[0]![1].map(([id]) => id))
const catOf = (b: BlockInfo): Cat => {
  if (b.type === 'part') return AREA_IDS.has(b.id) ? 'areas' : 'buttons'
  if (b.type === 'link') return 'links'
  if (b.type === 'style') return 'looks'
  if (b.type === 'command' || b.type === 'extension' || !b.type) return 'buttons' // no type: a file with an error
  return 'widgets'
}

const DEFAULT_CATEGORIES = new Set(['Knöpfe', 'Verknüpfungen', 'Stil', 'Widgets', 'Info', ''])
/** The group of an entry no table knows: extensions, the user's own files, and whatever ships later. */
const otherGroup = (b: BlockInfo, cat: Cat): string =>
  b.type === 'extension' ? 'Erweiterungen' : !b.builtin ? (DEFAULT_CATEGORIES.has(b.category) ? 'Eigene' : b.category) : cat === 'looks' ? 'Frei kombinierbar' : ''

export function libraryOf(list: readonly BlockInfo[]): Section[] {
  const listed = list.filter((b) => !isSpare(b))
  return CATS.map((c) => {
    const table = TABLES[c.id]
    const known = new Set(table.flatMap(([, ids]) => ids.map(([id]) => id)))
    const entry = (b: BlockInfo, name?: string): Entry => ({ b, cat: c.id, name: name ?? (b.builtin && c.id === 'links' ? b.name.replace(/^Start: /, '') : b.name), sample: SAMPLES[b.id] ?? '' })
    const groups = new Map<string, Entry[]>(table.map(([g]) => [g, []]))
    for (const [g, ids] of table) for (const [id, name] of ids) {
      const b = listed.find((x) => x.id === id && catOf(x) === c.id)
      if (b) groups.get(g)!.push(entry(b, name))
    }
    for (const b of listed.filter((x) => catOf(x) === c.id && !known.has(x.id)).sort((x, y) => x.name.localeCompare(y.name, 'de'))) {
      const g = otherGroup(b, c.id)
      groups.set(g, [...(groups.get(g) ?? []), entry(b)])
    }
    return { ...c, groups: [...groups].filter(([, items]) => items.length).map(([name, items]) => ({ name, items })) }
  })
}
