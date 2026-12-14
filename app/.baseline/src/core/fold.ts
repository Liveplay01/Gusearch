// Search that ignores case and accents: "aufraeumen" and "aufraumen" both find "Aufräumen", "cafe" finds "Café". Pure.

// ä -> ae style (how Germans type it on a keyboard without umlauts).
const fold2 = (s: string): string => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '')
// ä -> a style (the accent just dropped).
const fold1 = (s: string): string => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '')
// eslint-disable-next-line no-control-regex
const NON_ASCII = /[^\x00-\x7f]/

/** True when `hay` contains `word`, ignoring case and accents. The plain lowercase check goes first because it is the common hit. */
export function foldIncludes(hay: string, word: string): boolean {
  const h = hay.toLowerCase()
  const w = word.toLowerCase()
  if (h.includes(w)) return true
  if (!NON_ASCII.test(h) && !NON_ASCII.test(w) && !/(ae|oe|ue|ss)/.test(w)) return false // nothing to fold on either side
  return fold1(h).includes(fold1(w)) || fold2(h).includes(fold2(w))
}

/** A text prepared once for many searches: lowercase, and whether it needs the slow accent folding at all. */
export type Prepared = { text: string; lower: string; ascii: boolean; f1?: string; f2?: string }
export const prepare = (text: string): Prepared => ({ text, lower: text.toLowerCase(), ascii: !NON_ASCII.test(text) })
/** A query prepared once per keystroke instead of once per entry. */
export type Query = { w: string; plain: boolean; f1: string; f2: string }[]
export const prepareQuery = (ws: string[]): Query => ws.map((w) => ({ w, plain: !NON_ASCII.test(w) && !/(ae|oe|ue|ss)/.test(w), f1: fold1(w), f2: fold2(w) }))

/** Same answer as foldAll(p.text, words), but the lowercase and folded copies are made once per entry and ASCII texts skip the folding. */
export function foldAllPrepared(p: Prepared, q: Query): boolean {
  for (const x of q) {
    if (p.lower.includes(x.w)) continue // words() already lowercased the word
    if (p.ascii && x.plain) return false // nothing to fold on either side
    p.f1 ??= fold1(p.text)
    p.f2 ??= fold2(p.text)
    if (!p.f1.includes(x.f1) && !p.f2.includes(x.f2)) return false
  }
  return true
}

/** Every word of the query is in `hay`. */
export function foldAll(hay: string, words: string[]): boolean {
  return words.every((w) => foldIncludes(hay, w))
}

/** The query split into words, lowercased. */
export function words(q: string): string[] {
  return q.toLowerCase().split(/\s+/).filter(Boolean)
}
