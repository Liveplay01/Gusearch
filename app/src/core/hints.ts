// Link hints (keyboard clicking): every clickable thing on the page gets a short label, typing it clicks.
// Labels are one or two letters from the home row first, so the common case is two quick keys. Pure.
export const HINT_ALPHABET = 'asdfghjklqwertyuiopzxcvbnm'

/** n distinct labels, none a prefix of another (typing one never has to wait for a second key). */
export function hintLabels(n: number, alphabet: string = HINT_ALPHABET): string[] {
  const a = alphabet.split('')
  if (n <= 0) return []
  if (n <= a.length) return a.slice(0, n)
  // as many letters as possible stand alone (one key); the rest are the first letter of two-letter labels. Capacity: singles + (L - singles) * L >= n
  const L = a.length
  let singles = L
  while (singles > 0 && singles + (L - singles) * L < n) singles--
  const out: string[] = a.slice(0, singles)
  for (const first of a.slice(singles)) for (const second of a) { if (out.length >= n) return out; out.push(first + second) }
  return out.slice(0, n)
}
