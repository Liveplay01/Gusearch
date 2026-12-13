// Finds a kept passage in the text of a page again. Self-contained on purpose: the page script carries its source.

/** [start, end) of `quote` in `full`. White space is ignored; of several hits the one whose surroundings fit best wins. */
export function locate(full: string, quote: string, prefix?: string, suffix?: string): [number, number] | null {
  const strip = (s: string) => {
    let out = ''
    const at: number[] = []
    for (let i = 0; i < s.length; i++) {
      const c = s[i]!
      if (/\s/.test(c)) continue
      const low = c.toLowerCase()
      out += low.length === 1 ? low : c
      at.push(i)
    }
    return { out, at }
  }
  const hay = strip(full)
  const needle = strip(quote).out
  const before = strip(prefix ?? '').out
  const after = strip(suffix ?? '').out
  if (needle.length < 2) return null
  let best = -1
  let bestScore = -1
  for (let i = hay.out.indexOf(needle); i >= 0; i = hay.out.indexOf(needle, i + 1)) {
    let score = 0
    for (let k = 1; k <= before.length && hay.out[i - k] === before[before.length - k]; k++) score++
    for (let k = 0; k < after.length && hay.out[i + needle.length + k] === after[k]; k++) score++
    if (score > bestScore) { best = i; bestScore = score }
  }
  return best < 0 ? null : [hay.at[best]!, hay.at[best + needle.length - 1]! + 1]
}
