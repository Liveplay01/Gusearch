// The command palette: type ">" in the command bar. Pure.
import { ACTIONS, ACTION_LABELS, type ActionName } from './actions.ts'
import { foldIncludes, words } from './fold.ts'

export type Command = { id: string; label: string; action?: ActionName }

export const EXTRA_COMMANDS: Command[] = [
  { id: 'show_welcome', label: 'Intro: Rundgang, Import und Look' },
  { id: 'import_bookmarks', label: 'Lesezeichen importieren …' },
  { id: 'import_cookies_firefox', label: 'Cookies aus Firefox oder Zen importieren (angemeldet bleiben)' },
  { id: 'import_cookies_extension', label: 'Cookies aus Chrome, Edge oder Brave holen (angemeldet bleiben)' },
  { id: 'import_cookies', label: 'Cookies aus Datei importieren …' },
  { id: 'export_cookies', label: 'Cookies exportieren …' },
  { id: 'import_passwords', label: 'Passwörter aus CSV-Datei importieren …' },
  { id: 'import_extensions', label: 'Erweiterungen aus anderem Browser übernehmen …' },
  { id: 'import_arc', label: 'Aus Arc importieren (Spaces, Pins, offene Tabs)' },
  { id: 'export_tabs', label: 'Offene Tabs exportieren …' },
  { id: 'open_config', label: 'config.toml öffnen' },
  { id: 'open_profile', label: 'Profilordner öffnen' },
  { id: 'switch_profile', label: 'Profil wechseln …' },
  { id: 'manage_profiles', label: 'Profile verwalten …' },
  { id: 'about', label: 'Über Gusearch, Updates und Standardbrowser' },
  { id: 'clear_history', label: 'Verlauf löschen' },
  { id: 'clear_data', label: 'Cookies und Cache löschen' },
  { id: 'video_note', label: 'Notiz an der Videostelle' },
  { id: 'open_source', label: 'Herkunft der Datei öffnen (Download, Bildschirmfoto)' },
  { id: 'duplicate_tab', label: 'Tab duplizieren' },
  { id: 'close_others', label: 'Andere Tabs schließen' },
  { id: 'mute_tab', label: 'Tab stumm schalten oder Ton an' },
  { id: 'hide_element', label: 'Element auf dieser Seite verbergen' },
  { id: 'reset_hidden', label: 'Verborgene Elemente dieser Seite zurücksetzen' },
  { id: 'copy_markdown', label: 'Adresse als Markdown-Link kopieren' },
  { id: 'qr_code', label: 'QR-Code für diese Seite' },
  { id: 'phone', label: 'Handy verbinden (Tabs und Lesezeichen am Handy, Links an den PC)' },
  { id: 'edit_layout', label: 'Layout anpassen (Module verschieben)' },
  { id: 'reader', label: 'Lesemodus ein/aus' },
  { id: 'split', label: 'Geteilte Ansicht ein/aus' },
  { id: 'pin_split', label: 'Geteilte Ansicht als einen Pin speichern' },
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
  { id: 'view_phone', label: 'Responsive Ansicht: Handy (390 × 844)' },
  { id: 'view_tablet', label: 'Responsive Ansicht: Tablet (820 × 1180)' },
  { id: 'view_reset', label: 'Responsive Ansicht beenden' },
  { id: 'export_bookmarks', label: 'Lesezeichen exportieren …' },
  { id: 'add_keyword', label: 'Diese Website als Suchkürzel hinzufügen (z. B. „yt Katzen“)' },
  { id: 'export_collected', label: 'Gesammelt exportieren (Markierungen, Notizen, Leseliste als Markdown)' },
  { id: 'export_history', label: 'Verlauf exportieren …' },
  { id: 'rename_tab', label: 'Tab umbenennen' },
  { id: 'group_tab', label: 'Tab gruppieren oder aus Gruppe lösen' },
  { id: 'export_look', label: 'Design exportieren (Aussehen, Theme, CSS, Bausteine als eine Datei)' },
  { id: 'import_look', label: 'Design importieren …' },
  { id: 'summarize', label: 'Seite zusammenfassen (eigener KI-Dienst, nur wenn eingeschaltet)' },
  { id: 'focus_timer', label: 'Fokus-Timer: ablenkende Websites sperren und nur die Seite zeigen' },
  { id: 'tidy', label: 'Aufräumen: doppelte, leere und lange nicht angesehene Tabs' },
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
  { id: 'tabs_loud', label: 'Tabs mit Ton finden' },
  { id: 'tabs_asleep', label: 'Schlafende Tabs anzeigen' },
  { id: 'tabs_dupes', label: 'Doppelte Tabs finden' },
  { id: 'history_hour', label: 'Verlauf der letzten Stunde löschen' },
  { id: 'history_today', label: 'Verlauf von heute löschen' },
  { id: 'history_site', label: 'Verlauf dieser Website löschen' },
  { id: 'bookmark_all', label: 'Alle Tabs dieses Spaces als Lesezeichen' },
  { id: 'mute_all', label: 'Alle Tabs stummschalten' },
  { id: 'snooze_hour', label: 'Tab zurückstellen: in einer Stunde' },
  { id: 'snooze_evening', label: 'Tab zurückstellen: heute Abend' },
  { id: 'snooze_tomorrow', label: 'Tab zurückstellen: morgen früh' },
  { id: 'snooze_weekend', label: 'Tab zurückstellen: am Wochenende' },
  { id: 'snooze_week', label: 'Tab zurückstellen: nächste Woche' },
  { id: 'snooze_list', label: 'Zurückgestellte Tabs anzeigen' },
  { id: 'screen_time', label: 'Bildschirmzeit anzeigen (heute, lokal)' },
  { id: 'check_update', label: 'Nach Updates suchen' },
  { id: 'performance', label: 'Performance: was braucht gerade Leistung?' },
  { id: 'today', label: 'Heute: wo du warst, was du behalten und losgelassen hast' },
  { id: 'intent_start', label: 'Vorhaben beginnen (oder „wozu: …“ in die Adressleiste)' },
  { id: 'intent_done', label: 'Vorhaben fertig: Tabs als Paket ablegen und schließen' },
  { id: 'shrink', label: 'Unbenutzte Knöpfe suchen und ausblenden' },
]

