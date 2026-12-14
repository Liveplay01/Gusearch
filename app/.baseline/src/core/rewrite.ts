// Address rewrites: "reddit.com" always opens as "old.reddit.com", a video site as a privacy-friendly front end. Pure.
// One pass over the first matching rule, host only, so a rule can never loop and the path, query and #section stay as they are.
export type Rewrite = { match: string; to: string }

const HOST = /^(?=.{1,253}$)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/

const bare = (h: string): string => h.toLowerCase().replace(/^www\./, '')

export function validateRewrite(raw: unknown): { rewrite?: Rewrite; error?: string } {
  const o = raw as Record<string, unknown>
  if (!o || typeof o !== 'object' || Array.isArray(o)) return { error: 'erwartet einen Eintrag mit match und to' }
  for (const k of Object.keys(o)) if (k !== 'match' && k !== 'to') return { error: `Unbekannter Schlüssel ${k}` }
  const match = typeof o.match === 'string' ? bare(o.match.trim()) : ''
  const to = typeof o.to === 'string' ? o.to.trim().toLowerCase() : ''
  if (!HOST.test(match)) return { error: 'match: erwartet eine Website wie "reddit.com"' }
  if (!HOST.test(to)) return { error: 'to: erwartet eine Website wie "old.reddit.com"' }
  if (bare(to) === match) return { error: 'to: muss eine andere Website sein als match' }
  return { rewrite: { match, to } }
}

/** The address with its host swapped by the first rule that names it (with or without www). Other addresses come back unchanged. */
export function applyRewrite(url: string, rules: Rewrite[]): string {
  if (!rules.length || !/^https?:\/\//i.test(url)) return url
  let u: URL
  try { u = new URL(url) } catch { return url }
  const host = bare(u.hostname)
  const r = rules.find((x) => x.match === host)
  if (!r) return url
  u.hostname = r.to
  return u.toString()
}
