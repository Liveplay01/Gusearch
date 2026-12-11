// Lifetime counters for the start page's proof line ("Heute 214 Tracker gestoppt"). Pure; main reads and writes stats.json.
export type Stats = { day: string; today: number; total: number; since: string }

export const dayKey = (t: number): string => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Reads stats.json text. Anything damaged starts over from zero: these are only numbers for a friendly line. */
export function parseStats(raw: string | null, now: number): Stats {
  const fresh: Stats = { day: dayKey(now), today: 0, total: 0, since: dayKey(now) }
  if (!raw) return fresh
  try {
    const o = JSON.parse(raw) as Partial<Stats>
    const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
    const s: Stats = { day: typeof o.day === 'string' ? o.day : fresh.day, today: n(o.today), total: n(o.total), since: typeof o.since === 'string' ? o.since : fresh.since }
    return roll(s, now)
  } catch { return fresh }
}

/** A new day resets "today" and keeps the total. */
export function roll(s: Stats, now: number): Stats {
  const k = dayKey(now)
  return s.day === k ? s : { ...s, day: k, today: 0 }
}

/** One more blocked request. */
export function bump(s: Stats, now: number): Stats {
  const r = roll(s, now)
  return { ...r, today: r.today + 1, total: r.total + 1 }
}
