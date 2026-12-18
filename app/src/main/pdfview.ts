// Puts Gusearch's PDF view (pdfview/view.ts) or picture view (imgview/view.ts) into the tab that shows such a file.
// Isolated world: the site's scripts never meet it.
import type { WebContents } from 'electron'
import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Action } from '../imgview/view.ts'
import { PDF_VIEWER } from '../core/dusk.ts'

const WORLD = 1077 // not 999: that one is the preload's
let script: string | undefined
let style: string | undefined

const run = (wc: WebContents, code: string): Promise<unknown> => (wc.isDestroyed() ? Promise.resolve(false) : wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]))

// Chromium adds its viewer some time after the document is there. Ours must come after it, or it lands on top of ours.
async function viewerThere(wc: WebContents): Promise<void> {
  for (let i = 0; i < 60 && !wc.isDestroyed(); i++) {
    if (wc.mainFrame.framesInSubtree.some((f) => f.url.startsWith(PDF_VIEWER))) return
    await new Promise((done) => setTimeout(done, 50))
  }
}

/** false: not a PDF, or Chromium's viewer stays. */
export async function showPdfView(wc: WebContents, dark: boolean, en: boolean): Promise<boolean> {
  try {
    if (await run(wc, 'document.contentType') !== 'application/pdf') return false
    script ??= readFileSync(join(__dirname, 'pdfview.js'), 'utf8')
    style ??= readFileSync(join(__dirname, 'pdfview.css'), 'utf8')
    await viewerThere(wc)
    const css = await wc.insertCSS(style)
    const shown = await run(wc, `${script};\ngusPdf.show(${JSON.stringify({ dark, en })})`)
    if (shown !== true) await wc.removeInsertedCSS(css)
    return shown === true
  } catch (e) {
    console.warn('pdf view:', e)
    return false
  }
}

export const pdfTextReady = (wc: WebContents): Promise<unknown> => run(wc, 'gusPdf.textReady()').catch(() => {})
/** Printing and saving need every page painted, not only the visible ones. */
export const pdfRenderAll = (wc: WebContents): Promise<unknown> => run(wc, 'typeof gusPdf === "object" && gusPdf.renderAll()').catch(() => {})
export const pdfSetDark = (wc: WebContents, dark: boolean): void => { void run(wc, `document.querySelector('#gus-pdf, #gus-img') && document.documentElement.classList.toggle('gus-dark', ${dark})`).catch(() => {}) }
/** The PDF's own id (from pdf.js): the same for a downloaded or renamed copy. */
export const pdfPrint = (wc: WebContents): Promise<unknown> => run(wc, 'gusPdf.print()').catch(() => '')
/** Pages without any text of their own, as pictures, for the text recognition. */
export const pdfBlankPages = (wc: WebContents): Promise<unknown> => run(wc, 'gusPdf.blankPages()').catch(() => [])
export const pdfPageImage = (wc: WebContents, n: number): Promise<unknown> => run(wc, `gusPdf.pageImage(${n})`).catch(() => '')
export const pdfAddText = (wc: WebContents, n: number, lines: unknown): Promise<unknown> => run(wc, `gusPdf.addText(${n}, ${JSON.stringify(lines)})`).catch(() => {})

const PICTURE_MAX = 25 * 1024 * 1024
let imageScript: string | undefined
let imageStyle: string | undefined

export const fingerprint = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex').slice(0, 32)

async function pictureBytes(wc: WebContents, url: string): Promise<Buffer | null> {
  if (url.startsWith('file:')) {
    const file = fileURLToPath(url.split('#')[0]!)
    return statSync(file).size > PICTURE_MAX ? null : readFileSync(file)
  }
  if (!/^https?:/i.test(url)) return null
  const res = await wc.session.fetch(url.split('#')[0]!, { cache: 'force-cache', credentials: 'include' })
  if (!res.ok || Number(res.headers.get('content-length') ?? 0) > PICTURE_MAX) return null
  const bytes = Buffer.from(await res.arrayBuffer())
  return bytes.length > PICTURE_MAX ? null : bytes
}

/** The picture view. null: not a picture it takes over (SVG and GIF move or are text), and the plain view stays. */
export async function showImageView(wc: WebContents, dark: boolean, en: boolean, ocr: boolean): Promise<{ print: string } | null> {
  try {
    const type = String(await run(wc, 'document.contentType'))
    if (!/^image\/(png|jpeg|webp|bmp|avif)$/.test(type) || String(await run(wc, 'location.hash')) === '#gus-original') return null
    const url = wc.getURL()
    const bytes = await pictureBytes(wc, url)
    if (!bytes || wc.isDestroyed() || wc.getURL() !== url) return null
    imageScript ??= readFileSync(join(__dirname, 'imgview.js'), 'utf8')
    imageStyle ??= readFileSync(join(__dirname, 'imgview.css'), 'utf8')
    let name = basename(new URL(url).pathname)
    try { name = decodeURIComponent(name) } catch { /* a stray %: the raw name will do */ }
    const css = await wc.insertCSS(imageStyle)
    const shown = await run(wc, `${imageScript};\ngusImg.show(${JSON.stringify({ data: `data:${type};base64,${bytes.toString('base64')}`, dark, en, ocr, name: name || 'Bild' })})`)
    if (shown !== true) { await wc.removeInsertedCSS(css); return null }
    return { print: fingerprint(bytes) }
  } catch (e) {
    console.warn('picture view:', e)
    return null
  }
}

/** What the person asks for in the picture view, one after the other, until the page is gone. */
export async function pictureActions(wc: WebContents, handle: (a: Action) => Promise<void> | void): Promise<void> {
  const url = wc.getURL()
  while (!wc.isDestroyed() && wc.getURL() === url) {
    const a = await run(wc, 'gusImg.next()').catch(() => null) as Action | null
    if (!a || wc.isDestroyed() || wc.getURL() !== url) return // a page left behind never answers, or answers too late
    await handle(a)
  }
}

export type Picture = { bytes: Buffer; type: string }
/** The bytes behind a picture's address: a file, a web address or a data address. */
export async function fileBytes(wc: WebContents, src: string): Promise<Picture | null> {
  try {
    const data = /^data:(image\/[a-z+.-]+);base64,/i.exec(src)
    if (data) return src.length > PICTURE_MAX * 1.4 ? null : { bytes: Buffer.from(src.slice(data[0].length), 'base64'), type: data[1]! }
    const bytes = await pictureBytes(wc, src)
    return bytes ? { bytes, type: '' } : null
  } catch (e) {
    console.warn('picture:', e)
    return null
  }
}
/** PNG of any picture the engine can show (main reads only PNG and JPEG): decoded in the page's isolated world. */
export async function asPng(wc: WebContents, p: Picture): Promise<Buffer | null> {
  if (p.bytes.subarray(1, 4).toString() === 'PNG') return p.bytes
  const out = await run(wc, `(async () => {
    const b = await createImageBitmap(new Blob([Uint8Array.from(atob(${JSON.stringify(p.bytes.toString('base64'))}), (c) => c.charCodeAt(0))]))
    const c = Object.assign(document.createElement('canvas'), { width: b.width, height: b.height })
    c.getContext('2d').drawImage(b, 0, 0)
    return c.toDataURL('image/png')
  })()`).catch(() => null)
  return typeof out === 'string' && out.startsWith('data:image/png;base64,') ? Buffer.from(out.slice(22), 'base64') : null
}
