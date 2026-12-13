// The note editor: a contenteditable that reads and writes the Markdown of core/richtext.ts. Chromium does the editing
// (execCommand keeps its undo stack); this file only builds the DOM from blocks and reads the blocks back.
// Pasted and dropped content enters as plain text or as a picture, so a note can never hold foreign markup.
import { parse, plainText, serialize, type Block, type Run } from '../core/richtext.ts'
import { translateCurrent as t } from './i18n.ts'

export type Format = 'p' | 'h1' | 'h2' | 'blockquote' | 'pre'
export type ListKind = 'bullet' | 'number' | 'check'
type Options = {
  label: string
  onChange: () => void
  image: (name: string) => Promise<string> // data URL of a stored picture, '' when it is not on this device
  addImage: (dataUrl: string) => Promise<string> // stores a picture, gives its name
  open: (url: string) => void
}
export type NoteEditor = ReturnType<typeof createEditor>

const NAME = /^[a-z0-9~-]{2,80}\.png$/i
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag)
  e.append(...kids)
  return e
}

// ───── blocks to DOM ─────
function inline(runs: Run[]): Node[] {
  return runs.map((r) => {
    let node: Node = document.createTextNode(r.text)
    if (r.code) node = h('code', node)
    if (r.s) node = h('s', node)
    if (r.u) node = h('u', node)
    if (r.i) node = h('i', node)
    if (r.b) node = h('b', node)
    if (r.href) { const a = h('a', node); a.href = r.href; node = a }
    return node
  })
}
const filled = <T extends HTMLElement>(el: T, runs: Run[]): T => {
  el.append(...inline(runs))
  if (!el.firstChild) el.append(h('br')) // an empty line needs something to put the caret on
  return el
}

function build(blocks: Block[]): Node[] {
  const out: Node[] = []
  let lists: (HTMLUListElement | HTMLOListElement)[] = [] // open lists, outermost first
  for (const b of blocks) {
    if (b.type === 'bullet' || b.type === 'number' || b.type === 'check') {
      const tag = b.type === 'number' ? 'OL' : 'UL'
      lists.length = Math.min(lists.length, b.level + 1)
      if (lists[b.level] && lists[b.level]!.tagName !== tag) lists.length = b.level
      while (lists.length <= b.level) {
        const list = document.createElement(tag.toLowerCase() as 'ul' | 'ol')
        const parent = lists[lists.length - 1]
        if (parent) (parent.lastElementChild ?? parent).append(list)
        else out.push(list)
        lists.push(list)
      }
      const li = filled(h('li'), b.runs)
      if (b.type === 'check') li.dataset.check = b.done ? 'done' : 'todo'
      lists[b.level]!.append(li)
      continue
    }
    lists = []
    if (b.type === 'code') out.push(h('pre', b.text || h('br')))
    else if (b.type === 'table') out.push(h('table', h('tbody', ...b.rows.map((r) => h('tr', ...r.map((c) => filled(h('td'), c)))))))
    else if (b.type === 'image') out.push(h('p', picture(b.name)))
    else out.push(filled(h(b.type === 'quote' ? 'blockquote' : b.type), b.runs))
  }
  return out
}

function picture(name: string): HTMLImageElement {
  const img = h('img')
  img.dataset.name = name
  img.alt = t('Bild')
  return img
}

// ───── DOM to blocks ─────
const BLOCK = /^(P|DIV|H[1-6]|BLOCKQUOTE|UL|OL|LI|PRE|TABLE|FIGURE)$/

function marksOf(el: HTMLElement, m: Omit<Run, 'text'>): Omit<Run, 'text'> {
  const next = { ...m }
  const tag = el.tagName
  if (tag === 'B' || tag === 'STRONG' || /^(bold|[6-9]00)$/.test(el.style.fontWeight)) next.b = true
  if (tag === 'I' || tag === 'EM' || el.style.fontStyle === 'italic') next.i = true
  if (tag === 'U' || el.style.textDecorationLine.includes('underline')) next.u = true
  if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL' || el.style.textDecorationLine.includes('line-through')) next.s = true
  if (tag === 'CODE') next.code = true
  if (tag === 'A') next.href = el.getAttribute('href') ?? undefined
  return next
}

