// Gusearch's own PDF view. Main injects this into the PDF's own tab (main/pdfview.ts), in an isolated world: the address
// stays the PDF's, and marking, margin notes and find-in-page see ordinary text. A note's text never comes here.
import { getDocument, GlobalWorkerOptions, TextLayer, type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist'
import jbig2 from 'pdfjs-dist/wasm/jbig2.wasm'
import openjpeg from 'pdfjs-dist/wasm/openjpeg.wasm'
import qcms from 'pdfjs-dist/wasm/qcms_bg.wasm'

declare const PDF_WORKER: string // the worker's source (build.mjs)

const WASM: Record<string, Uint8Array> = { 'jbig2.wasm': jbig2, 'openjpeg.wasm': openjpeg, 'qcms_bg.wasm': qcms }
// Image decoders for scanned documents come out of this bundle: nothing is fetched from anywhere.
// shortcut: no CMaps and no standard fonts (2.4 MB). Some CJK PDFs need them; "Original" shows those.
class Bundled {
  async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
    const data = WASM[filename]
    if (!data) throw new Error(`not bundled: ${filename}`)
    return data.slice()
  }
}

export type Options = { dark: boolean; en: boolean }
type Page = { n: number; page: PDFPageProxy; box: HTMLDivElement; canvas: HTMLCanvasElement; w: number; drawn: number; job: Promise<void> | null }

const CSS_PER_PT = 96 / 72
const ORIGINAL = '#gus-original'
const pages: Page[] = []
let zoom = 1 // on top of "fits the width"
let scale = CSS_PER_PT
let text: Promise<void> = Promise.resolve()

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), props)

async function load(): Promise<PDFDocumentProxy> {
  const res = await fetch(location.href, { credentials: 'include', cache: 'force-cache' })
  if (!res.ok && res.status !== 0) throw new Error(`HTTP ${res.status}`) // file: answers with 0
  const data = new Uint8Array(await res.arrayBuffer())
  GlobalWorkerOptions.workerPort ??= new Worker(URL.createObjectURL(new Blob([PDF_WORKER], { type: 'text/javascript' })), { type: 'module' })
  const task = getDocument({ data, BinaryDataFactory: Bundled, useWorkerFetch: false, wasmUrl: 'gus:/', enableXfa: false })
  task.onPassword = () => { void task.destroy() } // the built-in viewer asks for the password
  return task.promise
}

function draw(p: Page): void {
  if (p.drawn === scale || p.job) return
  const at = scale
  const viewport = p.page.getViewport({ scale: at * Math.min(devicePixelRatio, 2) })
  const canvas = el('canvas')
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  p.job = p.page.render({ canvas, viewport }).promise.then(() => {
    p.canvas.replaceWith(canvas)
    p.canvas = canvas
    p.drawn = at
  }).catch((e) => console.warn('pdf page:', e)).finally(() => { p.job = null; if (at !== scale) draw(p) })
}

// Pages near the window are painted, the rest give their memory back.
const near = new Set<Element>()
const watcher = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const p = pages[Number((e.target as HTMLElement).dataset.page) - 1]!
    if (e.isIntersecting) { near.add(e.target); draw(p) } else {
      near.delete(e.target)
      p.canvas.width = p.canvas.height = 0
      p.drawn = 0
    }
  }
}, { rootMargin: '150% 0px' })

/** Every page at once, for printing. */
export async function renderAll(): Promise<void> {
  watcher.disconnect()
  for (const p of pages) { draw(p); await p.job }
}

async function links(pdf: PDFDocumentProxy, p: Page, jump: (n: number) => void): Promise<void> {
  const viewport = p.page.getViewport({ scale: 1 })
  for (const a of await p.page.getAnnotations()) {
    if (a.subtype !== 'Link' || !(a.url || a.dest)) continue
    const [x1, y1] = viewport.convertToViewportPoint(a.rect[0], a.rect[1]) as [number, number]
    const [x2, y2] = viewport.convertToViewportPoint(a.rect[2], a.rect[3]) as [number, number]
    const link = el('a', { href: a.url ?? '#' })
    if (!a.url) link.addEventListener('click', (e) => {
      e.preventDefault()
      void (async () => {
        const dest = typeof a.dest === 'string' ? await pdf.getDestination(a.dest) : a.dest
        if (dest?.[0]) jump((typeof dest[0] === 'object' ? await pdf.getPageIndex(dest[0]) : dest[0]) + 1)
      })()
    })
    link.setAttribute('aria-label', a.url ?? 'Link')
    const pct = (v: number, of: number) => `${(v / of) * 100}%`
    Object.assign(link.style, { left: pct(Math.min(x1, x2), viewport.width), top: pct(Math.min(y1, y2), viewport.height), width: pct(Math.abs(x2 - x1), viewport.width), height: pct(Math.abs(y2 - y1), viewport.height) })
    p.box.append(link)
  }
}

