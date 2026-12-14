// Export: bookmarks as Netscape HTML (every browser reads it), history as JSON. Pure.
import type { Bookmark, Visit } from './history.ts'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

export function bookmarksToHtml(list: Bookmark[]): string {
  const rows = list.map((b) => `    <DT><A HREF="${esc(b.u)}" ADD_DATE="${Math.floor(b.ts / 1000)}">${esc(b.t || b.u)}</A>`).join('\n')
  return `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Lesezeichen</TITLE>\n<H1>Lesezeichen</H1>\n<DL><p>\n${rows}\n</DL><p>\n`
}

export function historyToJson(list: Visit[]): string {
  const rows = [...list].sort((a, b) => b.ts - a.ts).map((v) => ({ url: v.u, title: v.t, visits: v.n, lastVisit: new Date(v.ts).toISOString() }))
  return JSON.stringify(rows, null, 1)
}
