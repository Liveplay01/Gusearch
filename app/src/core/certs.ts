// Bad certificates: which pages may be opened all the same, and what the error page offers. Pure.

/** The host of an entry or address: lower case, without "www."; '' if it is none. IP addresses and names without a dot count. */
export function siteHost(entry: string): string {
  const s = entry.trim().toLowerCase()
  if (!s || /\s/.test(s)) return ''
  try {
    const h = new URL(s.includes('://') ? s : `https://${s}`).hostname.replace(/^www\./, '')
    return /^([a-z0-9._-]+|\[[0-9a-f:.]+\])$/.test(h) ? h : ''
  } catch { return '' }
}

/** The hosts of a comma list (privacy.cert_exceptions). Only the named host itself, not its subdomains. */
export const parseSites = (raw: string): string[] => raw.split(',').map(siteHost).filter(Boolean)

export const validSiteList = (v: unknown): boolean => typeof v === 'string' && v.length <= 600 && v.split(',').every((s) => !s.trim() || !!siteHost(s))

/** 'cert': the certificate can be let through. 'http': there is no working https, the unencrypted address can be tried. */
export function bypassFor(desc: string, url: string): 'cert' | 'http' | undefined {
  if (!/^https:/i.test(url)) return undefined
  const d = desc.toUpperCase()
  if (d.includes('CERT_')) return 'cert'
  return d.includes('SSL') || d.includes('CONNECTION_REFUSED') ? 'http' : undefined
}
