// The command palette: type ">" in the command bar. Pure.
import { ACTIONS, ACTION_LABELS, type ActionName } from './actions.ts'

export type Command = { id: string; label: string; action?: ActionName }

export const EXTRA_COMMANDS: Command[] = [
  { id: 'show_welcome', label: 'Willkommen: Import, Look und Tipps' },
  { id: 'import_bookmarks', label: 'Lesezeichen importieren …' },
  { id: 'open_config', label: 'config.toml öffnen' },
  { id: 'open_profile', label: 'Profilordner öffnen' },
  { id: 'switch_profile', label: 'Profil wechseln …' },
  { id: 'manage_profiles', label: 'Profile verwalten …' },
  { id: 'about', label: 'Über Gusearch, Updates und Standardbrowser' },
  { id: 'clear_history', label: 'Verlauf löschen' },
  { id: 'clear_data', label: 'Cookies und Cache löschen' },
  { id: 'duplicate_tab', label: 'Tab duplizieren' },
  { id: 'close_others', label: 'Andere Tabs schließen' },
  { id: 'mute_tab', label: 'Tab stumm schalten oder Ton an' },
  { id: 'hide_element', label: 'Element auf dieser Seite verbergen' },
  { id: 'reset_hidden', label: 'Verborgene Elemente dieser Seite zurücksetzen' },
  { id: 'copy_url', label: 'Adresse kopieren' },
  { id: 'copy_markdown', label: 'Adresse als Markdown-Link kopieren' },
  { id: 'qr_code', label: 'QR-Code für diese Seite' },
  { id: 'edit_layout', label: 'Layout anpassen (Module verschieben)' },
  { id: 'reader', label: 'Lesemodus ein/aus' },
  { id: 'split', label: 'Geteilte Ansicht ein/aus' },
  { id: 'swap_split', label: 'Geteilte Ansicht tauschen' },
  { id: 'pip', label: 'Video schwebend anzeigen' },
  { id: 'toggle_fast', label: 'Schnellmodus ein/aus (keine Animationen)' },
  { id: 'toggle_vpn', label: 'VPN ein/aus (Tor, nur dieser Browser)' },
  { id: 'toggle_liquid', label: 'Flüssige Bewegung ein/aus' },
  { id: 'clear_site', label: 'Daten dieser Website löschen und neu laden' },
  { id: 'dusk', label: 'Dunkle Seite erzwingen ein/aus (für diese Website)' },
  { id: 'screenshot', label: 'Seite als Bild speichern' },
  { id: 'screenshot_full', label: 'Ganze Seite als Bild speichern' },
  { id: 'screenshot_region', label: 'Ausschnitt der Seite als Bild speichern' },
  { id: 'save_pdf', label: 'Seite als PDF speichern' },
  { id: 'export_bookmarks', label: 'Lesezeichen exportieren …' },
  { id: 'export_history', label: 'Verlauf exportieren …' },
  { id: 'rename_tab', label: 'Tab umbenennen' },
  { id: 'group_tab', label: 'Tab gruppieren oder aus Gruppe lösen' },
  { id: 'close_duplicates', label: 'Doppelte Tabs schließen' },
  { id: 'sleep_others', label: 'Andere Tabs schlafen legen' },
  { id: 'save_snapshot', label: 'Offene Tabs als Sitzung speichern' },
  { id: 'site_info', label: 'Website-Info & Datenschutz' },
  { id: 'default_browser', label: 'Als Standardbrowser festlegen …' },
  { id: 'always_on_top', label: 'Fenster immer im Vordergrund ein/aus' },
  { id: 'site_root', label: 'Zur Startseite dieser Website' },
  { id: 'page_next', label: 'Nächste Seite (Zahl in der Adresse + 1)' },
  { id: 'page_prev', label: 'Vorherige Seite (Zahl in der Adresse − 1)' },
  { id: 'copy_tab_urls', label: 'Adressen aller Tabs dieses Spaces kopieren' },
  { id: 'open_clipboard_urls', label: 'Links aus der Zwischenablage öffnen' },
  { id: 'read_aloud', label: 'Seite vorlesen ein/aus' },
  { id: 'translate', label: 'Seite übersetzen' },
  { id: 'archive', label: 'Archivierte Version dieser Seite (Wayback Machine)' },
  { id: 'read_later', label: 'Zur Leseliste hinzufügen' },
  { id: 'read_list', label: 'Leseliste anzeigen' },
  { id: 'memory', label: 'Speicherverbrauch der Tabs anzeigen' },
  { id: 'history_hour', label: 'Verlauf der letzten Stunde löschen' },
  { id: 'history_today', label: 'Verlauf von heute löschen' },
  { id: 'history_site', label: 'Verlauf dieser Website löschen' },
  { id: 'bookmark_all', label: 'Alle Tabs dieses Spaces als Lesezeichen' },
  { id: 'mute_all', label: 'Alle Tabs stummschalten' },
  { id: 'check_update', label: 'Nach Updates suchen' },
]

export const ALL_COMMANDS: Command[] = [
  ...(Object.keys(ACTIONS) as ActionName[]).map((a) => ({ id: a, label: ACTION_LABELS[a], action: a })),
  ...EXTRA_COMMANDS,
]

export function findCommands(query: string): Command[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return ALL_COMMANDS.filter((c) => words.every((w) => c.label.toLowerCase().includes(w))).slice(0, 12)
}
