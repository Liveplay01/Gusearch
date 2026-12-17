// What the library shows about an entry: which little scene plays, where the thing sits and what it does in plain words. Pure.
import { partById } from './layout.ts'
import type { BlockInfo } from '../shared/types.ts'

export const SCENES = ['press', 'back', 'forward', 'reload', 'address', 'sidebar', 'spaces', 'tabadd', 'tabrestore', 'pin', 'split', 'pip', 'reader', 'find',
  'zoomin', 'zoomout', 'zoomreset', 'panel', 'toast', 'hide', 'unhide', 'site', 'value', 'type', 'write', 'star', 'style', 'widget'] as const
export type Scene = (typeof SCENES)[number]
/** Which element of the mini browser is marked. */
export type At = 'sidebtn' | 'back' | 'fwd' | 'reload' | 'address' | 'notes' | 'star' | 'menu' | 'spaces' | 'profile' | 'pins' | 'tabs' | 'newnote' | 'stretch' | 'settings' | 'bar' | 'side' | 'start'
export type PreviewInput = Pick<BlockInfo, 'id' | 'type' | 'command' | 'slot' | 'description'>

const PART_AT: Record<string, [At, Scene]> = {
  'ui-sidebar-toggle': ['sidebtn', 'sidebar'], 'ui-back': ['back', 'back'], 'ui-forward': ['fwd', 'forward'], 'ui-reload': ['reload', 'reload'], 'ui-address': ['address', 'address'],
  'ui-notes': ['notes', 'panel'], 'ui-bookmark': ['star', 'star'], 'ui-menu': ['menu', 'panel'], 'ui-downloads': ['menu', 'panel'], 'ui-spaces': ['spaces', 'spaces'], 'ui-profile': ['profile', 'spaces'],
  'ui-pins': ['pins', 'pin'], 'ui-tabs': ['tabs', 'tabadd'], 'ui-new-note': ['newnote', 'panel'], 'ui-status': ['stretch', 'press'], 'ui-settings': ['settings', 'panel'],
}
const COMMAND_SCENE: Record<string, Scene> = {
  clear_history: 'toast', focus_bar: 'panel', open_config: 'panel', copy_url: 'toast', find: 'find', hide_element: 'hide', import_bookmarks: 'panel', edit_layout: 'panel',
  pin_tab: 'pin', pip: 'pip', next_space: 'spaces', prev_space: 'spaces', print: 'panel', private_tab: 'tabadd', open_profile: 'panel', reader: 'reader', reopen_tab: 'tabrestore',
  reset_hidden: 'unhide', settings: 'panel', toggle_sidebar: 'sidebar', split: 'split', toggle_vpn: 'toast', new_tab: 'tabadd', zoom_in: 'zoomin', zoom_out: 'zoomout', zoom_reset: 'zoomreset',
}
const TYPE_SCENE: Record<string, Scene> = { link: 'site', style: 'style', search: 'type', note: 'write', widget: 'widget', text: 'value', clock: 'value', date: 'value', greeting: 'value', tabcount: 'value', blocked: 'value', extension: 'panel' }