/** Replaces Chromium's viewer in this tab. false: it stays (no PDF, asked for, or the file could not be read). */
export async function show(o: Options): Promise<boolean> {
  if (document.contentType !== 'application/pdf' || location.hash === ORIGINAL || document.getElementById('gus-pdf')) return false
  let pdf: PDFDocumentProxy
  try { pdf = await load() } catch (e) { console.warn('pdf view:', e); return false }

  documentPrint = pdf.fingerprints[0] ?? ''
  const root = el('main', { id: 'gus-pdf' })
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n)
    const view = page.getViewport({ scale: 1 })
    const box = el('div', { className: 'gus-page' })
    box.dataset.page = String(n)
    box.style.width = `calc(var(--total-scale-factor) * ${view.width}px)`
    box.style.height = `calc(var(--total-scale-factor) * ${view.height}px)`
    const canvas = el('canvas', { width: 0, height: 0 })
    box.append(canvas)
    root.append(box)
    pages.push({ n, page, box, canvas, w: view.width, drawn: 0, job: null })
  }

  // ───── the bar ─────
  const t = (de: string, en: string) => (o.en ? en : de)
  const bar = el('div', { className: 'gus-bar' })
  bar.setAttribute('role', 'toolbar')
  const field = el('input', { type: 'text', inputMode: 'numeric', value: '1' })
  field.setAttribute('aria-label', t('Seite', 'Page'))
  const count = el('span', { textContent: `/ ${pdf.numPages}` })
  const button = (label: string, title: string, run: () => void) => {
    const b = el('button', { type: 'button', textContent: label, title })
    b.setAttribute('aria-label', title)
    b.addEventListener('click', run)
    return b
  }
  const percent = el('output')
  const original = button('Original', t('Im Chromium-Viewer öffnen: drucken, Formulare, zeichnen', 'Open in the Chromium viewer: print, forms, drawing'), () => {
    location.replace(location.href.split('#')[0] + ORIGINAL)
    location.reload()
  })
  bar.append(field, count, button('−', t('Verkleinern', 'Zoom out'), () => zoomTo(zoom / 1.2)), percent, button('+', t('Vergrößern', 'Zoom in'), () => zoomTo(zoom * 1.2)), original)

  document.documentElement.classList.add('gus-pdf')
  document.documentElement.classList.toggle('gus-dark', o.dark)
  // Chromium's viewer sits in a closed shadow root on the body, out of reach: only a new body gets rid of it.
  const body = el('body')
  body.append(root, bar)
  document.body.replaceWith(body)
  const info = (await pdf.getMetadata().catch(() => null))?.info as { Title?: string } | undefined
  document.title = info?.Title || decodeURIComponent(location.pathname.split('/').pop() ?? '') || 'PDF' // the tab's name, and a note's source

  // ───── size, place ─────
  const key = `gus-pdf:${location.pathname}${location.search}`
  const fit = (): number => Math.min(CSS_PER_PT, Math.max(120, document.documentElement.clientWidth - 32) / Math.max(...pages.map((p) => p.w)))
  // The page in the middle of the window, and how far down it that line is.
  const here = (): { p: number; y: number } => {
    const mid = innerHeight / 2
    const p = pages.find((x) => x.box.getBoundingClientRect().bottom > mid) ?? pages.at(-1)!
    const r = p.box.getBoundingClientRect()
    return { p: p.n, y: (mid - r.top) / r.height }
  }
  const go = (at: { p: number; y: number }): void => {
    const box = pages[Math.max(0, Math.min(pages.length, at.p) - 1)]!.box
    scrollTo(0, box.offsetTop + box.offsetHeight * at.y - innerHeight / 2)
  }
  const jump = (n: number): void => { pages[Math.max(1, Math.min(pages.length, n)) - 1]!.box.scrollIntoView() }
  function size(): void {
    scale = fit() * zoom
    root.style.setProperty('--total-scale-factor', String(scale))
    percent.textContent = `${Math.round((scale / CSS_PER_PT) * 100)} %`
    for (const box of near) draw(pages[Number((box as HTMLElement).dataset.page) - 1]!)
  }
  function zoomTo(z: number): void {
    const at = here()
    zoom = Math.max(0.25, Math.min(5, z))
    size()
    go(at)
    save()
  }
  const save = (): void => { try { localStorage.setItem(key, JSON.stringify({ ...here(), z: zoom })) } catch { /* storage is off for this site */ } }
  let was: { p: number; y: number; z: number } | null = null
  try { was = JSON.parse(localStorage.getItem(key) ?? 'null') } catch { /* nothing kept */ }
  if (was && Number.isFinite(was.z)) zoom = was.z
  size()
  if (was && was.p > 1) go(was)
  else scrollTo(0, 0)
  field.value = String(here().p)

  let timer: number | undefined
  addEventListener('scroll', () => {
    if (document.activeElement !== field) field.value = String(here().p)
    clearTimeout(timer)
    timer = window.setTimeout(save, 300)
  }, { passive: true })
  field.addEventListener('focus', () => field.select())
  field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { jump(Number(field.value) || 1); field.blur() } })
  field.addEventListener('blur', () => { field.value = String(here().p) })
  // the window narrows when the notes open beside it; the place read before stays
  let at = here()
  addEventListener('scroll', () => { if (document.documentElement.clientWidth === width) at = here() }, { passive: true })
  let width = document.documentElement.clientWidth
  new ResizeObserver(() => { if (document.documentElement.clientWidth === width) return; width = document.documentElement.clientWidth; size(); go(at) }).observe(document.documentElement)
  for (const p of pages) watcher.observe(p.box)

  // From pdf.js: while the button is down, the empty room of a page takes the pointer. Without that, a drag into the gap
  // between two paragraphs jumps far down the page.
  root.addEventListener('mousedown', (e) => { if (e.button === 0) root.classList.add('selecting') })
  const released = () => root.classList.remove('selecting')
  addEventListener('pointerup', released)
  addEventListener('blur', released)

  // The text of every page, not only the visible ones: marked passages and find-in-page need it.
  // shortcut: all pages up front; build it per page once someone reads thousand-page files.
  text = (async () => {
    for (const p of pages) {
      const layer = el('div', { className: 'textLayer' })
      p.box.append(layer)
      const content = await p.page.getTextContent()
      if (!content.items.some((i) => 'str' in i && i.str.trim())) blank.push(p.n)
      await new TextLayer({ textContentSource: content, container: layer, viewport: p.page.getViewport({ scale: 1 }) }).render()
      layer.append(el('div', { className: 'endOfContent' }))
      await links(pdf, p, jump)
    }
  })().catch((e) => console.warn('pdf text:', e))
  return true
}

