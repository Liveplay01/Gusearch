// The command palette: type ">" in the command bar. Pure.
import { ACTIONS, ACTION_LABELS, type ActionName } from './actions.ts'

export type Command = { id: string; label: string; action?: ActionName }

export const EXTRA_COMMANDS: Command[] = [
  { id: 'import_bookmarks', label: 'Lesezeichen importieren …' },
  { id: 'open_config', label: 'config.toml öffnen' },
  { id: 'open_profile', label: 'Profilordner öffnen' },
  { id: 'clear_history', label: 'Verlauf löschen' },
  { id: 'hide_element', label: 'Element auf dieser Seite verbergen' },
  { id: 'reset_hidden', label: 'Verborgene Elemente dieser Seite zurücksetzen' },
  { id: 'copy_url', label: 'Adresse kopieren' },
  { id: 'edit_layout', label: 'Layout anpassen (Module verschieben)' },
  { id: 'reader', label: 'Lesemodus ein/aus' },
  { id: 'split', label: 'Geteilte Ansicht ein/aus' },
  { id: 'pip', label: 'Video schwebend anzeigen' },
]

export const ALL_COMMANDS: Command[] = [
  ...(Object.keys(ACTIONS) as ActionName[]).map((a) => ({ id: a, label: ACTION_LABELS[a], action: a })),
  ...EXTRA_COMMANDS,
]

export function findCommands(query: string): Command[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return ALL_COMMANDS.filter((c) => words.every((w) => c.label.toLowerCase().includes(w))).slice(0, 12)
}
