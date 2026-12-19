// Shortcut actions with default accelerators and German labels. Pure data.
export const ACTIONS = {
  new_tab: 'Ctrl+T',
  new_window: 'Ctrl+N',
  close_tab: 'Ctrl+W',
  focus_bar: 'Ctrl+L',
  next_tab: 'Ctrl+Tab',
  prev_tab: 'Ctrl+Shift+Tab',
  reload: 'Ctrl+R',
  back: 'Alt+ArrowLeft',
  forward: 'Alt+ArrowRight',
  find: 'Ctrl+F',
  zoom_in: 'Ctrl+=',
  zoom_out: 'Ctrl+-',
  zoom_reset: 'Ctrl+0',
  bookmark: 'Ctrl+D',
  settings: 'Ctrl+,',
  toggle_sidebar: 'Ctrl+B',
  reopen_tab: 'Ctrl+Shift+T',
  private_tab: 'Ctrl+Shift+N',
  pin_tab: 'Ctrl+Shift+P',
  next_space: 'Ctrl+Alt+ArrowRight',
  prev_space: 'Ctrl+Alt+ArrowLeft',
  print: 'Ctrl+P',
  reload_hard: 'Ctrl+Shift+R',
  library: 'Ctrl+H',
  fullscreen: 'F11',
  devtools: 'F12',
  search_tabs: 'Ctrl+Shift+A',
  notes: 'Ctrl+Shift+M',
  new_note: 'Ctrl+Shift+E',
  open_file: 'Ctrl+O',
  save_page: 'Ctrl+Shift+S', // plain Ctrl+S belongs to web apps (Docs, Figma)
  view_source: 'Ctrl+U',
  find_next: 'F3',
  find_prev: 'Shift+F3',
  home: 'Alt+Home',
  up_level: 'Alt+ArrowUp',
  downloads: 'Ctrl+J',
  wipe: 'Ctrl+Shift+Delete',
  focus_mode: 'Ctrl+Shift+F',
  link_hints: 'Alt+F',
  copy_url: 'Ctrl+Shift+C',
  trail: 'Alt+H',
} as const
export type ActionName = keyof typeof ACTIONS

// Fixed extra shortcuts every browser has. The [keys] table does not list them; a binding of your own on the same key wins.
export const ALIASES: [string, ActionName][] = [
  ['F5', 'reload'], ['Ctrl+F5', 'reload_hard'], ['F6', 'focus_bar'],
  ['Ctrl+PageDown', 'next_tab'], ['Ctrl+PageUp', 'prev_tab'], ['Ctrl+G', 'find_next'], ['Ctrl+Shift+G', 'find_prev'],
]

export const ACTION_LABELS: Record<ActionName, string> = {
  new_tab: 'Neuer Tab', new_window: 'Neues Fenster', close_tab: 'Tab schließen', focus_bar: 'Adressleiste', next_tab: 'Nächster Tab',
  prev_tab: 'Vorheriger Tab', reload: 'Neu laden', back: 'Zurück', forward: 'Vor', find: 'Auf der Seite suchen',
  zoom_in: 'Vergrößern', zoom_out: 'Verkleinern', zoom_reset: 'Zoom zurücksetzen', bookmark: 'Behalten (Lesezeichen setzen)',
  settings: 'Einstellungen', toggle_sidebar: 'Seitenleiste ein/aus', reopen_tab: 'Geschlossenen Tab wiederherstellen',
  private_tab: 'Privates Fenster', pin_tab: 'Tab anpinnen oder lösen', print: 'Seite drucken', next_space: 'Nächster Space', prev_space: 'Vorheriger Space',
  reload_hard: 'Ohne Cache neu laden', library: 'Verlauf', fullscreen: 'Vollbild', devtools: 'Entwicklerwerkzeuge',
  search_tabs: 'Tabs durchsuchen (Titel & Inhalt)', notes: 'Seitennotizen & Markierungen', new_note: 'Neue Notiz',
  open_file: 'Datei öffnen …', save_page: 'Seite speichern (komplett)', view_source: 'Seitenquelltext anzeigen',
  find_next: 'Nächster Treffer', find_prev: 'Vorheriger Treffer', home: 'Startseite', up_level: 'Eine Ebene höher in der Adresse',
  downloads: 'Downloads', wipe: 'Browserdaten löschen …', focus_mode: 'Fokus-Modus (nur die Seite)', link_hints: 'Links mit der Tastatur anklicken',
  copy_url: 'Adresse kopieren', trail: 'Herweg: wie bin ich hierher gekommen?',
}

