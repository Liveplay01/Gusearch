// Text in pictures, read by the recognition Windows brings along: nothing leaves the machine. The module runs inside
// Gusearch (@napi-rs/system-ocr): no helper program is started and no file is written, so nothing for a virus scanner
// to take for a script at work.
import { app } from 'electron'
import { createRequire } from 'node:module'

export type OcrWord = { t: string; x: number; y: number; w: number; h: number } // place and size as parts of the picture, 0 to 1
export type OcrResult = { text: string; lines: OcrWord[][] }

type Engine = typeof import('@napi-rs/system-ocr')
let engine: Engine | null | undefined // loaded on first use: most sessions never read a picture

function load(): Engine | null {
  if (engine === undefined) {
    try { engine = process.platform === 'win32' ? createRequire(import.meta.url)('@napi-rs/system-ocr') as Engine : null }
    catch (e) { console.warn('ocr:', e); engine = null }
  }
  return engine
}

let queue: Promise<unknown> = Promise.resolve() // one at a time: a scanned document would otherwise take every core

/** null: no Windows, no recognition language, or a picture the engine refuses (above 10000 px). */
export function readPicture(png: Buffer): Promise<OcrResult | null> {
  const run = async (): Promise<OcrResult | null> => {
    const ocr = load()
    if (!ocr) return null
    const language = app.getPreferredSystemLanguages()[0]
    // the module reads English when told nothing: the person's own language first
    const found = await ocr.recognize(png, undefined, language ? [language] : undefined)
      .catch(() => ocr.recognize(png))
      .catch((e: unknown) => { console.warn('ocr:', e instanceof Error ? e.message.split('\n')[0] : e); return null })
    if (!found) return null
    const lines = found.lines.filter((l) => l.text.trim()).map(({ text, boundingBox: b }) => [{ t: text, x: b.x, y: b.y, w: b.width, h: b.height }])
    return { text: lines.map((l) => l[0]!.t).join('\n').slice(0, 50_000), lines }
  }
  const next = queue.then(run, run)
  queue = next
  return next
}
