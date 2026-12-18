// The start page widgets: their kinds, the data they get from main and the small calculations behind them. Pure.
export const WIDGETS = ['readlater', 'focus', 'screentime', 'snoozed', 'downloads', 'marks', 'todo', 'calendar', 'countdown', 'weather'] as const
export type WidgetKind = (typeof WIDGETS)[number]
/** A widget block is named after its kind: widget-calendar. */
export const widgetKind = (id: string): WidgetKind | undefined => WIDGETS.find((w) => id === `widget-${w}`)

export type WidgetRow = { title: string; note: string; url?: string; path?: string; noteId?: string }
export type WidgetData = {
  private: boolean // a private window gets no personal data at all
  readlater: WidgetRow[]; snoozed: WidgetRow[]; downloads: WidgetRow[]; marks: WidgetRow[]
  tasks: { noteId: string; line: number; text: string }[] // open check boxes of the notes
  days: { date: string; title: string; url?: string }[] // what the calendar marks, date as YYYY-MM-DD
  focus: { until: number; minutes: number }
  screentime: { on: boolean; total: string; top: WidgetRow[] }
}

/** The weeks of a month, Monday first; null for the days of the neighbouring months. */
export function monthGrid(year: number, month: number): (number | null)[] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7
  const days = new Date(year, month + 1, 0).getDate()
  const cells: (number | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  while (cells.length % 7) cells.push(null)
  return cells
}

/** Whole days from today to a YYYY-MM-DD date, negative once it has passed; null for anything else. */
export function daysUntil(date: string, now: Date): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const target = new Date(y, mo - 1, d)
  if (target.getMonth() !== mo - 1 || target.getDate() !== d) return null
  return Math.round((Date.UTC(y, mo - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000)
}

export type Todo = { t: string; done: boolean }
export function parseTodos(raw: string | null): Todo[] {
  try {
    const v = JSON.parse(raw ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is Todo => typeof x?.t === 'string' && typeof x.done === 'boolean').slice(0, 100) : []
  } catch { return [] }
}

// Weather from Open-Meteo (no key, non-commercial use, CC BY 4.0). Only the typed place leaves the machine.
export type Weather = { place: string; temp: number; code: number; days: { date: string; min: number; max: number; code: number }[]; at: number }
export const geoUrl = (place: string): string => `https://geocoding-api.open-meteo.com/v1/search?count=1&language=de&name=${encodeURIComponent(place)}`
export const forecastUrl = (lat: number, lon: number): string => `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=4&timezone=auto`

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
export function parseGeo(j: unknown): { name: string; lat: number; lon: number } | null {
  const r = (j as { results?: { name?: unknown; latitude?: unknown; longitude?: unknown }[] } | null)?.results?.[0]
  return r && typeof r.name === 'string' && num(r.latitude) && num(r.longitude) ? { name: r.name.slice(0, 80), lat: r.latitude, lon: r.longitude } : null
}
export function parseForecast(j: unknown, place: string, at: number): Weather | null {
  const f = j as { current?: { temperature_2m?: unknown; weather_code?: unknown }; daily?: { time?: unknown[]; weather_code?: unknown[]; temperature_2m_max?: unknown[]; temperature_2m_min?: unknown[] } } | null
  const c = f?.current, d = f?.daily
  if (!num(c?.temperature_2m) || !num(c?.weather_code) || !Array.isArray(d?.time)) return null
  const days: Weather['days'] = []
  for (let i = 1; i < d.time.length && days.length < 3; i++) { // day 0 is today, shown as "now"
    const date = d.time[i], min = d.temperature_2m_min?.[i], max = d.temperature_2m_max?.[i], code = d.weather_code?.[i]
    if (typeof date === 'string' && num(min) && num(max) && num(code)) days.push({ date, min: Math.round(min), max: Math.round(max), code })
  }
  return { place, temp: Math.round(c.temperature_2m), code: c.weather_code, days, at }
}
/** WMO weather codes in a few words. */
export function weatherLabel(code: number): string {
  if (code === 0) return 'Klar'
  if (code <= 2) return 'Leicht bewölkt'
  if (code === 3) return 'Bedeckt'
  if (code <= 48) return 'Nebel'
  if (code <= 57) return 'Niesel'
  if (code <= 67) return 'Regen'
  if (code <= 77) return 'Schnee'
  if (code <= 82) return 'Schauer'
  if (code <= 86) return 'Schneeschauer'
  return 'Gewitter'
}
