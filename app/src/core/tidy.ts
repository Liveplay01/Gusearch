// "Aufräumen": which tabs of a space are clutter. Pure; tabs.ts applies the plan.
// Clutter = a second copy of a page, an empty tab, or a tab nobody looked at for days (it goes to the reading list first).
export type TidyTab = { id: number; url: string; pinned: boolean; active: boolean; keepAwake: boolean; audible: boolean; lastActive: number; grouped: boolean }
export type TidyPlan = { duplicates: number[]; blanks: number[]; stale: number[] }

const strip = (u: string): string => u.replace(/#.*$/, '')

export function planTidy(tabs: TidyTab[], now: number, staleHours: number, blank = 'about:blank'): TidyPlan {
  const plan: TidyPlan = { duplicates: [], blanks: [], stale: [] }
  const seen = new Set<string>()
  const doomed = new Set<number>()
  // The tab in front keeps its page, so an older copy of it is the one that goes.
  for (const t of tabs) if (t.active && !t.pinned && t.url !== blank) seen.add(strip(t.url))
  for (const t of tabs) {
    if (t.pinned) continue
    if (t.url === blank) { if (!t.active) { plan.blanks.push(t.id); doomed.add(t.id) } continue }
    const key = strip(t.url)
    if (t.active) continue
    if (seen.has(key)) { plan.duplicates.push(t.id); doomed.add(t.id) } else seen.add(key)
  }
  if (staleHours > 0) {
    for (const t of tabs) {
      if (doomed.has(t.id) || t.pinned || t.active || t.keepAwake || t.audible || t.grouped || t.url === blank) continue
      if (!/^https?:/i.test(t.url)) continue
      if (now - t.lastActive >= staleHours * 3_600_000) plan.stale.push(t.id)
    }
  }
  return plan
}

export const tidyTotal = (p: TidyPlan): number => p.duplicates.length + p.blanks.length + p.stale.length

export function tidyText(p: TidyPlan): string {
  const bits = [
    p.duplicates.length ? `${p.duplicates.length} doppelt` : '',
    p.blanks.length ? `${p.blanks.length} leer` : '',
    p.stale.length ? `${p.stale.length} lange nicht angesehen (auf der Leseliste)` : '',
  ].filter(Boolean)
  return bits.length ? `Aufgeräumt: ${bits.join(', ')}` : 'Nichts zum Aufräumen'
}
