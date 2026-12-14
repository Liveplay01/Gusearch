// Merging two changed versions of the same data. Pure.

/** JSON with sorted keys: equal data gives equal text. */
export const stable = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x))

const same = (a: unknown, b: unknown) => stable(a) === stable(b)
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const itemKey = (x: unknown): string => (isObject(x) ? String(x.id ?? x.u ?? x.url ?? stable(x)) : stable(x))

// `base` is what both sides started from. `mine` is the newer side: it wins where both changed the same thing.
function merge3(base: unknown, mine: unknown, theirs: unknown): unknown {
  if (same(mine, theirs)) return mine
  if (mine === undefined) return same(theirs, base) ? undefined : theirs // an edit beats a deletion
  if (theirs === undefined) return same(mine, base) ? undefined : mine
  if (same(mine, base)) return theirs
  if (same(theirs, base)) return mine
  const list = Array.isArray(mine) && Array.isArray(theirs)
  if (!list && !(isObject(mine) && isObject(theirs))) return mine
  const map = (v: unknown) => new Map<string, unknown>(Array.isArray(v) ? v.map((x) => [itemKey(x), x]) : isObject(v) ? Object.entries(v) : [])
  const b = map(base), m = map(mine), t = map(theirs)
  const merged = [...new Set([...m.keys(), ...t.keys()])].flatMap((k) => {
    const v = merge3(b.get(k), m.get(k), t.get(k))
    return v === undefined ? [] : [[k, v] as const]
  })
  return list ? merged.map(([, v]) => v) : Object.fromEntries(merged)
}

/** Two versions of a JSON file, entry by entry. Undefined when one of them is not JSON: then the file travels as a whole. */
export function mergeJson(base: string | undefined, mine: string, theirs: string): string | undefined {
  try {
    return JSON.stringify(merge3(base === undefined ? undefined : JSON.parse(base), JSON.parse(mine), JSON.parse(theirs)), null, 1)
  } catch { return undefined }
}

/** What this device changed while a sync pass ran (`before` → `current`) stays on top of the pass's result. */
export function keepEdits<T>(before: T[], current: T[], synced: T[], key: (x: T) => string): T[] {
  if (same(before, current)) return synced
  const was = new Map(before.map((x) => [key(x), x])), now = new Map(current.map((x) => [key(x), x]))
  const out = new Map(synced.map((x) => [key(x), x]))
  for (const [k, x] of now) if (!same(was.get(k), x)) out.set(k, x)
  for (const k of was.keys()) if (!now.has(k)) out.delete(k)
  // Moved here meanwhile: this device's order counts for what it holds.
  if (same([...was.keys()].filter((k) => now.has(k)), [...now.keys()].filter((k) => was.has(k)))) return [...out.values()]
  const at = new Map([...now.keys()].map((k, i) => [k, i]))
  return [...out].sort(([a], [b]) => (at.get(a) ?? at.size) - (at.get(b) ?? at.size)).map(([, x]) => x)
}
