// Screen time per website, kept on this computer only: seconds per day and host, thirty days. Pure.
export type Usage = Record<string, Record<string, number>> // "2026-12-11" -> { "github.com": 1234 }

export const KEEP_DAYS = 30

export const dayKey = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function parseUsage(raw: unknown): Usage {
  const out: Usage = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [day, hosts] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !hosts || typeof hosts !== 'object') continue
    const m: Record<string, number> = {}
    for (const [h, s] of Object.entries(hosts as Record<string, unknown>)) if (/^[a-z0-9.-]{1,253}$/i.test(h) && typeof s === 'number' && Number.isFinite(s) && s > 0) m[h] = Math.round(s)
    if (Object.keys(m).length) out[day] = m
  }
  return out
}

/** Adds seconds to a host on a day and drops days older than KEEP_DAYS. Returns a new object. */
export function addTime(u: Usage, host: string, seconds: number, now: Date): Usage {
  const key = dayKey(now)
  const cut = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - KEEP_DAYS))
  const out: Usage = {}
  for (const [d, m] of Object.entries(u)) if (d > cut) out[d] = m
  out[key] = { ...(out[key] ?? {}), [host]: (out[key]?.[host] ?? 0) + seconds }
  return out
}

export const totalOf = (m: Record<string, number> | undefined): number => Object.values(m ?? {}).reduce((a, b) => a + b, 0)

/** The sites with the most time on a day, longest first. */
export function topHosts(u: Usage, day: string, n: number): { host: string; seconds: number }[] {
  return Object.entries(u[day] ?? {}).map(([host, seconds]) => ({ host, seconds })).sort((a, b) => b.seconds - a.seconds).slice(0, n)
}

/** "2 h 14 min", "9 min", "unter 1 min". */
export function formatSpan(seconds: number): string {
  const m = Math.round(seconds / 60)
  if (seconds < 60) return 'unter 1 min'
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`
}

/** One line for the start page: "Heute 2 h 14 min online, davon 41 min github.com". Empty while there is nothing to say. */
export function todayLine(u: Usage, now: Date): string {
  const day = dayKey(now)
  const total = totalOf(u[day])
  if (total < 60) return ''
  const top = topHosts(u, day, 1)[0]
  return `Heute ${formatSpan(total)} im Browser${top && top.seconds >= 60 && top.seconds < total ? `, davon ${formatSpan(top.seconds)} ${top.host}` : ''}`
}