type LineMaker = (runs: Run[]) => Block
// Reads one block element: every <br> ends a line, nested blocks are read on their own.
function lines(el: Node, make: LineMaker, out: Block[], level: number): void {
  let runs: Run[] = []
  let made = false
  const flush = () => { out.push(make(runs)); runs = []; made = true }
  const walk = (node: Node, m: Omit<Run, 'text'>): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? '').replace(/ /g, ' ').replace(/[​\n\r]/g, '')
      if (text) runs.push({ ...m, text })
      return
    }
    if (!(node instanceof HTMLElement)) return
    if (node.tagName === 'BR') { if (node.nextSibling) flush(); return } // a trailing <br> only holds the line open
    if (node.tagName === 'IMG') {
      const name = node.dataset.name ?? ''
      if (runs.length) flush()
      if (NAME.test(name)) { out.push({ type: 'image', name }); made = true }
      return
    }
    if (BLOCK.test(node.tagName)) { if (runs.length) flush(); block(node, out, level); made = true; return }
    for (const c of node.childNodes) walk(c, marksOf(node, m))
  }
  for (const c of el.childNodes) walk(c, {})
  if (runs.length || !made) flush()
}

function list(el: Element, out: Block[], level: number): void {
  for (const child of el.children) {
    if (child.tagName === 'UL' || child.tagName === 'OL') { list(child, out, level + 1); continue } // how "indent" nests
    const li = child as HTMLElement
    const nested = [...li.children].filter((c) => c.tagName === 'UL' || c.tagName === 'OL')
    const own = li.cloneNode(true) as HTMLElement
    for (const c of [...own.children]) if (c.tagName === 'UL' || c.tagName === 'OL') c.remove()
    const check = li.dataset.check
    lines(own, (runs) => (check ? { type: 'check', level, done: check === 'done', runs } : { type: el.tagName === 'OL' ? 'number' : 'bullet', level, runs }), out, level)
    for (const n of nested) list(n, out, level + 1)
  }
}

function block(el: HTMLElement, out: Block[], level = 0): void {
  const tag = el.tagName
  if (tag === 'UL' || tag === 'OL') list(el, out, level)
  else if (tag === 'PRE') out.push({ type: 'code', text: el.innerText.replace(/\n$/, '') })
  else if (tag === 'TABLE') {
    const rows = [...(el as HTMLTableElement).rows].map((r) => [...r.cells].map((c) => {
      const got: Block[] = []
      lines(c, (runs) => ({ type: 'p', runs }), got, level)
      return got.flatMap((b, i) => (b.type === 'p' ? (i ? [{ text: ' ' }, ...b.runs] : b.runs) : []))
    }))
    if (rows.length) out.push({ type: 'table', rows })
  } else {
    const type = tag === 'H1' ? 'h1' : /^H[2-6]$/.test(tag) ? 'h2' : tag === 'BLOCKQUOTE' ? 'quote' : 'p'
    // bold inside a heading is what the heading looks like anyway
    lines(el, (runs) => ({ type, runs: type === 'h1' || type === 'h2' ? runs.map(({ b: _b, ...r }) => r) : runs }), out, level)
  }
}

function read(root: HTMLElement): string {
  const out: Block[] = []
  let loose: Node[] = [] // text typed straight into the root belongs to one line
  const flush = () => {
    if (!loose.length) return
    const p = h('p', ...loose.map((n) => n.cloneNode(true)))
    block(p, out)
    loose = []
  }
  for (const n of root.childNodes) {
    if (n instanceof HTMLElement && BLOCK.test(n.tagName)) { flush(); block(n, out) }
    else if (n.nodeName === 'BR') { if (loose.length) flush(); else out.push({ type: 'p', runs: [] }) }
    else loose.push(n)
  }
  flush()
  return serialize(out).replace(/\n+$/, '')
}

