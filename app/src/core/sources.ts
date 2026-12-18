// Where a file on this disk came from: the page a download or a screenshot was made on. Pure; main keeps sources.json.
export type Source = { path: string; url: string; title: string; ts?: number }
const MAX_SOURCES = 1000

const key = (path: string): string => path.replace(/\//g, '\\').toLowerCase() // Windows paths

export function parseSources(raw: unknown): Source[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((s): s is Source => !!s && typeof s.path === 'string' && typeof s.url === 'string' && /^https?:/i.test(s.url) && typeof s.title === 'string').slice(0, MAX_SOURCES)
}
export function addSource(list: Source[], path: string, url: string, title: string, ts = Date.now()): Source[] {
  if (!/^https?:/i.test(url)) return list
  return [{ path, url: url.slice(0, 4096), title: title.slice(0, 200), ts }, ...list.filter((s) => key(s.path) !== key(path))].slice(0, MAX_SOURCES)
}
export const sourceOf = (list: Source[], path: string): Source | undefined => list.find((s) => key(s.path) === key(path))
