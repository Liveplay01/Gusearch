// The reading list: pages saved for later, newest first. Pure.
import { cleanUrl } from './cleanlink.ts'
import { visitKey } from './history.ts'
export type ReadItem = { u: string; t: string; ts: number }

export const MAX_READ = 500

export function parseReadLater(raw: unknown): ReadItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((x): x is ReadItem => !!x && typeof x.u === 'string' && /^https?:/i.test(x.u) && typeof x.t === 'string' && typeof x.ts === 'number')
    .slice(0, MAX_READ)
}

/** The same page however it was reached: no tracking parameters, no #section, no closing slash after the host. */
export function readKey(url: string): string {
  return visitKey(cleanUrl(url)).replace(/^(https?:\/\/[^/?#]+)\/$/i, '$1')
}

export function addRead(list: ReadItem[], url: string, title: string, ts: number): ReadItem[] {
  if (!/^https?:/i.test(url)) return list
  const key = readKey(url)
  const prev = list.find((x) => readKey(x.u) === key)
  // an older entry of the same page gives its title back when the new one has none
  return [{ u: visitKey(cleanUrl(url)), t: (title || prev?.t || '').slice(0, 200), ts }, ...list.filter((x) => readKey(x.u) !== key)].slice(0, MAX_READ)
}

export function removeRead(list: ReadItem[], url: string): ReadItem[] {
  const key = readKey(url)
  return list.filter((x) => x.u !== url && readKey(x.u) !== key)
}
