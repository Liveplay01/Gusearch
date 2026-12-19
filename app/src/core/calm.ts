// "Weniger, aber besser": quiet titles, fading tabs, the pause before a site, the path to a page, buttons nobody uses,
// forgetting old history and held-back notifications. Pure; main/calm.ts applies it.

/** "(12) Posteingang" and "• Slack" without the counter that pulls at you. */
export const quietTitle = (title: string): string =>
  title.replace(/^\s*(\(\d{1,5}\+?\)|\[\d{1,5}\+?\]|[•●🔴])\s*/u, '') || title

export const FADE_HOURS = 72 // what a tab fades over when tabs are never closed

/** 0 = fresh … 3 = nearly gone, by quarters of the time a tab is given. */
export function fadeStage(lastActive: number, now: number, closeAfterHours: number): 0 | 1 | 2 | 3 {
  const share = (now - lastActive) / ((closeAfterHours > 0 ? closeAfterHours : FADE_HOURS) * 3_600_000)
  return share >= 0.75 ? 3 : share >= 0.5 ? 2 : share >= 0.25 ? 1 : 0
}

/** "wozu: Steuer 2026" in the address field starts an intent. */
export const intentOf = (input: string): string | null => /^\s*(?:wozu|why)\s*:\s*(.+?)\s*$/i.exec(input)?.[1]?.slice(0, 60) ?? null

export type Step = { url: string; title: string }

/** The way to the current page, oldest first, without the page itself and without repeats in a row. */
export function trailOf(inherited: Step[], own: Step[], max = 12): Step[] {
  const all = [...inherited, ...own.slice(0, -1)].filter((s) => /^https?:/i.test(s.url))
  return all.filter((s, i) => s.url !== all[i - 1]?.url).slice(-max)
}

export type UiUsage = { since: number; used: Record<string, number>; offered: number }

export function parseUiUsage(raw: unknown, now: number): UiUsage {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<UiUsage>
  const used: Record<string, number> = {}
  for (const [k, v] of Object.entries(o.used ?? {})) if (/^[a-z0-9-]{1,40}$/.test(k) && typeof v === 'number') used[k] = v
  return { since: typeof o.since === 'number' && o.since > 0 ? o.since : now, used, offered: typeof o.offered === 'number' ? o.offered : 0 }
}

export const UNUSED_DAYS = 30

/** Which of the visible buttons were not clicked for UNUSED_DAYS. Empty until there has been that long to click them. */
export function unusedControls(u: UiUsage, visible: string[], now: number): string[] {
  const cut = now - UNUSED_DAYS * 86_400_000
  return u.since > cut ? [] : visible.filter((id) => (u.used[id] ?? 0) <= cut)
}

export type Gone = { url: string; title: string; ts: number }

export const addGone = (list: Gone[], item: Gone): Gone[] => [item, ...list.filter((g) => g.url !== item.url)].slice(0, 200)

export function parseGone(raw: unknown): Gone[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((g: Partial<Gone>) => typeof g?.url === 'string' && /^https?:/i.test(g.url) && typeof g.ts === 'number'
    ? [{ url: g.url, title: typeof g.title === 'string' ? g.title.slice(0, 200) : '', ts: g.ts }] : []).slice(0, 200)
}

/** History older than `days` goes; kept pages stay. 0 days keeps everything. */
export function forgettable<T extends { u: string; ts: number }>(visits: T[], days: number, now: number, kept: (url: string) => boolean): T[] {
  if (days <= 0) return []
  const cut = now - days * 86_400_000
  return visits.filter((v) => v.ts < cut && !kept(v.u))
}

export const validTimes = (v: unknown): boolean => typeof v === 'string' && /^\s*([01]?\d|2[0-3]):[0-5]\d(\s*,\s*([01]?\d|2[0-3]):[0-5]\d)*\s*$/.test(v)

/** True once a bundle time lies between the last check (exclusive) and now (inclusive). */
export function bundleDue(times: string, last: number, now: number): boolean {
  return times.split(',').some((t) => {
    const [h, m] = t.trim().split(':').map(Number)
    const d = new Date(now)
    d.setHours(h!, m!, 0, 0)
    const at = d.getTime() <= now ? d.getTime() : d.getTime() - 86_400_000
    return at > last
  })
}

export type Held = { host: string; title: string; ts: number }

/** "3 Meldungen: github.com (2), mail.example.org" */
export function digestText(held: Held[]): string {
  const by = new Map<string, number>()
  for (const h of held) by.set(h.host, (by.get(h.host) ?? 0) + 1)
  const hosts = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([h, n]) => (n > 1 ? `${h} (${n})` : h))
  return `${held.length} ${held.length === 1 ? 'Meldung' : 'Meldungen'}: ${hosts.join(', ')}`
}

export const formatBytes = (n: number): string =>
  n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1).replace('.', ',')} MB` : `${Math.round(n / 1024)} KB`
