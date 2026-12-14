// Per-site rules from [[sites]] in config.toml. Pure.
export type SiteRule = { match: string; zoom_percent?: number; css?: string; dark?: boolean; js?: boolean; ua?: string }

const UA_PRESETS: Record<string, string> = {
  mobile: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
}

export function resolveUa(ua: string | undefined): string | undefined {
  if (!ua) return undefined
  return UA_PRESETS[ua.toLowerCase()] ?? ua
}

export function hostMatches(host: string, pattern: string): boolean {
  const p = pattern.toLowerCase().replace(/^\*\./, '')
  const h = host.toLowerCase()
  return h === p || h.endsWith('.' + p)
}

// All matching rules apply in file order: later zoom wins, css is concatenated.
export function rulesFor(url: string, rules: SiteRule[]): { zoom?: number; css: string; dark: boolean; js?: boolean; ua?: string } {
  let host: string
  try { host = new URL(url).hostname } catch { return { zoom: undefined, css: '', dark: false } }
  let zoom: number | undefined
  let dark = false
  let js: boolean | undefined
  let ua: string | undefined
  const css: string[] = []
  for (const r of rules) {
    if (!hostMatches(host, r.match)) continue
    if (r.zoom_percent !== undefined) zoom = r.zoom_percent
    if (r.dark !== undefined) dark = r.dark
    if (r.js !== undefined) js = r.js
    if (r.ua !== undefined) ua = resolveUa(r.ua)
    if (r.css) css.push(r.css)
  }
  return { zoom, css: css.join('\n'), dark, ...(js !== undefined ? { js } : {}), ...(ua !== undefined ? { ua } : {}) }
}

export function validateSite(raw: unknown): { rule?: SiteRule; error?: string } {
  const o = raw as Record<string, unknown>
  if (!o || typeof o !== 'object') return { error: 'erwartet einen Eintrag mit match = "…"' }
  if (typeof o.match !== 'string' || !/^(\*\.)?[a-z0-9.-]+\.[a-z]{2,}$|^localhost$|^\d{1,3}(\.\d{1,3}){3}$/i.test(o.match)) return { error: 'match: erwartet eine Domain wie example.com' }
  const rule: SiteRule = { match: o.match }
  if (o.zoom_percent !== undefined) {
    if (!Number.isInteger(o.zoom_percent) || (o.zoom_percent as number) < 30 || (o.zoom_percent as number) > 500) return { error: 'zoom_percent: ganze Zahl von 30 bis 500' }
    rule.zoom_percent = o.zoom_percent as number
  }
  if (o.css !== undefined) {
    if (typeof o.css !== 'string' || o.css.length > 20000) return { error: 'css: Text bis 20000 Zeichen' }
    rule.css = o.css
  }
  if (o.dark !== undefined) {
    if (typeof o.dark !== 'boolean') return { error: 'dark: erwartet true oder false' }
    rule.dark = o.dark
  }
  if (o.js !== undefined) {
    if (typeof o.js !== 'boolean') return { error: 'js: erwartet true oder false' }
    rule.js = o.js
  }
  if (o.ua !== undefined) {
    if (typeof o.ua !== 'string' || !o.ua.trim() || o.ua.length > 400) return { error: 'ua: Text (z. B. "mobile", "firefox" oder eigener User-Agent)' }
    rule.ua = o.ua.trim()
  }
  for (const k of Object.keys(o)) if (!['match', 'zoom_percent', 'css', 'dark', 'js', 'ua'].includes(k)) return { error: `Unbekannter Schlüssel ${k}` }
  return { rule }
}
