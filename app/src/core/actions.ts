// Shortcut actions with default accelerators and German labels. Pure data.
export const ACTIONS = {
  new_tab: 'Ctrl+T',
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
} as const
export type ActionName = keyof typeof ACTIONS

export const ACTION_LABELS: Record<ActionName, string> = {
  new_tab: 'Neuer Tab', close_tab: 'Tab schließen', focus_bar: 'Adressleiste', next_tab: 'Nächster Tab',
  prev_tab: 'Vorheriger Tab', reload: 'Neu laden', back: 'Zurück', forward: 'Vor', find: 'Auf der Seite suchen',
  zoom_in: 'Vergrößern', zoom_out: 'Verkleinern', zoom_reset: 'Zoom zurücksetzen', bookmark: 'Lesezeichen setzen',
  settings: 'Einstellungen', toggle_sidebar: 'Seitenleiste ein/aus', reopen_tab: 'Geschlossenen Tab wiederherstellen',
  private_tab: 'Privater Tab', pin_tab: 'Tab anpinnen oder lösen', print: 'Seite drucken', next_space: 'Nächster Space', prev_space: 'Vorheriger Space',
}

