// Gusearch's picture view: the picture of this tab with an editor. Main injects it (main/pdfview.ts) into an isolated
// world, like the PDF view: the address stays the picture's, note boxes are ordinary marks on top of it. The picture's
// bytes come from main, so no page rule and no tainted canvas gets in the way. The original is never written.
export type Options = { data: string; dark: boolean; en: boolean; ocr: boolean; name: string }
export type Action =
  | { type: 'copy' | 'save' | 'note' | 'ocr'; data: string }
  | { type: 'area'; area: [number, number, number, number] }
  | { type: 'menu'; open: boolean } // the shell puts the notebook and the margin notes beside the picture, or takes them away

type Tool = 'area' | 'crop' | 'arrow' | 'rect' | 'pen' | 'text' | 'redact'
type Point = [number, number]
type Shape = { k: Exclude<Tool, 'area'>; a: Point; b: Point; path?: Point[]; text?: string }

const ORIGINAL = '#gus-original'
const INK = '#E8651A'
const waiting: Action[] = []
let wake: ((a: Action) => void) | null = null
const emit = (a: Action): void => { if (wake) { wake(a); wake = null } else waiting.push(a) }
/** The next thing the person asked for. Main waits on this: the view has no channel of its own. */
export const next = (): Promise<Action> => {
  const a = waiting.shift()
  return a ? Promise.resolve(a) : new Promise((done) => { wake = done })
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), props)

