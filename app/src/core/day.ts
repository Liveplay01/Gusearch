// The heading a history entry stands under. Pure.
export function dayLabel(ts: number, now: Date, locale: string): string {
  const day = new Date(ts).toDateString()
  if (day === now.toDateString()) return 'Heute'
  if (day === new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toDateString()) return 'Gestern'
  return new Date(ts).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', ...(new Date(ts).getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })
}