export const ALL_COMMANDS: Command[] = [
  ...(Object.keys(ACTIONS) as ActionName[]).map((a) => ({ id: a, label: ACTION_LABELS[a], action: a })),
  ...EXTRA_COMMANDS,
]

// Other names people look for: English terms and the word they have in mind. Matched like the label, never shown.
const ALIASES: Record<string, string> = {
  privater: 'Privates', inkognito: 'Privates', incognito: 'Privates', tidy: 'Aufräumen', cleanup: 'Aufräumen', clean: 'Aufräumen', duplicate: 'duplizieren Doppelte', dark: 'Dunkle Seite erzwingen', night: 'Dunkle Seite erzwingen', reader: 'Lesemodus', zen: 'Fokus',
  focus: 'Fokus-Timer', timer: 'Fokus-Timer', pomodoro: 'Fokus-Timer', vpn: 'VPN', translate: 'übersetzen', print: 'drucken PDF', pdf: 'PDF', screenshot: 'Bild speichern Screenshot', password: 'Passwort',
  bookmark: 'Lesezeichen', bookmarks: 'Lesezeichen', history: 'Verlauf', cookies: 'Cookies Daten löschen', cache: 'Cache löschen', default: 'Standardbrowser', update: 'Updates', session: 'Sitzung', sleep: 'schlafen',
  mute: 'stumm', snooze: 'zurückstellen Tab', later: 'zurückstellen', remind: 'zurückstellen', time: 'Bildschirmzeit', usage: 'Bildschirmzeit', screentime: 'Bildschirmzeit', split: 'Geteilte Ansicht', pip: 'Video schwebend', zoom: 'Zoom Vergrößern', copy: 'kopieren', link: 'Adresse Link', url: 'Adresse', qr: 'QR-Code', mobil: 'Handy', smartphone: 'Handy', iphone: 'Handy', android: 'Handy', phone: 'Handy',
}
const hit = (label: string, w: string): boolean => foldIncludes(label, w) || (Object.hasOwn(ALIASES, w) ? ALIASES[w]! : '').split(' ').some((a) => a !== '' && foldIncludes(label, a))

export function findCommands(query: string): Command[] {
  const ws = words(query)
  if (!ws.length) return ALL_COMMANDS.slice(0, 12)
  const scored: { c: Command; s: number }[] = []
  for (const c of ALL_COMMANDS) {
    if (!ws.every((w) => hit(c.label, w))) continue
    const label = c.label.toLowerCase()
    // starts with the query > a word starts with it > somewhere inside; a plain action beats an extra on ties (it has a shortcut)
    const s = (label.startsWith(ws[0]!) ? 0 : label.split(/[\s(„]+/).some((w) => w.startsWith(ws[0]!)) ? 1 : 2) * 2 + (c.action ? 0 : 1)
    scored.push({ c, s })
  }
  return scored.sort((a, b) => a.s - b.s).slice(0, 12).map((x) => x.c)
}
