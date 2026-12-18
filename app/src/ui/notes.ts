// Notes in the shell: the note tab (notebook by website, sheet) and the margin notes beside a page. Text is only ever typed here, never in a web page.
import { displayUrl } from '../core/address.ts'
import { anchorLabel, newNoteId } from '../core/notes.ts'
import { createEditor, type Format, type ListKind, type NoteEditor } from './editor.ts'
import { translateCurrent as t } from './i18n.ts'
import { mountNotesMenu } from './notesmenu.ts'
import type { Note, NoteRow, NotesPayload } from '../shared/types.ts'

type Deps = {
  gus: { invoke: <T = unknown>(ch: string, ...a: unknown[]) => Promise<T>; on: (ch: string, cb: (p: never) => void) => () => void }
  setShown: (el: HTMLElement, shown: boolean) => void
  reportRect: () => void
  svg: (id: string) => Element
  confirm: (btn: HTMLElement, ask: string, run: () => void) => void
  activeNote: () => string | null // the note of the tab in front
  scale?: () => number // how far the shell is zoomed, to place a margin note beside its passage
}
type Filter = { kind: 'all' | 'folder'; value: string }

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), props)
const locale = () => document.documentElement.lang || 'de'

export function mountNotes({ gus, setShown, reportRect, svg, confirm, activeNote, scale = () => 1 }: Deps) {
  const pictures = new Map<string, string>()
  const picture = async (name: string): Promise<string> => {
    const data = pictures.get(name) ?? await gus.invoke<string>('notes:shot-data', name)
    if (data) pictures.set(name, data)
    return data
  }

  // One editor per note: saves shortly after typing, never overwrites what is being typed.
  function editor(root: HTMLElement, id: string, url: string, o: { label: string; folder?: () => string; onSaved?: () => void; onEdit?: () => void }) {
    let stored = '' // the text as the store last had it
    let shown = '' // the editor's Markdown when it was last in step with the store
    let timer: number | undefined
    let saving = 0 // writes under way: until they are answered, what the store says may be older than the field
    const rich: NoteEditor = createEditor(root, {
      label: o.label,
      onChange: () => { o.onEdit?.(); clearTimeout(timer); timer = window.setTimeout(flush, 300) },
      image: picture,
      addImage: (data) => gus.invoke<string>('notes:image', data),
      open: (link) => void gus.invoke('nav:go', link, true),
    })
    rich.setMarkdown('')
    function flush(): void {
      clearTimeout(timer)
      const md = rich.getMarkdown()
      if (md === shown) return
      const was = stored
      stored = shown = md
      saving++
      void gus.invoke('notes:put', { id, url, text: md, folder: o.folder?.() }, was).then(() => o.onSaved?.()).finally(() => saving--)
    }
    root.addEventListener('focus', () => void gus.invoke('notes:typing', true)) // Ctrl+B is bold here, not the sidebar
    root.addEventListener('blur', () => { void gus.invoke('notes:typing', false); flush() })
    return {
      id,
      rich,
      flush,
      /** Takes text from the store, unless there is something unsaved here. */
      load(text: string): void {
        if (saving || text === stored || rich.getMarkdown() !== shown) return
        stored = text
        rich.setMarkdown(text)
        shown = rich.getMarkdown()
      },
    }
  }
  type Editor = ReturnType<typeof editor>

  // ───── drawer: the notes of the page beside it ─────
  const drawer = $('notes-drawer')
  const list = $('notes-list')
  const cards = new Map<string, { root: HTMLElement; ed: Editor; quote: HTMLButtonElement; actions: HTMLElement }>()
  let pageUrl = ''
  let blankId = ''
  let lastId = '' // the sheet typed in last: a screenshot joins it (the button itself takes the focus)

  // A note with a passage floats at the height of that passage; the page's own notes stay at the foot.
  const margin = el('div', { className: 'margin-notes' })
  const loose = el('div', { className: 'loose-notes' })
  let tops: Record<string, number> = {} // passage id → distance from the top of the page view
  let watch = 0 // only the newest watch counts

  function place(): void {
    if (drawer.hidden || !margin.isConnected) return
    const box = margin.getBoundingClientRect()
    const page = document.getElementById('stage')?.getBoundingClientRect().top ?? 0 // the page of a note tab has none
    const items = ([...margin.children] as HTMLElement[]).map((n) => {
      const top = tops[n.dataset.id!]
      return { n, h: n.offsetHeight, want: top === undefined ? 1e9 : page + top / scale() - box.top - 16 } // no passage found: it sinks to the end
    }).sort((a, b) => a.want - b.want)
    // more notes than room: a plain list that scrolls, so none is out of reach
    const flow = items.reduce((sum, i) => sum + i.h + 8, 0) > box.height
    const typing = items.find((i) => i.n.contains(document.activeElement))?.n
    const before = typing?.getBoundingClientRect().top
    margin.toggleAttribute('data-flow', flow)
    if (flow) {
      items.forEach((i, k) => { i.n.style.order = String(k); i.n.style.top = ''; i.n.removeAttribute('data-off') }) // the same order as beside the page
      if (typing) { margin.scrollTop += typing.getBoundingClientRect().top - before!; typing.scrollIntoView({ block: 'nearest' }) } // the card under the hands does not jump
      return
    }
    let low = 0
    const at = items.map((i) => { const y = Math.max(low, Math.min(i.want, box.height - i.h)); low = y + i.h + 8; return y })
    let high = box.height
    for (let k = items.length - 1; k >= 0; k--) { at[k] = Math.min(at[k]!, high - items[k]!.h); high = at[k]! - 8 }
    items.forEach((i, k) => {
      i.n.style.top = `${Math.max(0, at[k]!)}px`
      i.n.toggleAttribute('data-off', i.want < -i.h || i.want > box.height) // its passage is out of view
    })
  }
  margin.addEventListener('focusout', () => requestAnimationFrame(place))
  const sizes = new ResizeObserver(() => place())
  sizes.observe(margin)

  // The page answers at once, then again each time it has scrolled.
  async function follows(run: number, wait: boolean): Promise<void> {
    const got = await gus.invoke<Record<string, number> | null>('notes:tops', wait)
    if (run !== watch || drawer.hidden || !got) return
    tops = got
    place()
    if (margin.childElementCount) void follows(run, true)
  }

  function card(id: string, url: string) {
    const root = el('article', { className: 'note-card' })
    root.dataset.id = id
    const quote = el('button', { type: 'button', className: 'note-quote ff', hidden: true })
    const area = el('div', { className: 'notes-area' })
    const rm = el('button', { type: 'button', className: 'ghost note-rm', title: 'Löschen' })
    rm.setAttribute('aria-label', 'Notiz löschen')
    rm.append(svg('i-trash'))
    quote.addEventListener('click', () => void gus.invoke('notes:scroll', id))
    confirm(rm, 'Wirklich löschen?', () => void gus.invoke('notes:remove', id).then(() => { cards.get(id)?.root.remove(); cards.delete(id); refreshDrawer(); refreshBook() }))
    sizes.observe(root)
    const actions = el('div', { className: 'note-actions' })
    for (const [ch, icon, label] of [['notes:copy', 'i-copy', 'Notiz kopieren'], ['notes:export', 'i-download', 'Als .md exportieren']] as const) {
      const b = el('button', { type: 'button', className: 'ghost', title: label })
      b.setAttribute('aria-label', label)
      b.append(svg(icon))
      b.addEventListener('click', () => { cards.get(id)?.ed.flush(); void gus.invoke(ch, id) })
      actions.append(b)
    }
    actions.append(rm)
    area.addEventListener('focus', () => { lastId = id })
    root.append(quote, area, actions)
    return { root, ed: editor(area, id, url, { label: t('Notiz zu dieser Seite …'), onSaved: () => refreshBook() }), quote, actions }
  }

  function renderDrawer(p: NotesPayload): void {
    if (p.url !== pageUrl) {
      for (const c of cards.values()) c.ed.flush()
      cards.clear()
      margin.replaceChildren()
      loose.replaceChildren()
      list.replaceChildren(margin, loose)
      tops = {}
      pageUrl = p.url
      blankId = lastId = ''
    }
    const passages = p.notes.filter((n) => n.quote || n.area).length
    $('notes-title').textContent = passages ? `${passages} ${t(passages === 1 ? 'Randnotiz' : 'Randnotizen')}` : p.title
    $('notes-title').title = p.title
    $<HTMLButtonElement>('notes-shot-add').disabled = !p.url
    if (!p.url) { list.replaceChildren(el('p', { className: 'lib-empty', textContent: 'Zu dieser Seite gibt es keine Notizen. Das Notizbuch nimmt alles andere.' })); return }
    if (!margin.isConnected) list.replaceChildren(margin, loose)
    // Every page offers one empty sheet, unless it already has a plain page note.
    const plain = p.notes.some((n) => !n.quote && !n.area && n.time === undefined)
    if (!plain && !blankId) blankId = newNoteId(Date.now())
    const wanted: (Note | { id: string })[] = plain ? p.notes : [...p.notes, { id: blankId }]
    if (blankId && plain && !p.notes.some((n) => n.id === blankId)) blankId = ''
    for (const [id, c] of cards) if (!wanted.some((n) => n.id === id) && document.activeElement !== c.ed.rich.root) { c.root.remove(); cards.delete(id) }
    for (const n of wanted) {
      let c = cards.get(n.id)
      const note = 'text' in n ? n : undefined
      if (!c) { c = card(n.id, p.url); cards.set(n.id, c); (note?.quote || note?.area ? margin : loose).append(c.root) }
      c.ed.load(note?.text ?? '')
      const anchor = note ? note.quote ?? t(anchorLabel(note)) : ''
      c.quote.hidden = !anchor
      c.quote.textContent = anchor
      const hint = t(anchor ? 'Gedanke zur Stelle …' : 'Notiz zu dieser Seite …')
      c.ed.rich.root.dataset.placeholder = hint
      c.ed.rich.root.setAttribute('aria-label', hint)
      if (n.id === blankId) c.ed.rich.root.id = 'notes-page'
      c.actions.hidden = !note
    }
    void follows(++watch, false)
    const focus = p.focus ? cards.get(p.focus) : undefined
    if (focus) { focus.root.scrollIntoView({ block: 'nearest' }); focus.ed.rich.focus() }
  }

  const refreshDrawer = (): void => { if (!drawer.hidden) void gus.invoke<NotesPayload>('notes:get').then(renderDrawer) }
  function toggleDrawer(force?: boolean): void {
    const open = force ?? (!!drawer.hidden || drawer.hasAttribute('data-leaving'))
    if (!open) { watch++; for (const c of cards.values()) c.ed.flush() }
    setShown(drawer, open)
    $('btn-notes').setAttribute('aria-pressed', String(open))
    reportRect() // the page makes room, or takes it back once the drawer has slid out
    if (open) refreshDrawer()
  }
  $('btn-notes').addEventListener('click', () => toggleDrawer())
  $('notes-close').addEventListener('click', () => toggleDrawer(false))
  drawer.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); toggleDrawer(false); $('btn-notes').focus() } })
  $('notes-shot-add').addEventListener('click', () => {
    for (const c of cards.values()) c.ed.flush()
    void gus.invoke('notes:shot', lastId).then(refreshDrawer)
  })
  $('notes-book').addEventListener('click', () => { toggleDrawer(false); void gus.invoke('notes:new') })
  gus.on('notes', (p: NotesPayload) => { toggleDrawer(true); renderDrawer(p) })

  // ───── note tab: folders, the notebook, one sheet ─────
  const query = $<HTMLInputElement>('nb-q')
  const folderSelect = $<HTMLSelectElement>('sheet-folder')
  const formatSelect = $<HTMLSelectElement>('tool-format')
  let onScreen = false
  let own = false // the note tab itself is in front
  let beside = false // a PDF is: the notebook on its left, its notes on the right
  let openedDrawer = false
  let sheet: Editor | undefined
  let open: Note | null = null // the stored note on the sheet
  let filter: Filter = { kind: 'all', value: '' }
  let rows: NoteRow[] = []
  let order: string[] = [] // ids as listed, to pick the next one after deleting
  let held: { id: string; updated: number } | undefined // the open note keeps its place in the list until another takes the sheet
  const newFolders = new Set<string>() // named but still empty: a folder is stored by the notes in it
  let pending = 0
  let pendingFolder = ''

  const folders = (): string[] => [...new Set([...rows.filter((r) => r.folder).map((r) => r.folder!), ...newFolders])].sort((a, b) => a.localeCompare(b, locale()))

  // Editors keep their listeners, so every note gets a fresh field.
  function bindSheet(id: string): void {
    sheet?.flush()
    open = null
    pendingFolder = filter.kind === 'folder' ? filter.value : ''
    const root = el('div', { className: 'sheet-area', id: 'sheet-area' })
    root.dataset.placeholder = t('Schreib einfach los …')
    $('sheet-area').replaceWith(root)
    sheet = editor(root, id, '', {
      label: t('Notiz'),
      folder: () => pendingFolder,
      onEdit: () => { $('sheet-state').textContent = '' },
      onSaved: () => { $('sheet-state').textContent = t('Gespeichert'); refreshBook() },
    })
    $('sheet-state').textContent = ''
    renderSheet(null)
    sheet.rich.focus()
  }

  function renderSheet(n: Note | null): void {
    const was = open
    open = n
    if (n) sheet!.load(n.text)
    else if (was) sheet!.load('') // removed elsewhere: its text must not stay and be typed back into life
    $('sheet-date').textContent = n ? new Date(n.updated).toLocaleString(locale(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''
    $('sheet-source').hidden = !n?.url
    const anchor = n ? n.quote ?? t(anchorLabel(n)) : ''
    $('sheet-quote').textContent = anchor
    $('sheet-quote').hidden = !anchor
    if (n?.url) {
      $('sheet-jump').textContent = t(anchor ? 'Zur Stelle' : 'Zur Seite')
      $('sheet-page').textContent = [n.title, displayUrl(n.url).split('/')[0]!.replace(/^www\./, '')].filter(Boolean).join(' · ')
    }
    const value = n ? n.folder ?? '' : pendingFolder
    folderSelect.replaceChildren(el('option', { value: '', textContent: t('Kein Ordner') }), ...folders().map((f) => el('option', { value: f, textContent: f })))
    folderSelect.value = value
    $('sheet-delete').hidden = $('sheet-copy').hidden = $('sheet-export').hidden = !n
  }

  const closeFolders = (): void => { const box = $('nb-folders'); if (box.matches(':popover-open')) box.hidePopover() }

  function renderFolders(): void {
    const box = $('nb-folders')
    const folder = filter.kind === 'folder' ? filter.value : ''
    $('nb-filter').setAttribute('aria-pressed', String(!!folder))
    $('nb-chip').hidden = !folder
    $('nb-chip').querySelector('span')!.textContent = folder
    $('nb-chip').setAttribute('aria-label', `${folder}: ${t('Filter entfernen')}`)
    if (box.querySelector('.nf-name')) return // the name being typed stays
    const item = (f: Filter, label: string, count: number, icon?: string) => {
      const b = el('button', { type: 'button', className: 'nf-item' })
      if (icon) b.append(svg(icon))
      if (f.kind === 'folder') b.dataset.folder = f.value
      b.append(el('span', { textContent: label }), el('small', { textContent: String(count) }))
      if (f.kind === filter.kind && f.value === filter.value) b.setAttribute('aria-current', 'true')
      b.addEventListener('click', () => { filter = f; closeFolders(); renderBook() })
      return b
    }
    const add = el('button', { type: 'button', className: 'nf-item nf-add' })
    add.append(svg('i-plus'), el('span', { textContent: 'Neuer Ordner' }))
    add.addEventListener('click', () => {
      if (!add.isConnected) return
      const input = el('input', { className: 'field nf-name', maxLength: 60, placeholder: 'Name des Ordners' })
      input.setAttribute('aria-label', 'Name des Ordners')
      const done = (take: boolean) => {
        const name = input.value.trim()
        input.onblur = null
        input.remove()
        if (take && name) { newFolders.add(name); filter = { kind: 'folder', value: name }; closeFolders() }
        renderBook()
        refreshBook() // the sheet's folder list offers the new one
      }
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(true); else if (e.key === 'Escape') { e.stopPropagation(); done(false) } })
      input.onblur = () => done(true)
      add.replaceWith(input)
      input.focus()
    })
    box.replaceChildren(
      item({ kind: 'all', value: '' }, 'Alle Notizen', rows.length, 'i-note'),
      ...folders().map((f) => item({ kind: 'folder', value: f }, f, rows.filter((r) => r.folder === f).length, 'i-folder')),
      add,
    )
  }

  const siteOf = (r: NoteRow): string => (r.url?.startsWith('file:') ? t('Dateien') : r.url ? displayUrl(r.url).split('/')[0]!.replace(/^www\./, '') : '')

  function whenOf(updated: number): string {
    const date = new Date(updated)
    const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(updated).setHours(0, 0, 0, 0)) / 86_400_000)
    if (days <= 0) return date.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
    if (days === 1) return t('Gestern')
    return date.toLocaleDateString(locale(), days < 7 ? { weekday: 'long' } : { day: '2-digit', month: '2-digit' })
  }

  const at = (r: NoteRow): number => (r.id === held?.id ? held.updated : r.updated)

  function renderBook(): void {
    renderFolders()
    const shown = rows
      .filter((r) => r.hit)
      .filter((r) => filter.kind !== 'folder' || r.folder === filter.value)
      .sort((a, b) => at(b) - at(a))
    // by website, the freshest first; notes of no page come last
    const sites = new Map<string, NoteRow[]>()
    for (const r of shown) { const list = sites.get(siteOf(r)); if (list) list.push(r); else sites.set(siteOf(r), [r]) }
    const groups = [...sites].sort(([a], [b]) => Number(!a) - Number(!b))
    order = groups.flatMap(([, list]) => list.map((r) => r.id))
    const box = $('nb-list')
    if (!shown.length) { box.replaceChildren(el('p', { className: 'lib-empty', textContent: query.value ? 'Nichts gefunden.' : 'Noch leer. Der erste Gedanke steht gleich rechts.' })); return }
    const out: HTMLElement[] = []
    for (const r of groups.flatMap(([site, list]) => {
      const head = el('h2')
      head.append(el('i', { textContent: site ? site[0]!.toUpperCase() : '·' }), el('span', { textContent: site || t('Ohne Seite') }), el('small', { textContent: String(list.length) }))
      return [head, ...list]
    })) {
      if (r instanceof HTMLElement) { out.push(r); continue }
      const row = el('button', { type: 'button', className: 'nb-row' })
      row.dataset.id = r.id
      if (beside ? r.url === pageUrl : r.id === sheet?.id) row.setAttribute('aria-current', 'true')
      const text = el('span', { className: 'nb-text' })
      const sub = el('small')
      sub.append(el('time', { textContent: whenOf(r.updated) }), ` ${r.preview}`)
      text.append(el('b', { textContent: r.title || (r.image ? 'Bild' : 'Notiz') }), sub)
      row.append(text)
      if (r.image) {
        const show = (src: string) => { if (src) row.append(el('img', { alt: '', src })) }
        const have = pictures.get(r.image)
        if (have) show(have); else void picture(r.image).then(show) // at once when it is known: the rows keep their height on every save
      }
      row.addEventListener('click', () => void (beside && r.url === pageUrl ? gus.invoke('notes:scroll', r.id) : gus.invoke('notes:open', r.id, true)))
      out.push(row)
    }
    box.replaceChildren(...out)
  }

  // The list and the open sheet follow the store; many changes in one frame cost one pass.
  function refreshBook(): void {
    if (!onScreen || pending) return
    pending = requestAnimationFrame(() => {
      pending = 0
      const id = sheet?.id
      void gus.invoke<NoteRow[]>('notes:list', query.value).then(async (got) => {
        rows = got
        const mine = got.find((r) => r.id === id)
        if (mine && held?.id !== mine.id) held = { id: mine.id, updated: mine.updated }
        renderBook()
        if (!id) return
        const n = await gus.invoke<Note | null>('notes:read', id)
        if (sheet?.id === id) renderSheet(n)
      })
    })
  }

  function follow(): void {
    const id = activeNote()
    if (!onScreen) return
    if (id && sheet?.id !== id) bindSheet(id)
    refreshBook()
  }

  $('btn-new-note').addEventListener('click', () => void gus.invoke('notes:new'))
  query.addEventListener('input', refreshBook)
  $('nb-chip').addEventListener('click', () => { filter = { kind: 'all', value: '' }; renderBook() })
  $('nb-new').addEventListener('click', () => {
    sheet?.flush()
    query.value = ''
    void gus.invoke('notes:new')
  })
  $('sheet-jump').addEventListener('click', () => void gus.invoke('notes:scroll', sheet!.id))
  folderSelect.addEventListener('change', () => {
    pendingFolder = folderSelect.value
    sheet!.flush()
    void gus.invoke('notes:meta', sheet!.id, { folder: folderSelect.value }).then(refreshBook)
  })
  // Deleting is final, so it asks; then the next note takes the sheet.
  confirm($('sheet-delete'), 'Wirklich löschen?', () => {
    const id = sheet!.id
    const next = order[order.indexOf(id) + 1] ?? order[order.indexOf(id) - 1]
    sheet!.flush()
    sheet = undefined // nothing left to save
    void gus.invoke('notes:remove', id).then(() => (next ? gus.invoke('notes:open', next, true) : gus.invoke('notes:new'))).then(() => follow())
  })

  for (const [button, ch] of [['sheet-copy', 'notes:copy'], ['sheet-export', 'notes:export']] as const) {
    $(button).addEventListener('click', () => { if (!sheet) return; sheet.flush(); void gus.invoke(ch, sheet.id) })
  }

  // ───── the format bar ─────
  const tools = $('sheet-tools')
  for (const bar of [tools, $('tools-table')]) { // the table buttons sit at the foot of the sheet
    bar.addEventListener('mousedown', (e) => { if ((e.target as Element).closest('button')) e.preventDefault() }) // the selection stays in the note
    bar.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('button[data-tool]')
      if (!b || !sheet) return
      const [kind, value] = b.dataset.tool!.split(':') as [string, string]
      if (kind === 'mark') sheet.rich.command(value as 'bold')
      else if (kind === 'list') sheet.rich.toggleList(value as ListKind)
      else if (kind === 'table') { if (value) sheet.rich.editTable(value as 'row'); else sheet.rich.insertTable() }
      else if (kind === 'image') $<HTMLInputElement>('tool-file').click()
      showState()
    })
  }
  formatSelect.addEventListener('change', () => { sheet?.rich.focus(); sheet?.rich.format(formatSelect.value as Format); showState() })
  $<HTMLInputElement>('tool-file').addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (file && sheet) void sheet.rich.addPicture(file)
  })
  function showState(): void {
    if (!onScreen || !sheet || !sheet.rich.root.contains(getSelection()?.anchorNode ?? null)) return
    const s = sheet.rich.state()
    for (const b of tools.querySelectorAll<HTMLButtonElement>('button[data-tool]')) {
      const [kind, value] = b.dataset.tool!.split(':') as [string, string]
      if (kind === 'mark') b.setAttribute('aria-pressed', String(!!s[value as 'bold']))
      if (kind === 'list') b.setAttribute('aria-pressed', String(s.list === value))
    }
    formatSelect.value = s.format
    $('tools-table').hidden = !s.table
  }
  document.addEventListener('selectionchange', showState)

  mountNotesMenu([$('note-screen'), drawer], {
    gus,
    editorAt: (node) => (sheet?.rich.root.contains(node) ? sheet.rich : [...cards.values()].find((c) => c.ed.rich.root.contains(node))?.ed.rich),
    flush: () => { sheet?.flush(); for (const c of cards.values()) c.ed.flush() },
    sheetId: () => (open ? sheet?.id : undefined),
    folders,
    folderOf: (id) => rows.find((r) => r.id === id)?.folder ?? '',
    newFolder: () => { const box = $('nb-folders'); if (!box.matches(':popover-open')) box.showPopover(); box.querySelector<HTMLElement>('.nf-add')?.click() },
    removed: (id) => {
      cards.get(id)?.root.remove(); cards.delete(id); refreshDrawer()
      if (sheet?.id !== id) { refreshBook(); return }
      const next = order[order.indexOf(id) + 1] ?? order[order.indexOf(id) - 1]
      sheet = undefined // nothing left to save
      void (next ? gus.invoke('notes:open', next, true) : gus.invoke('notes:new')).then(() => follow())
    },
    moved: () => refreshBook(),
  })

  gus.on('notes-changed', () => { refreshBook(); refreshDrawer() })
  window.addEventListener('beforeunload', () => { sheet?.flush(); for (const c of cards.values()) c.ed.flush() })

  return {
    /** The tabs changed: another page beside the drawer, or another note in the tab. */
    refresh(): void { refreshDrawer(); follow() },
    screen(on: boolean): void {
      if (!on) sheet?.flush()
      onScreen = own = on
      setShown($('note-screen'), on)
      if (on) { if (!drawer.hidden) toggleDrawer(false); follow(); window.setTimeout(() => sheet?.rich.focus(), 0) }
    },
    /** Called after screen() and on every change of tabs, so it only acts on what differs. */
    beside(on: boolean): void {
      const box = $('note-screen')
      const changed = beside !== on
      beside = on
      box.toggleAttribute('data-beside', on)
      if (on) {
        onScreen = true
        setShown(box, true)
        if (!changed) return
        openedDrawer = !!drawer.hidden
        if (openedDrawer) toggleDrawer(true)
        follow()
        reportRect()
      } else if (changed) {
        onScreen = own
        if (!own) setShown(box, false)
        if (openedDrawer && !drawer.hidden) toggleDrawer(false)
        openedDrawer = false
        reportRect()
      }
    },
  }
}
