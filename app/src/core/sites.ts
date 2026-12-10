// Per-site rules from [[sites]] in config.toml. Pure.
export type SiteRule = { match: string; zoom_percent?: number; css?: string }

export function hostMatches(host: string, pattern: string): boolean {
  const p = pattern.toLowerCase().replace(/^\*\./, '')
  const h = host.toLowerCase()
  return h === p || h.endsWith('.' + p)
}

// All matching rules apply in file order: later zoom wins, css is concatenated.
export function rulesFor(url: string, rules: SiteRule[]): { zoom?: number; css: string } {
  let host: string
  try { host = new URL(url).hostname } catch { return { zoom: undefined, css: '' } }
  let zoom: number | undefined
  const css: string[] = []
  for (const r of rules) {
    if (!hostMatches(host, r.match)) continue
    if (r.zoom_percent !== undefined) zoom = r.zoom_percent
    if (r.css) css.push(r.css)
  }
  return { zoom, css: css.join('\n') }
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
  for (const k of Object.keys(o)) if (!['match', 'zoom_percent', 'css'].includes(k)) return { error: `Unbekannter Schlüssel ${k}` }
  return { rule }
}