export async function show(o: Options): Promise<boolean> {
  if (!document.contentType.startsWith('image/') || location.hash === ORIGINAL || document.getElementById('gus-img')) return false
  let picture: ImageBitmap
  try { picture = await createImageBitmap(await (await (async () => {
    const [head, body] = o.data.split(',', 2) as [string, string]
    const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0))
    return new Response(new Blob([bytes], { type: head.slice(5, head.indexOf(';')) }))
  })()).blob()) } catch (e) { console.warn('picture view:', e); return false }
  const { width, height } = picture
  if (width * height > 40_000_000) return false // a canvas this size costs too much memory: the plain view stays

  const t = (de: string, en: string) => (o.en ? en : de)
  const root = el('main', { id: 'gus-img' })
  const shot = el('div', { className: 'gus-shot' })
  shot.style.aspectRatio = `${width} / ${height}`
  const base = el('canvas', { width, height })
  base.getContext('2d')!.drawImage(picture, 0, 0)
  const top = el('canvas', { width, height, className: 'gus-draw' })
  top.setAttribute('aria-label', o.name)
  shot.append(base, top)
  root.append(shot)

  // ───── drawing: a list of shapes over the untouched picture ─────
  const shapes: Shape[] = []
  let draft: Shape | null = null
  let tool: Tool | null = null
  const line = Math.max(2, Math.round(Math.max(width, height) / 300))
  const box = (s: { a: Point; b: Point }) => ({ x: Math.min(s.a[0], s.b[0]), y: Math.min(s.a[1], s.b[1]), w: Math.abs(s.b[0] - s.a[0]), h: Math.abs(s.b[1] - s.a[1]) })

  function paint(c: CanvasRenderingContext2D, s: Shape): void {
    c.strokeStyle = c.fillStyle = INK
    c.lineWidth = line
    c.lineCap = c.lineJoin = 'round'
    const r = box(s)
    if (s.k === 'redact') { c.fillStyle = '#000'; c.fillRect(r.x, r.y, r.w, r.h) } // solid: blurred text can be worked out again
    else if (s.k === 'rect') c.strokeRect(r.x, r.y, r.w, r.h)
    else if (s.k === 'pen') { c.beginPath(); s.path!.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke() }
    else if (s.k === 'arrow') {
      const angle = Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0])
      const head = line * 5
      c.beginPath(); c.moveTo(...s.a); c.lineTo(...s.b)
      for (const side of [-0.5, 0.5]) { c.moveTo(...s.b); c.lineTo(s.b[0] - head * Math.cos(angle + side), s.b[1] - head * Math.sin(angle + side)) }
      c.stroke()
    } else if (s.k === 'text') {
      c.font = `600 ${line * 7}px system-ui, sans-serif`
      c.textBaseline = 'top'
      c.lineWidth = line
      c.strokeStyle = '#fff'
      c.strokeText(s.text!, ...s.a)
      c.fillText(s.text!, ...s.a)
    }
  }
  const crop = () => shapes.findLast((s) => s.k === 'crop')
  function redraw(): void {
    const c = top.getContext('2d')!
    c.clearRect(0, 0, width, height)
    for (const s of draft ? [...shapes, draft] : shapes) if (s.k !== 'crop') paint(c, s)
    const cut = draft?.k === 'crop' ? draft : crop()
    if (cut) {
      const r = box(cut)
      c.fillStyle = 'rgba(0, 0, 0, .55)'
      c.beginPath(); c.rect(0, 0, width, height); c.rect(r.x, r.y, r.w, r.h); c.fill('evenodd')
    }
    if (draft && tool === 'area') { const r = box(draft); c.strokeStyle = INK; c.lineWidth = line; c.strokeRect(r.x, r.y, r.w, r.h) }
    undo.disabled = !shapes.length
  }

  const at = (e: PointerEvent): Point => {
    const r = top.getBoundingClientRect()
    return [Math.round(Math.min(width, Math.max(0, (e.clientX - r.left) * width / r.width))), Math.round(Math.min(height, Math.max(0, (e.clientY - r.top) * height / r.height)))]
  }
  top.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !tool) return
    e.preventDefault()
    const p = at(e)
    if (tool === 'text') return write(p)
    top.setPointerCapture(e.pointerId)
    draft = { k: tool === 'area' ? 'rect' : tool, a: p, b: p, ...(tool === 'pen' ? { path: [p] } : {}) }
  })
  top.addEventListener('pointermove', (e) => {
    if (!draft) return
    draft.b = at(e)
    draft.path?.push(draft.b)
    redraw()
  })
  top.addEventListener('pointerup', () => {
    const s = draft
    draft = null
    if (!s) return
    const r = box(s)
    const big = s.k === 'pen' ? s.path!.length > 1 : r.w > line * 2 || r.h > line * 2 // a click is no shape
    if (big && tool === 'area') { if (r.w > 0 && r.h > 0) emit({ type: 'area', area: [r.x / width, r.y / height, r.w / width, r.h / height] }); pick(null) }
    else if (big) shapes.push(s)
    redraw()
  })

  function write(p: Point): void {
    shot.querySelector('.gus-type')?.remove()
    const field = el('input', { type: 'text', className: 'gus-type', maxLength: 200 })
    field.setAttribute('aria-label', t('Text im Bild', 'Text in the picture'))
    field.style.left = `${(p[0] / width) * 100}%`
    field.style.top = `${(p[1] / height) * 100}%`
    let done = false
    const finish = (keep: boolean): void => {
      if (done) return
      done = true
      if (keep && field.value.trim()) shapes.push({ k: 'text', a: p, b: p, text: field.value.trim() })
      field.remove()
      redraw()
    }
    field.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') finish(true); else if (e.key === 'Escape') finish(false) })
    field.addEventListener('blur', () => finish(true))
    shot.append(field)
    field.focus()
  }

  // What is copied or saved: picture and shapes, cut to the crop.
  function flat(): string {
    const cut = crop()
    const r = cut ? box(cut) : { x: 0, y: 0, w: width, h: height }
    const out = el('canvas', { width: r.w, height: r.h })
    const c = out.getContext('2d')!
    c.translate(-r.x, -r.y)
    c.drawImage(picture, 0, 0)
    for (const s of shapes) if (s.k !== 'crop') paint(c, s)
    return out.toDataURL('image/png')
  }

  // ───── the bar ─────
  const bar = el('div', { className: 'gus-bar' })
  bar.setAttribute('role', 'toolbar')
  const button = (label: string, title: string, run: () => void, name = '') => {
    const b = el('button', { type: 'button', textContent: label, title })
    b.setAttribute('aria-label', title)
    if (name) b.dataset.act = name
    b.addEventListener('click', run)
    return b
  }
  const tools = new Map<Tool, HTMLButtonElement>()
  function pick(next: Tool | null): void {
    tool = next === tool ? null : next
    for (const [k, b] of tools) b.setAttribute('aria-pressed', String(k === tool))
    shot.classList.toggle('drawing', !!tool) // while drawing, note boxes let the pointer through
  }
  const toolButton = (k: Tool, label: string, title: string) => { const b = button(label, title, () => pick(k), k); b.setAttribute('aria-pressed', 'false'); tools.set(k, b); return b }
  const undo = button('↶', t('Rückgängig (Strg+Z)', 'Undo (Ctrl+Z)'), () => { shapes.pop(); redraw() }, 'undo')
  const zoom = button('1:1', t('Originalgröße ein/aus', 'Actual size on/off'), () => root.classList.toggle('gus-actual'), 'zoom')
  const sep = () => el('i')
  bar.append(
    toolButton('area', t('Stelle', 'Spot'), t('Notiz zu einer Bildstelle: Rechteck ziehen', 'Note on a part of the picture: drag a box')), sep(),
    toolButton('crop', t('Zuschneiden', 'Crop'), t('Zuschneiden', 'Crop')),
    toolButton('arrow', '➜', t('Pfeil', 'Arrow')),
    toolButton('rect', '▭', t('Rechteck', 'Box')),
    toolButton('pen', '✎', t('Stift', 'Pen')),
    toolButton('text', 'T', t('Text', 'Text')),
    toolButton('redact', t('Schwärzen', 'Black out'), t('Deckend schwärzen', 'Black out, solid')),
    undo, sep(),
    button(t('Kopieren', 'Copy'), t('Bild mit Änderungen kopieren', 'Copy the edited picture'), () => emit({ type: 'copy', data: flat() }), 'copy'),
    button(t('Speichern', 'Save'), t('Als Kopie in Downloads speichern', 'Save a copy to Downloads'), () => emit({ type: 'save', data: flat() }), 'save'),
    button(t('Zur Notiz', 'To note'), t('Bild mit Änderungen in eine Notiz legen', 'Put the edited picture into a note'), () => emit({ type: 'note', data: flat() }), 'note'),
    ...(o.ocr ? [button(t('Text lesen', 'Read text'), t('Text aus dem Bild kopieren', 'Copy the text in the picture'), () => emit({ type: 'ocr', data: flat() }), 'ocr')] : []),
    zoom,
    button('Original', t('Ohne Editor ansehen', 'View without the editor'), () => { location.replace(location.href.split('#')[0] + ORIGINAL); location.reload() }, 'original'),
  )
  // Folded at first: the picture as large as the window allows, one button in the corner.
  const more = button('', '', () => unfold(!document.documentElement.classList.contains('gus-open')), 'menu')
  function unfold(open: boolean): void {
    if (!open) { pick(null); shot.querySelector<HTMLInputElement>('.gus-type')?.blur() }
    document.documentElement.classList.toggle('gus-open', open)
    more.textContent = open ? '✕' : t('✎ Bearbeiten', '✎ Edit')
    more.title = open ? t('Einklappen (Esc)', 'Fold away (Esc)') : t('Werkzeuge und Notizen zeigen', 'Show tools and notes')
    more.setAttribute('aria-label', more.title)
    more.setAttribute('aria-expanded', String(open))
  }
  bar.prepend(more)
  unfold(false)
  more.addEventListener('click', () => emit({ type: 'menu', open: document.documentElement.classList.contains('gus-open') }))
  addEventListener('keydown', (e) => {
    if (e.key === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); shapes.pop(); redraw() }
    else if (e.key === 'Escape' && tool) pick(null)
    else if (e.key === 'Escape' && document.documentElement.classList.contains('gus-open')) more.click()
  })

  document.documentElement.classList.add('gus-img')
  document.documentElement.classList.toggle('gus-dark', o.dark)
  const body = el('body')
  body.append(root, bar)
  document.body.replaceWith(body) // Chromium's picture page listens on its own body: gone with it
  document.title = o.name
  root.style.setProperty('--gus-w', `${width}px`)
  root.style.setProperty('--gus-ratio', String(width / height))
  redraw()
  return true
}
