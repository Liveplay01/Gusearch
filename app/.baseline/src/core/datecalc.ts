// Date questions for the command bar: "kw", "tage bis 24.12.", "in 30 tagen", "wochentag 1.1.2027". Pure; the clock is passed in.
import type { CalcResult } from './calc.ts'

const DAY = 86_400_000
const dayNo = (y: number, m: number, d: number): number => Date.UTC(y, m - 1, d) / DAY
const fmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
const longDay = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', weekday: 'long' })
const show = (n: number): string => fmt.format(new Date(n * DAY))

/** ISO 8601 calendar week (Monday first, week 1 holds the first Thursday). */
export function isoWeek(n: number): { week: number; year: number } {
  const d = new Date(n * DAY)
  const wd = (d.getUTCDay() + 6) % 7 // Monday = 0
  const thursday = new Date((n - wd + 3) * DAY)
  const year = thursday.getUTCFullYear()
  const jan1 = Date.UTC(year, 0, 1) / DAY
  return { week: Math.floor((thursday.getTime() / DAY - jan1) / 7) + 1, year }
}

function valid(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}

/** "24.12.2026", "24.12.26", "24.12." (no year: `nextYear` picks the coming one) or ISO "2026-12-24". Returns the day number or null. */
export function parseDay(raw: string, today: number, nextYear: boolean): number | null {
  const t = raw.trim()
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t)
  if (m) return valid(+m[1]!, +m[2]!, +m[3]!) ? dayNo(+m[1]!, +m[2]!, +m[3]!) : null
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})?$/.exec(t)
  if (!m) return null
  const d = +m[1]!; const mo = +m[2]!
  const now = new Date(today * DAY)
  let y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : now.getUTCFullYear()
  if (!valid(y, mo, d)) return null
  let n = dayNo(y, mo, d)
  if (!m[3] && nextYear && n < today) { y++; if (!valid(y, mo, d)) return null; n = dayNo(y, mo, d) }
  return n
}

const UNIT_DAYS: Record<string, number> = { tag: 1, tage: 1, tagen: 1, woche: 7, wochen: 7, monat: 30, monate: 30, monaten: 30, jahr: 365, jahre: 365, jahren: 365 }
const plural = (n: number, one: string, many: string): string => `${n} ${Math.abs(n) === 1 ? one : many}`

export function tryDate(raw: string, now: Date = new Date()): CalcResult | null {
  const q = raw.trim().toLowerCase().replace(/\s+/g, ' ')
  const today = dayNo(now.getFullYear(), now.getMonth() + 1, now.getDate()) // the user's local calendar day

  if (/^(kw|kalenderwoche|woche|week)$/.test(q)) {
    const w = isoWeek(today)
    return { value: `KW ${w.week}`, detail: `Kalenderwoche ${w.week} ${w.year} · heute ${show(today)}` }
  }
  let m = /^(?:kw|kalenderwoche) (?:von |am )?(.+)$/.exec(q)
  if (m) {
    const n = parseDay(m[1]!, today, false)
    if (n === null) return null
    const w = isoWeek(n)
    return { value: `KW ${w.week}`, detail: `${show(n)} liegt in Kalenderwoche ${w.week} ${w.year}` }
  }
  m = /^(?:wochentag|welcher tag ist|tag) (?:am |von )?(.+)$/.exec(q)
  if (m) {
    const n = parseDay(m[1]!, today, false)
    return n === null ? null : { value: longDay.format(new Date(n * DAY)), detail: show(n) }
  }
  m = /^(?:tage|tag|wochen) (bis|seit) (.+)$/.exec(q) // "tage bis 24.12."
  if (m) {
    const n = parseDay(m[2]!, today, m[1] === 'bis')
    if (n === null) return null
    const diff = m[1] === 'bis' ? n - today : today - n
    if (diff < 0) return { value: plural(-diff, 'Tag', 'Tage') + (m[1] === 'bis' ? ' her' : ' bis dahin'), detail: show(n) }
    const weeks = Math.floor(diff / 7)
    return { value: plural(diff, 'Tag', 'Tage'), detail: `${m[1] === 'bis' ? 'bis' : 'seit'} ${show(n)}${diff >= 14 ? ` · ${plural(weeks, 'Woche', 'Wochen')}${diff % 7 ? ` und ${plural(diff % 7, 'Tag', 'Tage')}` : ''}` : ''}` }
  }
  m = /^(?:(in|vor) |(?:heute |jetzt )?([+-]) ?)(\d{1,5}) ?(tag|tage|tagen|woche|wochen|monat|monate|monaten|jahr|jahre|jahren)$/.exec(q) // "in 30 tagen", "heute + 2 wochen"
  if (m) {
    const sign = m[1] === 'vor' || m[2] === '-' ? -1 : 1
    const per = UNIT_DAYS[m[4]!]!
    const amount = +m[3]!
    let n: number
    if (per === 30 || per === 365) { // months and years keep the day of the month
      const d = new Date(today * DAY)
      const t = new Date(Date.UTC(d.getUTCFullYear() + (per === 365 ? sign * amount : 0), d.getUTCMonth() + (per === 30 ? sign * amount : 0), 1))
      const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()
      n = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(d.getUTCDate(), last)) / DAY
    } else n = today + sign * amount * per
    return { value: show(n), detail: `${sign > 0 ? 'in' : 'vor'} ${amount} ${m[4]}` }
  }
  return null
}
