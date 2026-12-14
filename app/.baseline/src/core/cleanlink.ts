// Strips tracking parameters from a link. Only an explicit list is removed, so no link can break because of it. Pure.
const EXACT = new Set([
  'fbclid', 'gclid', 'gclsrc', 'dclid', 'msclkid', 'yclid', 'twclid', 'ttclid', 'igshid', 'li_fat_id',
  'mc_eid', 'mc_cid', '_hsenc', '_hsmi', 'mkt_tok', 'vero_id', 'wickedid', 'oly_enc_id', 'oly_anon_id', 's_cid',
  'gbraid', 'wbraid', 'igsh', 'mibextid', 'epik', 'rb_clickid', 'sc_cid', '_ga', '_gl', 'gad_source', 'gad_campaignid', 'fb_action_ids', 'fb_action_types', 'fb_source', 'fb_ref',
  'ref_src', 'ref_url', 'pk_campaign', 'pk_kwd', 'pk_source', 'pk_medium', 'matomo_campaign', 'trk', 'trkid', 'trkcampaign', 'at_medium', 'at_campaign', 'cmpid', 'ocid', 'spm', 'scm', 'si_src', 'hsa_acc', 'hsa_cam', 'hsa_grp', 'hsa_ad',
  'sr_share', 'share_id', 'xtor', 'zanpid', 'irclickid', 'cjevent', 'cjdata', 'wt_mc', 'dm_i',
])

// Parameters that are tracking only on one site (elsewhere "si" or "t" may be a real setting).
const BY_HOST: [RegExp, Set<string>][] = [
  [/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/, new Set(['si', 'pp', 'feature', 'ab_channel', 'embeds_referring_euri', 'source_ve_path'])],
  [/(^|\.)(spotify\.com|open\.spotify\.com)$/, new Set(['si', 'nd', 'dlsi'])],
  [/(^|\.)(twitter\.com|x\.com)$/, new Set(['s', 't', 'ref_src', 'ref_url'])],
  [/(^|\.)(amazon\.[a-z.]+)$/, new Set(['tag', 'linkcode', 'linkid', 'creative', 'creativeasin', 'camp', 'pd_rd_i', 'pd_rd_r', 'pd_rd_w', 'pd_rd_wg', 'pf_rd_i', 'pf_rd_m', 'pf_rd_p', 'pf_rd_r', 'pf_rd_s', 'pf_rd_t', 'qid', 'sr', 'sprefix', 'crid'])],
  [/(^|\.)(reddit\.com)$/, new Set(['share_id', 'utm_name', 'rdt'])],
  [/(^|\.)(linkedin\.com)$/, new Set(['trackingid', 'refid', 'trk', 'originalsubdomain', 'lipi', 'midtoken', 'midsig'])],
  [/(^|\.)(instagram\.com|facebook\.com|fb\.com|threads\.net)$/, new Set(['igsh', 'igshid', 'fbclid', 'mibextid', 'hc_ref', 'sfnsn', '__tn__', '__cft__'])],
]

const tracking = (name: string, host: string): boolean => {
  const n = name.toLowerCase()
  if (n.startsWith('utm_') || n.startsWith('hsa_') || n.startsWith('pk_') || EXACT.has(n)) return true
  for (const [re, set] of BY_HOST) if (re.test(host) && set.has(n)) return true
  return false
}

// "Redirector" links: the real target is in a parameter and the redirector only counts the click.
const WRAPPERS: [RegExp, string, string?][] = [
  [/^(www\.)?google\.[a-z.]+$/, 'q', '/url'],
  [/^(www\.)?google\.[a-z.]+$/, 'url', '/url'],
  [/^l\.facebook\.com$/, 'u', '/l.php'],
  [/^lm\.facebook\.com$/, 'u', '/l.php'],
  [/^(www\.)?youtube\.com$/, 'q', '/redirect'],
  [/^out\.reddit\.com$/, 'url'],
  [/^(www\.)?linkedin\.com$/, 'url', '/safety/go/'],
  [/^l\.instagram\.com$/, 'u'],
  [/^(www\.)?bing\.com$/, 'u', '/ck/a'],
  [/^steamcommunity\.com$/, 'url', '/linkfilter/'],
  [/^(www\.)?slack-redir\.net$/, 'url', '/link'],
  [/^(www\.)?t\.umblr\.com$/, 'z', '/redirect'],
]

/** The real address behind a redirector link, or null. Only http(s) targets count. */
export function unwrapRedirect(url: string): string | null {
  let u: URL
  try { u = new URL(url) } catch { return null }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  for (const [host, param, path] of WRAPPERS) {
    if (!host.test(u.hostname.toLowerCase())) continue
    if (path && !u.pathname.startsWith(path)) continue
    const target = u.searchParams.get(param)
    if (target && /^https?:\/\//i.test(target)) return target
  }
  return null
}

// Returns the very same string when nothing was removed, so callers can compare with ===.
export function cleanUrl(url: string): string {
  if (!/^https?:\/\//i.test(url)) return url
  const real = unwrapRedirect(url)
  if (real) return cleanUrl(real) // one hop is enough: a redirector pointing to a redirector is rare, and the recursion ends because each hop is shorter
  const hash = url.indexOf('#')
  const head = hash < 0 ? url : url.slice(0, hash)
  const tail = hash < 0 ? '' : url.slice(hash)
  const q = head.indexOf('?')
  if (q < 0) return url
  let host = ''
  try { host = new URL(head).hostname.toLowerCase() } catch { /* leave host empty: only the general list applies */ }
  const old = head.slice(q + 1).split('&').filter((p) => p !== '')
  const kept = old.filter((p) => !tracking(p.split('=')[0] ?? '', host))
  if (kept.length === old.length) return url
  return head.slice(0, q) + (kept.length ? '?' + kept.join('&') : '') + tail
}