// id: [German, English]
const TEXTS: Record<string, [string, string]> = {
  'ui-sidebar-toggle': ['Holt die ausgeblendete Seitenleiste mit deinen Tabs zurück.', 'Brings back the hidden sidebar with your tabs.'],
  'ui-back': ['Geht zur Seite zurück, auf der du eben warst.', 'Goes back to the page you were just on.'],
  'ui-forward': ['Geht nach „Zurück“ wieder eine Seite nach vorn.', 'After going back, steps one page forward again.'],
  'ui-reload': ['Lädt die Seite frisch. Während sie lädt, bricht derselbe Knopf ab.', 'Loads the page afresh. While it is loading, the same button stops it.'],
  'ui-address': ['Hier tippst du Adressen und Suchbegriffe. Auch Seitensuche und Fragen nach Berechtigungen erscheinen hier.', 'Type addresses and searches here. Find in page and permission questions appear here too.'],
  'ui-notes': ['Öffnet deine Notizen zu dieser Seite und die markierten Textstellen.', 'Opens your notes for this page and the passages you marked.'],
  'ui-bookmark': ['Speichert die Seite als Lesezeichen. Ein gefüllter Stern heißt: schon gespeichert.', 'Saves the page as a bookmark. A filled star means it is saved already.'],
  'ui-downloads': ['Erscheint, sobald etwas lädt. Ein Ring zeigt den Fortschritt; ein Klick zeigt die Downloads.', 'Appears once something downloads. A ring shows the progress; a click lists the downloads.'],
  'ui-menu': ['Das Drei-Punkte-Menü mit neuem Tab, Verlauf, Zoom, Drucken und Einstellungen.', 'The three-dot menu with new tab, history, zoom, print and settings.'],
  'ui-spaces': ['Wechselt zwischen Spaces: getrennte Sätze von Tabs, etwa für Arbeit und Privates.', 'Switches between spaces: separate sets of tabs, say for work and private things.'],
  'ui-profile': ['Zeigt, in welchem Space du bist, und wechselt ihn ohne Neustart.', 'Shows which space you are in and switches it without a restart.'],
  'ui-pins': ['Deine angepinnten Seiten als Kacheln, immer einen Klick entfernt.', 'Your pinned pages as tiles, always one click away.'],
  'ui-tabs': ['Die Liste deiner offenen Seiten, darunter „Neuer Tab“.', 'The list of your open pages, with “New tab” below.'],
  'ui-new-note': ['Öffnet ein leeres Blatt zum Schreiben in einem eigenen Tab.', 'Opens a blank sheet to write on in its own tab.'],
  'ui-status': ['Unsichtbarer Abstandhalter: schiebt die Knöpfe daneben nach rechts.', 'An invisible spacer: pushes the buttons next to it to the right.'],
  'ui-settings': ['Öffnet die Einstellungen.', 'Opens the settings.'],
  'accent-tabs': ['Färbt den aktiven Tab in deiner Akzentfarbe, damit du ihn sofort findest.', 'Paints the active tab in your accent colour so you find it at once.'],
  'airy-tabs': ['Macht die Tab-Zeilen höher. Ruhiger, aber es passen weniger auf einen Blick.', 'Makes tab rows taller. Calmer, but fewer fit at a glance.'],
  'big-text': ['Vergrößert die Schrift der Oberfläche leicht. Webseiten bleiben, wie sie sind.', 'Slightly enlarges the text of the interface. Web pages stay as they are.'],
  'blocked-count': ['Zeigt, wie viele Anfragen der Blocker auf dieser Seite abgehalten hat.', 'Shows how many requests the blocker stopped on this page.'],
  'clear-history-button': ['Löscht den Verlauf, nach einer Rückfrage.', 'Clears the history, after asking first.'],
  'clock': ['Die aktuelle Uhrzeit.', 'The current time.'],
  'command-bar-button': ['Öffnet die Befehlsleiste zum Suchen, Springen und Ausführen.', 'Opens the command bar to search, jump and run things.'],
  'config-button': ['Öffnet die Einstellungsdatei config.toml im Editor.', 'Opens the settings file config.toml in an editor.'],
  'copy-url-button': ['Kopiert die Adresse der Seite in die Zwischenablage.', 'Copies the address of the page to the clipboard.'],
  'date': ['Das heutige Datum, ausgeschrieben.', 'Today’s date, written out.'],
  'dense-tabs': ['Macht die Tab-Zeilen niedriger, damit mehr Tabs auf einen Blick passen.', 'Makes tab rows lower so more tabs fit at a glance.'],
  'find-button': ['Sucht ein Wort auf der geöffneten Seite und hebt die Treffer hervor.', 'Looks for a word on the open page and highlights the hits.'],
  'greeting': ['Begrüßt dich passend zur Tageszeit.', 'Greets you according to the time of day.'],
  'hide-element-button': ['Danach klickst du auf ein störendes Element, und es bleibt auf dieser Website verborgen.', 'Then click a distracting element and it stays hidden on this site.'],
  'hide-new-tab-row': ['Blendet die Zeile „Neuer Tab“ aus. Strg+T geht weiter.', 'Hides the “New tab” row. Ctrl+T still works.'],
  'hide-title-start': ['Nimmt die Überschrift von der Startseite, nur das Suchfeld bleibt.', 'Removes the heading from the start page; only the search field stays.'],
  'high-contrast': ['Kräftigere Schrift und deutlichere Linien, besser lesbar.', 'Stronger text and clearer lines, easier to read.'],
  'import-button': ['Holt deine Lesezeichen aus einem anderen Browser.', 'Brings in your bookmarks from another browser.'],
  'layout-button': ['Startet den Layout-Modus: Knöpfe und Bausteine mit der Maus verschieben.', 'Starts layout mode: move buttons and blocks with the mouse.'],
  'link-archive': ['Verknüpfung zum Internet Archive, für alte Versionen von Seiten.', 'Link to the Internet Archive, for old versions of pages.'],
  'link-bitwarden': ['Verknüpfung zu deinem Bitwarden-Tresor im Web.', 'Link to your Bitwarden vault on the web.'],
  'link-caniuse': ['Verknüpfung zu Can I use: welcher Browser welche Web-Technik kann.', 'Link to Can I use: which browser supports which web feature.'],
  'link-deepl': ['Verknüpfung zum Übersetzer DeepL.', 'Link to the DeepL translator.'],
  'link-devdocs': ['Verknüpfung zu DevDocs, Nachschlagewerk für Entwickler.', 'Link to DevDocs, reference for developers.'],
  'link-github': ['Verknüpfung zu GitHub, für Code und Projekte.', 'Link to GitHub, for code and projects.'],
  'link-hackernews': ['Verknüpfung zu Hacker News.', 'Link to Hacker News.'],
  'link-mastodon': ['Verknüpfung zu Mastodon, einem sozialen Netz ohne Werbung.', 'Link to Mastodon, a social network without ads.'],
  'link-osm': ['Verknüpfung zu OpenStreetMap, der freien Weltkarte.', 'Link to OpenStreetMap, the free world map.'],
  'link-stackoverflow': ['Verknüpfung zu Stack Overflow, Fragen und Antworten zum Programmieren.', 'Link to Stack Overflow, programming questions and answers.'],
  'link-tagesschau': ['Verknüpfung zu den Nachrichten der Tagesschau.', 'Link to the Tagesschau news.'],
  'link-wikipedia': ['Verknüpfung zu Wikipedia.', 'Link to Wikipedia.'],
  'mono-ui': ['Stellt die Oberfläche auf eine Schreibmaschinen-Schrift um.', 'Switches the interface to a monospace font.'],
  'narrow-sidebar': ['Schmalere Seitenleiste, mehr Platz für die Seite.', 'A narrower sidebar, more room for the page.'],
  'new-tab-button': ['Öffnet einen neuen Tab.', 'Opens a new tab.'],
  'next-space-button': ['Springt zum nächsten Space.', 'Jumps to the next space.'],
  'no-motion': ['Schaltet die Animationen der Oberfläche ab: alles erscheint sofort.', 'Turns off interface animations: everything appears at once.'],
  'no-shadows': ['Flache Oberfläche ohne Schatten.', 'A flat interface without shadows.'],
  'note': ['Ein kleiner Notizzettel auf der Startseite. Der Text bleibt auf diesem Gerät.', 'A small notepad on the start page. The text stays on this device.'],
  'pin-button': ['Pinnt den Tab an oder löst ihn wieder.', 'Pins the tab or unpins it.'],
  'pip-button': ['Löst das Video in ein kleines Fenster, das über allem schwebt.', 'Pops the video into a small window that floats above everything.'],
  'prev-space-button': ['Springt zum vorherigen Space.', 'Jumps to the previous space.'],
  'print-button': ['Druckt die Seite oder speichert sie als PDF.', 'Prints the page or saves it as a PDF.'],
  'private-button': ['Öffnet einen privaten Tab: Verlauf und Cookies werden nicht behalten.', 'Opens a private tab: history and cookies are not kept.'],
  'profile-button': ['Öffnet den Ordner mit deiner Konfiguration und deinen Bausteinen.', 'Opens the folder with your configuration and blocks.'],
  'quiet-footer': ['Blendet die Statuszeile unten in der Seitenleiste aus.', 'Hides the status line at the bottom of the sidebar.'],
  'reader-button': ['Zeigt nur den Text des Artikels, ohne Werbung und Drumherum.', 'Shows only the text of the article, without ads and clutter.'],
  'reopen-button': ['Holt den zuletzt geschlossenen Tab zurück.', 'Brings back the tab you closed last.'],
  'reset-hidden-button': ['Zeigt alles wieder, was du auf dieser Website verborgen hast.', 'Shows everything you hid on this site again.'],
  'serif-ui': ['Stellt die Oberfläche auf eine Schrift mit Serifen um.', 'Switches the interface to a serif font.'],
  'settings-button': ['Öffnet die Einstellungen.', 'Opens the settings.'],
  'sidebar-button': ['Blendet die Seitenleiste ein und aus.', 'Shows and hides the sidebar.'],
  'split-button': ['Zeigt zwei Seiten nebeneinander, praktisch zum Vergleichen.', 'Shows two pages side by side, handy for comparing.'],
  'square-controls': ['Knöpfe und Felder mit kleinen Ecken statt Pillenform.', 'Buttons and fields with small corners instead of pills.'],
  'start-docs': ['Beispiel für eine eigene Verknüpfung auf der Startseite.', 'An example of your own link on the start page.'],
  'start-search': ['Ein Suchfeld mitten auf der Startseite.', 'A search field right on the start page.'],
  'tab-count': ['Zeigt, wie viele Tabs offen sind und wie viele schlafen.', 'Shows how many tabs are open and how many are asleep.'],
  'tab-titles-bold': ['Schreibt die Tab-Titel fetter.', 'Writes tab titles in bolder type.'],
  'topbar-search': ['Ein schmales Suchfeld neben der Adressleiste.', 'A narrow search field next to the address bar.'],
  'vpn-button': ['Schaltet das VPN über das Tor-Netz ein und aus.', 'Turns the VPN through the Tor network on and off.'],
  'wide-sidebar': ['Breitere Seitenleiste, lange Titel passen hinein.', 'A wider sidebar; long titles fit.'],
  'zoom-in-button': ['Vergrößert die Seite.', 'Makes the page bigger.'],
  'zoom-out-button': ['Verkleinert die Seite.', 'Makes the page smaller.'],
  'zoom-reset-button': ['Stellt die Seite wieder auf 100 Prozent.', 'Sets the page back to 100 percent.'],
  'widget-readlater': ['Zeigt auf der Startseite, was du dir zum Lesen gemerkt hast. Klick öffnet, das Häkchen erledigt.', 'Shows on the start page what you saved to read. A click opens it, the tick marks it done.'],
  'widget-focus': ['Sperrt ablenkende Websites für eine Weile und zählt die Zeit herunter.', 'Blocks distracting websites for a while and counts the time down.'],
  'widget-screentime': ['Zeigt, wie lange du heute im Browser warst und auf welchen Seiten am meisten.', 'Shows how long you were in the browser today and on which sites the most.'],
  'widget-snoozed': ['Listet die zurückgestellten Tabs und wann sie wiederkommen.', 'Lists your snoozed tabs and when they come back.'],
  'widget-downloads': ['Die letzten geladenen Dateien. Klick zeigt sie im Ordner.', 'The files you downloaded last. A click shows them in their folder.'],
  'widget-marks': ['Deine zuletzt markierten Textstellen. Klick springt an die Stelle auf der Seite.', 'The passages you marked last. A click jumps to the spot on the page.'],
  'widget-todo': ['Eine kleine Aufgabenliste zum Abhaken. Sie bleibt auf diesem Gerät.', 'A small task list to tick off. It stays on this device.'],
  'widget-calendar': ['Der aktuelle Monat mit heutigem Tag, zum Blättern.', 'The current month with today marked; you can page through it.'],
  'widget-countdown': ['Zählt die Tage bis zu einem Datum, das du einträgst.', 'Counts the days until a date you enter.'],
  'widget-weather': ['Wetter jetzt und für drei Tage. Open-Meteo erfährt dabei den Ort und deine IP-Adresse.', 'Weather now and for three days. Open-Meteo learns the place and your IP address.'],
}

export const PREVIEW_EN: Record<string, string> = Object.fromEntries(Object.values(TEXTS))

const place = (slot: string): At => (slot === 'start' ? 'start' : slot === 'topbar' || slot === 'bottombar' ? 'bar' : 'side')

export function previewOf(b: PreviewInput): { scene: Scene; at: At; text: string } {
  const text = TEXTS[b.id]?.[0] ?? b.description
  const part = PART_AT[b.id]
  if (part) return { scene: part[1], at: b.slot === partById(b.id)!.slot ? part[0] : place(b.slot), text } // a moved element is shown where it is now
  const scene = b.type === 'command' ? COMMAND_SCENE[b.command] ?? 'press' : TYPE_SCENE[b.type] ?? 'press'
  return { scene, at: place(b.slot), text }
}
