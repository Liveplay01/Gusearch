// Right-click in the notebook and in the notes beside a page: what can be done with the thing under the pointer.
import type { NoteEditor } from './editor.ts'
import type { NoteMenuItem } from '../shared/types.ts'

type Deps = {
  gus: { invoke: <T = unknown>(ch: string, ...a: unknown[]) => Promise<T> }
  editorAt: (node: Node) => NoteEditor | undefined
  flush: () => void
  sheetId: () => string | undefined // the stored note on the sheet
  folders: () => string[]
  folderOf: (id: string) => string
  newFolder: () => void
  removed: (id: string) => void
  moved: () => void
}

const item = (label: string, id: string, enabled = true): NoteMenuItem => ({ label, id, enabled })

export function mountNotesMenu(roots: HTMLElement[], d: Deps): void {
  const show = async (e: MouseEvent): Promise<void> => {
    e.preventDefault()
    const target = e.target as HTMLElement
    const field = target.closest('input, textarea')
    const editor = d.editorAt(target)
    const sel = getSelection()!
    const range = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null // the menu may take the selection away
    const has = !!sel.toString()
    const row = target.closest<HTMLElement>('.nb-row, .note-card')?.dataset.id
    const folder = target.closest<HTMLElement>('.nf-item')?.dataset.folder
    const id = row ?? (target.closest('.note-screen') && !target.closest('.nb-list, #nb-list, #nb-folders') ? d.sheetId() : undefined)

    const clipboard: NoteMenuItem[] = [item('Ausschneiden', 'cut', has), item('Kopieren', 'copy', has), item('Einfügen', 'paste'), item('Alles auswählen', 'selectAll')]
    const move = (note: string): NoteMenuItem => ({ label: 'In Ordner verschieben', sub: ['', ...d.folders()].filter((f) => f !== d.folderOf(note)).map((f) => item(f || 'Kein Ordner', `move:${f}`)) })
    const note = (nid: string): NoteMenuItem[] => [
      item('Notiz kopieren', 'note-copy'), item('Als .md exportieren', 'note-export'), move(nid),
      'sep', { label: 'Löschen', sub: [item('Endgültig löschen', 'note-remove')] }, // deleting is final: a second step, no extra dialog
    ]

    let items: NoteMenuItem[]
    if (field) items = clipboard
    else if (editor) {
      const table = !!editor.state().table
      items = [
        ...clipboard, 'sep',
        item('Fett', 'mark:bold'), item('Kursiv', 'mark:italic'), item('Unterstrichen', 'mark:underline'), item('Durchgestrichen', 'mark:strikeThrough'),
        { label: 'Liste', sub: [item('Aufzählung', 'list:bullet'), item('Nummeriert', 'list:number'), item('Checkliste', 'list:check')] },
        ...(table
          ? [{ label: 'Tabelle', sub: [item('Zeile einfügen', 'table:row'), item('Spalte einfügen', 'table:column'), item('Zeile löschen', 'table:delete-row'), item('Spalte löschen', 'table:delete-column')] }]
          : [item('Tabelle einfügen', 'table:')]),
      ]
    } else if (row) items = [item('Öffnen', 'note-open'), ...note(row)]
    else if (folder !== undefined) items = [item('Neuer Ordner', 'folder-new'), item('Ordner auflösen, Notizen behalten', 'folder-drop')]
    else items = [item('Neue Notiz', 'new'), item('Neuer Ordner', 'folder-new'), ...(id ? ['sep' as const, ...note(id)] : [])]

    const pick = await d.gus.invoke<string | null>('notes:menu', items)
    if (!pick) return
    if (editor && range) { editor.root.focus(); sel.removeAllRanges(); sel.addRange(range) }
    const [verb, arg = ''] = pick.split(/:(.*)/s)
    if (verb === 'cut' || verb === 'copy' || verb === 'paste' || verb === 'selectAll') { if (field) (field as HTMLInputElement).focus(); await d.gus.invoke('notes:edit', verb) }
    else if (verb === 'mark') editor?.command(arg as 'bold')
    else if (verb === 'list') editor?.toggleList(arg as never)
    else if (verb === 'table') { if (arg) editor?.editTable(arg as 'row'); else editor?.insertTable() }
    else if (verb === 'new') { d.flush(); await d.gus.invoke('notes:new') }
    else if (verb === 'folder-new') d.newFolder()
    else if (verb === 'folder-drop') {
      const rows = await d.gus.invoke<{ id: string; folder?: string }[]>('notes:list', '')
      for (const r of rows) if (r.folder === folder) await d.gus.invoke('notes:meta', r.id, { folder: '' })
      d.moved()
    } else if (id) {
      d.flush()
      if (verb === 'note-open') await d.gus.invoke('notes:open', id, true)
      else if (verb === 'note-copy') await d.gus.invoke('notes:copy', id)
      else if (verb === 'note-export') await d.gus.invoke('notes:export', id)
      else if (verb === 'move') { await d.gus.invoke('notes:meta', id, { folder: arg }); d.moved() }
      else if (verb === 'note-remove') { await d.gus.invoke('notes:remove', id); d.removed(id) }
    }
  }
  for (const root of roots) root.addEventListener('contextmenu', (e) => void show(e))
}
