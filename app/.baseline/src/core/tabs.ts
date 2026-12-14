// Tab order rules that do not need Electron. Pure.
export function nextActiveAfterClose(order: number[], closedId: number, activeId: number | null): number | null {
  if (activeId !== closedId) return activeId
  const i = order.indexOf(closedId)
  const rest = order.filter((id) => id !== closedId)
  if (!rest.length) return null
  return rest[Math.min(i, rest.length - 1)]! // neighbour that slides into the closed slot, else the last one
}

// Cap on awake tabs: returns the ids to put to sleep, least recently used first, until at most `max` stay awake.
// Tabs that must stay awake (active, in a split pair, audible, loading, keep-awake) count against the cap but are never picked.
export type AwakeTab = { id: number; keep: boolean; lastActive: number }
export function overflowToSleep(awake: AwakeTab[], max: number): number[] {
  if (max <= 0 || awake.length <= max) return []
  const candidates = awake.filter((t) => !t.keep).sort((a, b) => a.lastActive - b.lastActive)
  return candidates.slice(0, Math.min(candidates.length, awake.length - max)).map((t) => t.id)
}

export function shouldSleep(
  t: { active: boolean; audible: boolean; loading: boolean; lastActive: number; awake: boolean; keepAwake?: boolean },
  now: number,
  afterMinutes: number,
): boolean {
  if (afterMinutes <= 0 || !t.awake || t.active || t.audible || t.loading || t.keepAwake) return false
  return now - t.lastActive >= afterMinutes * 60_000
}

// Memory pressure: the system has little RAM left. Then idle tabs go to sleep sooner and fewer stay awake, so the machine does not start swapping.
export function underPressure(freeKb: number, totalKb: number): boolean {
  if (!(totalKb > 0)) return false
  return freeKb < 1_000_000 || freeKb / totalKb < 0.12 // less than 1 GB or 12 % free
}
export const PRESSURE_SLEEP_MINUTES = 3
export const PRESSURE_MAX_AWAKE = 5
// 0 means "never sleep" / "no cap": the person's choice stands, pressure only tightens a limit that exists.
export function sleepMinutesFor(configured: number, pressure: boolean): number {
  return pressure && configured > 0 ? Math.min(configured, PRESSURE_SLEEP_MINUTES) : configured
}
export function maxAwakeFor(configured: number, pressure: boolean): number {
  return pressure && configured > 0 ? Math.min(configured, PRESSURE_MAX_AWAKE) : configured
}
// Under memory pressure, a background tab gets its caches dropped once per stay in the background.
export const TRIM_AFTER_MS = 60_000
export function needsTrim(t: { active: boolean; awake: boolean; lastActive: number; trimmedFor?: number }, now: number, underMemoryPressure: boolean): boolean {
  return underMemoryPressure && t.awake && !t.active && t.trimmedFor !== t.lastActive && now - t.lastActive >= TRIM_AFTER_MS
}
