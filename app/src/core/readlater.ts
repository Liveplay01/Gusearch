// The reading list: pages saved for later, newest first. Pure.
export type ReadItem = { u: string; t: string; ts: number }

export const MAX_READ = 500

export function parseReadLater(raw: unknown): ReadItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((x): x is ReadItem => !!x && typeof x.u === 'string' && /^https?:/i.test(x.u) && typeof x.t === 'string' && typeof x.ts === 'number')
    .slice(0, MAX_READ)
}

export function addRead(list: ReadItem[], url: string, title: string, ts: number): ReadItem[] {
  if (!/^https?:/i.test(url)) return list
  return [{ u: url, t: title.slice(0, 200), ts }, ...list.filter((x) => x.u !== url)].slice(0, MAX_READ)
}

export function removeRead(list: ReadItem[], url: string): ReadItem[] {
  return list.filter((x) => x.u !== url)
}