let documentPrint = ''
export const print = (): string => documentPrint

// Scanned documents: a page without text gets the words the recognition reads in its picture, invisible like real text.
const blank: number[] = []
export const blankPages = (): number[] => blank.slice(0, 40)

export async function pageImage(n: number): Promise<string> {
  const p = pages[n - 1]
  if (!p) return ''
  const viewport = p.page.getViewport({ scale: 2 })
  const canvas = el('canvas', { width: Math.floor(viewport.width), height: Math.floor(viewport.height) })
  await p.page.render({ canvas, viewport }).promise
  return canvas.toDataURL('image/png')
}

export function addText(n: number, lines: { t: string; x: number; y: number; w: number; h: number }[][]): void {
  const p = pages[n - 1]
  const layer = p?.box.querySelector('.textLayer')
  if (!layer) return
  const height = p!.page.getViewport({ scale: 1 }).height
  const measure = el('canvas').getContext('2d')!
  for (const words of lines) for (const w of words) {
    const span = el('span', { textContent: `${w.t} ` })
    const size = w.h * height
    measure.font = `${size}px sans-serif`
    span.style.cssText = `left:${w.x * 100}%;top:${w.y * 100}%;font-family:sans-serif;font-size:calc(var(--total-scale-factor) * ${size}px);transform:scaleX(${(w.w * p!.w) / Math.max(1, measure.measureText(w.t).width)})`
    layer.insertBefore(span, layer.querySelector('.endOfContent'))
  }
}

/** Done when every page has its text. */
export const textReady = (): Promise<void> => text
