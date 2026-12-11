// Snoozed tabs: a page leaves now and comes back at a time you chose ("tomorrow morning"). Pure; main keeps the list in snoozed.json.
export type Snoozed = { id: string; url: string; title: string; due: number; spaceId?: string }
export type SnoozeWhen = 'hour' | 'evening' | 'tomorrow' | 'weekend' | 'week'

export const MAX_SNOOZED = 200

export const SNOOZE_LABELS: Record<SnoozeWhen, string> = {
  hour: 'in einer Stunde',
  evening: 'heute Abend (18 Uhr)',
  tomorrow: 'morgen früh (8 Uhr)',
  weekend: 'am Wochenende (Samstag 9 Uhr)',
  week: 'nächste Woche (Montag 8 Uhr)',
}

function at(d: Date, days: number, hour: number): number {
  const x = new Date(d)
  x.setDate(x.getDate() + days)
  x.setHours(hour, 0, 0, 0)
  return x.getTime()
}

/** The moment a snooze option ends, in local time. "Evening" after 17:00 means tomorrow evening; "weekend" on a Saturday morning means next Saturday. */
export function dueAt(when: SnoozeWhen, now: Date): number {
  const dow = now.getDay() // 0 = Sunday
  switch (when) {
    case 'hour': return now.getTime() + 3_600_000
    case 'evening': return now.getHours() < 17 ? at(now, 0, 18) : at(now, 1, 18)
    case 'tomorrow': return at(now, 1, 8)
    case 'weekend': { const ahead = (6 - dow + 7) % 7; return at(now, ahead === 0 && now.getHours() >= 9 ? 7 : ahead, 9) }
    case 'week': return at(now, ((1 - dow + 7) % 7) || 7, 8)
  }
}

export function parseSnoozed(raw: unknown): Snoozed[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((x): Snoozed[] => {
    const o = x as Record<string, unknown>
    if (!o || typeof o.url !== 'string' || !/^https?:\/\//i.test(o.url) || typeof o.due !== 'number' || !Number.isFinite(o.due)) return []
    return [{ id: typeof o.id === 'string' ? o.id.slice(0, 40) : String(o.due), url: o.url.slice(0, 4096), title: typeof o.title === 'string' ? o.title.slice(0, 200) : '', due: o.due, ...(typeof o.spaceId === 'string' ? { spaceId: o.spaceId.slice(0, 20) } : {}) }]
  }).slice(0, MAX_SNOOZED)
}

export function addSnooze(list: Snoozed[], item: Snoozed): Snoozed[] {
  return [...list, item].sort((a, b) => a.due - b.due).slice(0, MAX_SNOOZED)
}

/** What has come due by `now`, and what keeps waiting. */
export function takeDue(list: Snoozed[], now: number): { due: Snoozed[]; rest: Snoozed[] } {
  return { due: list.filter((s) => s.due <= now), rest: list.filter((s) => s.due > now) }
}

/** "heute 18:00", "morgen 08:00", "Sa 12.12. 09:00": how a due time reads in a hint. */
export function dueLabel(due: number, now: Date): string {
  const d = new Date(due)
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((day(d) - day(now)) / 86_400_000)
  if (diff <= 0) return `heute ${hm}`
  if (diff === 1) return `morgen ${hm}`
  return `${['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}. ${hm}`
}
