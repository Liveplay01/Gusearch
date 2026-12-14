// Theme schedule: dark between two clock times ("20:00" to "07:00" wraps over midnight). Pure.
export const validTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)

const minutes = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))

export function scheduleDark(now: Date, from: string, until: string): boolean {
  if (!validTime(from) || !validTime(until)) return false
  const n = now.getHours() * 60 + now.getMinutes()
  const a = minutes(from), b = minutes(until)
  if (a === b) return false // an empty window never turns dark
  return a < b ? n >= a && n < b : n >= a || n < b
}

// Milliseconds until the next minute boundary, so a timer can re-check right when a time is reached.
export const msToNextMinute = (now: Date): number => 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50