// ───── the editor ─────
export function createEditor(root: HTMLElement, o: Options) {
  root.contentEditable = 'true'
  root.setAttribute('role', 'textbox')
  root.setAttribute('aria-multiline', 'true')
  root.setAttribute('aria-label', o.label)
  root.classList.add('rich')
  const changed = () => { mark(); o.onChange() }
  const mark = () => root.toggleAttribute('data-empty', !root.textContent && !root.querySelector('img, table, ul, ol, h1, h2, blockquote, pre'))
  const exec = (command: string, value?: string): void => {
    document.execCommand('defaultParagraphSeparator', false, 'p')
    document.execCommand('styleWithCSS', false, 'false') // tags, not style attributes: the CSP forbids those
    document.execCommand(command, false, value)
  }

  const caret = (): Node | null => { const s = getSelection(); return s && s.rangeCount && root.contains(s.anchorNode) ? s.anchorNode : null }
  const inside = <T extends HTMLElement>(sel: string): T | null => {
    const n = caret()
    const e = n instanceof Element ? n : n?.parentElement
    const hit = e?.closest<T>(sel) ?? null
    return hit && root.contains(hit) && hit !== root ? hit : null
  }
  const put = (node: Node): void => { const r = document.createRange(); r.selectNodeContents(node); r.collapse(true); getSelection()?.removeAllRanges(); getSelection()?.addRange(r) }
  const ensureCaret = (): void => {
    if (caret()) return
    root.focus()
    const r = document.createRange()
    r.selectNodeContents(root)
    r.collapse(false)
    getSelection()?.removeAllRanges()
    getSelection()?.addRange(r)
  }

  const listKind = (): ListKind | null => {
    const li = inside('li')
    if (!li) return null
    return li.dataset.check ? 'check' : li.parentElement?.tagName === 'OL' ? 'number' : 'bullet'
  }

  function toggleList(kind: ListKind): void {
    ensureCaret()
    const now = listKind()
    const li = inside('li')
    if (now === kind) {
      if (li) delete li.dataset.check
      exec(kind === 'number' ? 'insertOrderedList' : 'insertUnorderedList')
    } else if (li && now !== 'number' && kind !== 'number') { // bullet and box share the list
      if (kind === 'check') li.dataset.check = 'todo'
      else delete li.dataset.check
    } else {
      if (li) delete li.dataset.check
      exec(kind === 'number' ? 'insertOrderedList' : 'insertUnorderedList')
      const made = inside('li')
      if (made && kind === 'check') made.dataset.check = 'todo'
    }
    changed()
  }

  function format(tag: Format): void {
    ensureCaret()
    if (inside('li')) toggleList(listKind()!)
    exec('formatBlock', `<${tag}>`)
    changed()
  }
  const current = (): Format => (inside('h1') ? 'h1' : inside('h2') ? 'h2' : inside('blockquote') ? 'blockquote' : inside('pre') ? 'pre' : 'p')

  function toggleBox(li: HTMLElement): void {
    li.dataset.check = li.dataset.check === 'done' ? 'todo' : 'done'
    changed()
  }

  // Tables and pictures are changed by hand: insertHTML mangles a table next to a list. So their Ctrl+Z is ours: it applies
  // while the sheet looks as that step left it, and otherwise the browser's own undo runs (which first takes back later typing).
  // shortcut: Ctrl+Y does not bring such a step back.
  const steps: { after: string; back: () => void }[] = []
  const look = (): string => root.innerHTML.replace(/ src="[^"]*"/g, '') // pictures load later
  function step(change: () => void, back: () => void): void {
    const s = getSelection()!
    const node = caret(), offset = s.anchorOffset
    change()
    steps.push({ after: look(), back: () => { back(); if (node?.isConnected) s.collapse(node, offset) } })
    changed()
  }
  function insertBlock(el: HTMLElement, inner?: () => Node): void {
    ensureCaret()
    let at = caret()!
    while (at !== root && at.parentNode !== root) at = at.parentNode!
    const next = filled(h('p'), [])
    const blank = at instanceof HTMLParagraphElement && !at.textContent && !at.querySelector('img, table, ul, ol') ? at : null
    step(() => {
      if (at === root) root.append(el, next)
      else if (blank) blank.replaceWith(el, next)
      else (at as ChildNode).after(el, next)
      put(inner?.() ?? next)
    }, () => { if (blank) el.before(blank); el.remove(); next.remove() })
  }
  function insertTable(): void {
    const row = () => h('tr', filled(h('td'), []), filled(h('td'), []))
    const table = h('table', h('tbody', row(), row()))
    insertBlock(table, () => table.querySelector('td')!)
  }
  function editTable(what: 'row' | 'column' | 'delete-row' | 'delete-column'): void {
    const cell = inside<HTMLTableCellElement>('td')
    const table = cell?.closest('table')
    if (!cell || !table) return
    let row = (cell.parentElement as HTMLTableRowElement).rowIndex
    let col = cell.cellIndex
    const next = table.cloneNode(true) as HTMLTableElement // the old table stays whole for Ctrl+Z
    if (what === 'row') { const r = next.insertRow(++row); for (let i = 0; i < next.rows[0]!.cells.length; i++) r.insertCell().append(h('br')) }
    else if (what === 'column') { col++; for (const r of next.rows) r.insertCell(col).append(h('br')) }
    else if (what === 'delete-row') next.deleteRow(row)
    else for (const r of next.rows) r.deleteCell(col)
    const gone = !next.rows.length || !next.rows[0]!.cells.length
    const parent = table.parentNode!, after = table.nextSibling
    step(() => {
      if (gone) { table.remove(); return }
      table.replaceWith(next)
      const r = next.rows[Math.min(row, next.rows.length - 1)]!
      put(r.cells[Math.min(col, r.cells.length - 1)]!)
    }, () => { if (gone) parent.insertBefore(table, after); else next.replaceWith(table) })
  }

  async function showPictures(): Promise<void> {
    for (const img of root.querySelectorAll<HTMLImageElement>('img[data-name]:not([src])')) {
      const src = await o.image(img.dataset.name!)
      if (src) img.src = src
      else img.alt = t('Bild liegt auf dem anderen Gerät')
    }
  }
  async function addPicture(file: Blob): Promise<void> {
    const data = await new Promise<string>((resolve) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.readAsDataURL(file) })
    const name = await o.addImage(data)
    if (!NAME.test(name)) return
    insertBlock(h('p', picture(name)))
    void showPictures()
  }

  // "# ", "- ", "1. ", "> " and "[] " at the start of a line format it, the way notes apps do.
  function rules(): void {
    const line = inside('li') ?? inside('p, div')
    const node = caret()
    if (!line || !node || inside('td, pre')) return
    const before = document.createRange()
    before.selectNodeContents(line)
    before.setEnd(node, getSelection()!.anchorOffset)
    const typed = before.toString().replace(/ /g, ' ')
    const hit: (() => void) | null = /^\[ ?\] $/.test(typed) ? () => toggleList('check')
      : line.tagName === 'LI' ? null
      : typed === '# ' ? () => format('h1') : typed === '## ' ? () => format('h2') : typed === '> ' ? () => format('blockquote')
      : typed === '- ' || typed === '* ' ? () => toggleList('bullet') : /^1\. $/.test(typed) ? () => toggleList('number') : null
    if (!hit) return
    const s = getSelection()!
    s.removeAllRanges()
    s.addRange(before)
    exec('delete')
    if (!caret()) put(line)
    hit()
  }

  root.addEventListener('input', (e) => {
    const type = (e as InputEvent).inputType
    if (type === 'insertText' && (e as InputEvent).data === ' ') rules()
    if (type === 'insertParagraph') { const li = inside('li'); if (li?.dataset.check === 'done' && !li.textContent) li.dataset.check = 'todo' }
    changed()
  })
  root.addEventListener('keydown', (e) => {
    const li = inside('li')
    const last = steps[steps.length - 1]
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && last && look() === last.after) { e.preventDefault(); steps.pop(); last.back(); changed() }
    else if (e.key === 'Enter' && e.ctrlKey && li?.dataset.check) { e.preventDefault(); toggleBox(li) }
    else if (e.key === 'Enter' && !e.shiftKey && inside('blockquote') && !inside('blockquote')!.textContent) { e.preventDefault(); format('p') }
    else if (e.key === 'Tab' && li) { e.preventDefault(); exec(e.shiftKey ? 'outdent' : 'indent'); changed() }
    else if (e.key === 'Tab' && inside('td')) {
      const cells = [...inside('td')!.closest('table')!.querySelectorAll('td')]
      const at = cells.indexOf(inside<HTMLTableCellElement>('td')!) + (e.shiftKey ? -1 : 1)
      if (at < 0) return
      e.preventDefault()
      if (at >= cells.length) { editTable('row'); put([...inside('td')!.closest('table')!.querySelectorAll('td')][at]!) } else put(cells[at]!)
    }
  })
  root.addEventListener('mousedown', (e) => {
    const li = (e.target as Element).closest<HTMLElement>('li[data-check]')
    if (!li || e.button !== 0 || e.clientX - li.getBoundingClientRect().left > 22 || root.contentEditable !== 'true') return
    e.preventDefault()
    toggleBox(li)
  })
  root.addEventListener('click', (e) => {
    const a = (e.target as Element).closest('a')
    if (!a) return
    e.preventDefault()
    const url = a.getAttribute('href') ?? ''
    if (/^(https?:\/\/|mailto:)/i.test(url)) o.open(url)
  })
  // Chromium's own plain text drops the list markers, so a copy that touches a list writes them itself.
  const copy = (e: ClipboardEvent): boolean => {
    const s = getSelection()
    if (!caret() || !s || s.isCollapsed) return false
    const range = s.getRangeAt(0)
    let part: Node = range.cloneContents()
    const at = range.commonAncestorContainer
    let around = at instanceof Element ? at : at.parentElement!
    const wrap = (el: Element) => { const w = el.cloneNode(false); w.appendChild(part); part = w }
    const li = /^(UL|OL)$/.test(around.tagName) ? null : around.closest('li')
    if (li && root.contains(li) && (range.toString() === li.textContent || (part as DocumentFragment).querySelector('li'))) { wrap(li); around = li.parentElement! }
    if (/^(UL|OL)$/.test(around.tagName)) wrap(around)
    const box = h('div', part)
    if (!box.querySelector('li')) return false
    e.preventDefault()
    e.clipboardData?.setData('text/plain', plainText(parse(read(box))))
    e.clipboardData?.setData('text/html', box.innerHTML)
    return true
  }
  root.addEventListener('copy', copy)
  root.addEventListener('cut', (e) => { if (copy(e)) exec('delete') })
  root.addEventListener('paste', (e) => {
    e.preventDefault()
    const image = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'))?.getAsFile()
    if (image) void addPicture(image)
    else exec('insertText', e.clipboardData?.getData('text/plain') ?? '')
  })
  root.addEventListener('drop', (e) => {
    const image = [...(e.dataTransfer?.files ?? [])].find((f) => f.type.startsWith('image/'))
    const text = e.dataTransfer?.getData('text/plain') ?? ''
    e.preventDefault()
    if (image) void addPicture(image)
    else if (text) { ensureCaret(); exec('insertText', text) }
  })

  return {
    root,
    getMarkdown: (): string => read(root),
    setMarkdown(md: string): void {
      steps.length = 0
      root.replaceChildren(...build(md ? parse(md) : []))
      if (!root.firstChild) root.append(filled(h('p'), []))
      mark()
      void showPictures()
    },
    focus: (): void => { root.focus(); if (!caret()) ensureCaret() },
    command(name: 'bold' | 'italic' | 'underline' | 'strikeThrough'): void { ensureCaret(); exec(name); changed() },
    toggleList,
    format,
    insertTable,
    editTable,
    addPicture,
    state: () => ({
      bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'), strikeThrough: document.queryCommandState('strikeThrough'),
      list: listKind(), format: current(), table: !!inside('td'),
    }),
  }
}
