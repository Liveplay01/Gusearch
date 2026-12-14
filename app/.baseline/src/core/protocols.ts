// Which links a page may follow on its own, and which need a question first. Pure.
export type SchemeClass = 'web' | 'internal' | 'ask' | 'blocked'

const INTERNAL = new Set(['about:', 'blob:', 'data:', 'file:', 'filesystem:', 'devtools:', 'chrome-extension:', 'view-source:', 'chrome:', 'chrome-error:', 'chrome-untrusted:'])
// Handlers that run code or open a shell on the machine: never launched from a web page, not even after a question.
const BLOCKED = new Set(['javascript:', 'vbscript:', 'ms-msdt:', 'search-ms:', 'search:', 'ms-search:', 'ms-officecmd:', 'ms-appinstaller:', 'ms-cxh:', 'ms-cxh-full:', 'ms-settings-airplanemode:', 'shell:', 'ie.http:', 'jar:', 'ms-browser-extension:'])

export function schemeOf(url: string): string | null {
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(url.trim())
  return m ? m[1]!.toLowerCase() + ':' : null
}

export function classifyScheme(url: string): SchemeClass {
  const s = schemeOf(url)
  if (!s) return 'blocked'
  if (s === 'http:' || s === 'https:') return 'web'
  if (s === 'mailto:') return 'ask' // normally caught earlier and sent to webmail; the rest of the world asks
  if (INTERNAL.has(s)) return 'internal'
  if (BLOCKED.has(s)) return 'blocked'
  return 'ask'
}

// "zoommtg://x" -> "zoommtg". For the question dialog.
export function schemeName(url: string): string {
  return (schemeOf(url) ?? '').replace(/:$/, '')
}
