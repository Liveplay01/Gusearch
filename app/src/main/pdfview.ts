// Puts Gusearch's PDF view (pdfview/view.ts) into a tab that shows a PDF. Isolated world: the site's scripts never meet it.
import type { WebContents } from 'electron'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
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
export const pdfSetDark = (wc: WebContents, dark: boolean): void => { void run(wc, `document.getElementById('gus-pdf') && document.documentElement.classList.toggle('gus-dark', ${dark})`).catch(() => {}) }
