// Inline completion for the address bar: type "appl", the field shows "apple.com" with "e.com" selected. Pure.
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

function hostOf(url: string): string {
  try { return new URL(url).hostname } catch { return '' }
}

/**
 * The text the field should show for what was typed, or null. Only the end grows: the typed part is kept as typed.
 * Hosts come from the user's own history and bookmarks first (visits, then recency), then from a short list of well-known sites.
 */
export function completeInline(typed: string, src: { history: History; bookmarks: Bookmarks; now: number }): string | null {
  if (!typed || typed !== typed.trimStart() || /\s/.test(typed)) return null
  const m = /^(https?:\/\/)?(www\.)?([^/?#:]*)$/i.exec(typed)
  if (!m || !m[3] || m[3].length < 2) return null // "ap" is the earliest guess; one letter is noise
  const head = (m[1] ?? '') + (m[2] ?? '')
  const want = m[3].toLowerCase()
  if (/^[\d.]+$/.test(want) || want.endsWith('.') && want.length < 4) return null // numbers are addresses, not a prefix of a name

  const score = new Map<string, number>()
  const bump = (host: string, s: number): void => {
    const h = bare(host)
    if (!h.includes('.') || !h.startsWith(want) || h === want) return
    score.set(h, (score.get(h) ?? 0) + s)
  }
  for (const v of src.history.all()) {
    const h = hostOf(v.u)
    if (h) bump(h, Math.log2(v.n + 1) + 2 / (1 + (src.now - v.ts) / 86_400_000))
  }
  for (const b of src.bookmarks.all()) { const h = hostOf(b.u); if (h) bump(h, 4) }
  TOP_SITES.forEach((h, i) => bump(h, 0.5 - i * 0.001))

  let best = ''
  let top = -Infinity
  for (const [h, s] of score) if (s > top || (s === top && h.length < best.length)) { best = h; top = s }
  return best ? typed + best.slice(want.length) : null
}
