// Focus timer: for a while, a list of distracting websites is closed. Pure.
export const DEFAULT_BLOCK = 'youtube.com, reddit.com, x.com, twitter.com, facebook.com, instagram.com, tiktok.com, twitch.tv'

/** The hosts of a comma list: lower case, no scheme, no path, no "www.". Bad entries drop out. */
export function parseHosts(raw: string): string[] {
  return raw.split(',').map((s) => s.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '')).filter((h) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(h))
}

/** Is this address on the list (the host itself or any of its subdomains)? */
export function isBlocked(url: string, hosts: string[]): boolean {
  let h = ''
  try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) return false; h = u.hostname.toLowerCase().replace(/^www\./, '') } catch { return false }
  return hosts.some((x) => h === x || h.endsWith(`.${x}`))
}

/** "noch 12 Min." or "noch 40 s" */
export function remainingText(until: number, now: number): string {
  const s = Math.max(0, Math.ceil((until - now) / 1000))
  return s >= 90 ? `noch ${Math.ceil(s / 60)} Min.` : `noch ${s} s`
}

export const validHostList = (v: unknown): boolean => typeof v === 'string' && v.length <= 600 && (v.trim() === '' || (parseHosts(v).length > 0 && v.split(',').filter((s) => s.trim()).length === parseHosts(v).length))
