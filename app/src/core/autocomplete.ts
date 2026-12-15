// Inline completion for the address bar: type "netflix.com/bro", the field can complete a frequent page. Pure.
import type { Bookmarks, History } from './history.ts'

// Sites that complete even on a fresh profile with no history. Most visited sites of the user always win over these.
const TOP_SITES = [
  'google.com', 'youtube.com', 'wikipedia.org', 'github.com', 'amazon.de', 'amazon.com', 'apple.com', 'microsoft.com', 'netflix.com',
  'reddit.com', 'facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'linkedin.com', 'whatsapp.com', 'spotify.com', 'twitch.tv',
  'ebay.de', 'ebay.com', 'paypal.com', 'duckduckgo.com', 'bing.com', 'yahoo.com', 'gmail.com', 'outlook.com', 'live.com', 'office.com',
  'icloud.com', 'dropbox.com', 'wetter.com', 'spiegel.de', 'zeit.de', 'tagesschau.de', 'heise.de', 'golem.de', 'chip.de', 'bild.de',
  'web.de', 'gmx.de', 't-online.de', 'otto.de', 'zalando.de', 'idealo.de', 'kleinanzeigen.de', 'deepl.com', 'dict.cc', 'leo.org',
  'stackoverflow.com', 'npmjs.com', 'developer.mozilla.org', 'openstreetmap.org', 'maps.google.com', 'translate.google.com',
  'chatgpt.com', 'claude.ai', 'anthropic.com', 'openai.com', 'discord.com', 'telegram.org', 'tiktok.com', 'pinterest.com',
  'notion.so', 'figma.com', 'canva.com', 'vercel.com', 'cloudflare.com', 'mozilla.org', 'archive.org', 'imdb.com', 'booking.com',
]

const bare = (host: string): string => host.toLowerCase().replace(/^www\./, '')

/**
 * The text the field should show for what was typed, or null. Only the end grows: the typed part is kept as typed.
 * Full URLs from history are ranked by visits and recency; bookmarks and common hosts are fallbacks.
 */
export function completeInline(typed: string, src: { history: History; bookmarks: Bookmarks; now: number }): string | null {
  if (!typed || typed !== typed.trimStart() || /\s/.test(typed)) return null
  const m = /^((?:https?:\/\/)?(?:www\.)?)([^\s]*)$/i.exec(typed)
  if (!m || !m[2]) return null
  const head = m[1] ?? ''
  const want = m[2].toLowerCase()
  const typedHost = want.split(/[/?#]/, 1)[0] ?? ''
  if (!typedHost || /^[\d.]+$/.test(typedHost) || typedHost.endsWith('.') && typedHost.length < 4) return null

  const scores = new Map<string, number>()
  const bump = (address: string, score: number, allowSingleLetter: boolean): void => {
    const candidate = bare(address)
    if (!candidate.includes('.') || !candidate.startsWith(want) || candidate === want) return
    if (typedHost.length === 1 && !allowSingleLetter) return
    scores.set(candidate, (scores.get(candidate) ?? 0) + score)
  }
  for (const { visit, address } of src.history.autocompleteMatches(want)) {
    const typed = Math.log2((visit.typedCount ?? 0) + 1) * 1.5
    bump(address, typed + Math.log2(visit.n + 1) + 2 / (1 + (src.now - visit.ts) / 86_400_000), visit.n > 1 || (visit.typedCount ?? 0) > 0)
  }
  for (const b of src.bookmarks.all()) {
    try {
      const url = new URL(b.u)
      if (url.protocol !== 'http:' && url.protocol !== 'https:') continue
      const path = `${url.pathname === '/' ? '' : url.pathname}${url.search}${url.hash}`
      bump(`${url.hostname}${path}`.toLowerCase().replace(/^www\./, ''), 4, true)
    } catch { /* malformed bookmarks are not completion candidates */ }
  }
  TOP_SITES.forEach((h, i) => bump(h, 0.5 - i * 0.001, false))

  let best = ''
  let top = -Infinity
  for (const [address, score] of scores) if (score > top || (score === top && address.length < best.length)) { best = address; top = score }
  return best ? typed + best.slice(want.length) : null
}
