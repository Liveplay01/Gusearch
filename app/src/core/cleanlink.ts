// Strips tracking parameters from a link. Only an explicit list is removed, so no link can break because of it. Pure.
const EXACT = new Set([
  'fbclid', 'gclid', 'gclsrc', 'dclid', 'msclkid', 'yclid', 'twclid', 'ttclid', 'igshid', 'li_fat_id',
  'mc_eid', 'mc_cid', '_hsenc', '_hsmi', 'mkt_tok', 'vero_id', 'wickedid', 'oly_enc_id', 'oly_anon_id', 's_cid',
])

const tracking = (name: string): boolean => {
  const n = name.toLowerCase()
  return n.startsWith('utm_') || EXACT.has(n)
}

// Returns the very same string when nothing was removed, so callers can compare with ===.
export function cleanUrl(url: string): string {
  if (!/^https?:\/\//i.test(url)) return url
  const hash = url.indexOf('#')
  const head = hash < 0 ? url : url.slice(0, hash)
  const tail = hash < 0 ? '' : url.slice(hash)
  const q = head.indexOf('?')
  if (q < 0) return url
  const old = head.slice(q + 1).split('&').filter((p) => p !== '')
  const kept = old.filter((p) => !tracking(p.split('=')[0] ?? ''))
  if (kept.length === old.length) return url
  return head.slice(0, q) + (kept.length ? '?' + kept.join('&') : '') + tail
}
