// Layout parts ("Elemente"): the built-in controls of the shell that the user can move between bars or hide.
// Pure data. UI and main both read it; the DOM element of a part is found by `el`.
export const ZONES = ['topbar', 'bottombar', 'sidebar', 'sidetop', 'start'] as const
export type Zone = (typeof ZONES)[number]
// sidetop is the strip at the top of the sidebar: whatever sits there folds away with the sidebar.
export const ZONE_LABELS: Record<Zone, string> = { topbar: 'Leiste oben', bottombar: 'Leiste unten', sidebar: 'Seitenleiste', sidetop: 'Seitenleiste oben', start: 'Startseite' }

export type PartDef = {
  id: string
  name: string
  description: string
  el: string // id of the element in index.html
  icon: string // symbol in the sprite (i-<icon>), shown in the library
  slot: Zone // default zone
  order: number // default position; user blocks start at 1000
  slots: readonly Zone[] // zones it may live in
  inline: boolean // a small control: in the sidebar, runs of these share one row
  locked?: boolean // cannot be hidden, only moved: find-in-page, permission prompts and the command bar anchor to it
  off?: boolean // not shown until the user adds it; the menu and shortcuts still reach what it does
}

const WIDE = ['topbar', 'bottombar', 'sidebar'] as const // room for something wide, like the address bar
const BARS = ['topbar', 'bottombar', 'sidebar', 'sidetop'] as const // small controls fit everywhere, also in the strip on top of the sidebar
const FLAT = ['topbar', 'bottombar'] as const // bars only; the sidebar toggle must not live in the thing it opens
const SIDE = ['sidebar'] as const

export const PARTS: readonly PartDef[] = [
  { id: 'ui-sidebar-toggle', icon: 'panel', name: 'Seitenleiste-Knopf', description: 'Zeigt die Seitenleiste wieder, wenn sie ausgeblendet ist', el: 'btn-sidebar-open', slot: 'topbar', order: 0, slots: FLAT, inline: true },
  { id: 'ui-back', icon: 'back', name: 'Zurück', description: 'Eine Seite zurück', el: 'btn-back', slot: 'topbar', order: 10, slots: BARS, inline: true },
  { id: 'ui-forward', icon: 'fwd', name: 'Vor', description: 'Eine Seite vor', el: 'btn-fwd', slot: 'topbar', order: 20, slots: BARS, inline: true },
  { id: 'ui-reload', icon: 'reload', name: 'Neu laden', description: 'Seite neu laden oder Laden abbrechen', el: 'btn-reload', slot: 'topbar', order: 30, slots: BARS, inline: true },
  { id: 'ui-address', icon: 'search', name: 'Adressleiste', description: 'Adresse und Suche, Suche auf der Seite, Berechtigungen. Lässt sich verschieben, nicht ausblenden', el: 'site', slot: 'topbar', order: 40, slots: WIDE, inline: false, locked: true },
  { id: 'ui-notes', icon: 'note', name: 'Notizen', description: 'Notizen zur Seite und Markierungen öffnen', el: 'btn-notes', slot: 'topbar', order: 1550, slots: BARS, inline: true, off: true },
  { id: 'ui-bookmark', icon: 'star', name: 'Lesezeichen-Stern', description: 'Aktuelle Seite als Lesezeichen speichern', el: 'btn-star', slot: 'topbar', order: 1600, slots: BARS, inline: true },
  { id: 'ui-downloads', icon: 'download', name: 'Download-Knopf', description: 'Erscheint, sobald etwas lädt, ein Ring zeigt den Fortschritt', el: 'btn-downloads', slot: 'topbar', order: 1650, slots: BARS, inline: true },
  { id: 'ui-menu', icon: 'more', name: 'Menü', description: 'Das Drei-Punkte-Menü: neuer Tab, Verlauf, Zoom, Drucken, Einstellungen', el: 'btn-menu', slot: 'topbar', order: 1700, slots: BARS, inline: true },
  { id: 'ui-spaces', icon: 'spaces', name: 'Space-Punkte', description: 'Umschalter zwischen den Spaces', el: 'spaces', slot: 'sidebar', order: 4990, slots: SIDE, inline: true },
  { id: 'ui-profile', icon: 'user', name: 'Space-Name', description: 'Aktueller Space und Wechsel ohne Neustart', el: 'profile-switch', slot: 'sidetop', order: -10, slots: ['sidebar', 'sidetop'], inline: false },
  { id: 'ui-pins', icon: 'pin', name: 'Angepinnte Seiten', description: 'Das Raster der Pins', el: 'pins', slot: 'sidebar', order: 10, slots: SIDE, inline: false },
  { id: 'ui-tabs', icon: 'tabs', name: 'Tabs', description: 'Liste der offenen Tabs mit „Neuer Tab“', el: 'tabs', slot: 'sidebar', order: 20, slots: SIDE, inline: false },
  { id: 'ui-new-note', icon: 'note', name: 'Neue Notiz', description: 'Ein leeres Blatt in einem Note-Tab öffnen', el: 'btn-new-note', slot: 'sidebar', order: 5050, slots: BARS, inline: true, off: true },
  { id: 'ui-status', icon: 'info', name: 'Abstand', description: 'Schiebt die Knöpfe daneben nach rechts', el: 'stat', slot: 'sidebar', order: 5000, slots: SIDE, inline: true },
  { id: 'ui-settings', icon: 'gear', name: 'Einstellungen-Knopf', description: 'Öffnet die Einstellungen (auch mit dem Tastenkürzel)', el: 'btn-settings', slot: 'sidebar', order: 5100, slots: BARS, inline: true },
]

const byId = new Map(PARTS.map((p) => [p.id, p]))
export const partById = (id: string): PartDef | undefined => byId.get(id)
export const isPart = (id: string): boolean => byId.has(id)

/** May `id` (a part or a block) live in `zone`? Blocks may go anywhere. */
export const allowedIn = (id: string, zone: string): boolean => {
  if (!(ZONES as readonly string[]).includes(zone)) return false
  if (id.startsWith('ext-')) return zone !== 'start' // an extension's button belongs in a bar
  if (id.startsWith('widget-')) return zone === 'start' // a widget needs the room of the start page
  const p = byId.get(id)
  return p ? p.slots.includes(zone as Zone) : true
}
