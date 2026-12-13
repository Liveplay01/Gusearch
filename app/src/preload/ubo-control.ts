// Bundled into uBlock Origin (dist/ubo/js/gusearch.js, see build.mjs): the two switches of the shield, the per-site
// exceptions, and Gusearch's header rules. The rules live here because Electron ignores an extension's webRequest
// listeners as soon as the app registers one of its own on the same session.
// @ts-expect-error uBlock's own module, resolved inside the extension
import µb from './background.js'
// @ts-expect-error same
import { filteringBehaviorChanged } from './broadcast.js'
import { signInUa } from '../core/signin.ts'
import { isThirdParty } from '../core/urltools.ts'
import type { AdblockState } from '../main/adblock.ts'

declare const chrome: any
const ADS = ['ublock-filters', 'ublock-quick-fixes', 'easylist']
const TRACKERS = ['ublock-privacy', 'easyprivacy']
const BOTH = ['plowe-0'] // Peter Lowe's list mixes ads and trackers
const SAFETY = ['user-filters', 'ublock-unbreak', 'ublock-badware', 'urlhaus-1']

let opts: AdblockState | null = null
const pages = new Map<number, string>() // tab -> address of its page, for the third-party test

chrome.webRequest.onBeforeSendHeaders.addListener((d: { url: string; type: string; tabId: number; requestHeaders: { name: string; value?: string }[] }) => {
  if (d.type === 'main_frame') pages.set(d.tabId, d.url)
  if (!opts) return
  let headers = d.requestHeaders
  const set = (name: string, value: string) => { headers = [...headers.filter((h) => h.name.toLowerCase() !== name.toLowerCase()), { name, value }] }
  const ua = signInUa(d.url, opts.ua)
  if (ua) set('User-Agent', ua)
  if (opts.gpc) set('Sec-GPC', '1')
  // No cookies to a site other than the one in the address bar. Top-level navigations always carry theirs.
  const top = pages.get(d.tabId)
  if (opts.cookies && d.type !== 'main_frame' && top && isThirdParty(d.url, top)) headers = headers.filter((h) => h.name.toLowerCase() !== 'cookie')
  return { requestHeaders: headers }
}, { urls: ['http://*/*', 'https://*/*'] }, ['blocking', 'requestHeaders', 'extraHeaders'])

;(self as unknown as { gusearch: (s: AdblockState) => Promise<void> }).gusearch = async (state) => {
  opts = state
  await µb.isReadyPromise
  const on = state.ads || state.trackers
  const want = new Set<string>(on ? µb.selectedFilterLists : [])
  for (const [keys, use] of [[ADS, state.ads], [TRACKERS, state.trackers], [BOTH, state.ads && state.trackers], [SAFETY, on]] as const) {
    for (const key of keys) { if (use) want.add(key); else want.delete(key) }
  }
  const have: string[] = µb.selectedFilterLists
  if (want.size !== have.length || have.some((k) => !want.has(k))) {
    await µb.saveSelectedFilterLists([...want])
    await µb.loadFilterLists()
  }
  µb.trustedSites.fromText([...µb.defaultTrustedSiteDirectives, ...state.off].join('\n'))
  µb.saveWhitelist()
  filteringBehaviorChanged()
}
