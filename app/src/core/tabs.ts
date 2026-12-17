// Tab order rules that do not need Electron. Pure.
export function nextActiveAfterClose(order: number[], closedId: number, activeId: number | null): number | null {
  if (activeId !== closedId) return activeId
  const i = order.indexOf(closedId)
  const rest = order.filter((id) => id !== closedId)
  if (!rest.length) return null
  return rest[Math.min(i, rest.length - 1)]! // neighbour that slides into the closed slot, else the last one
}

export function shouldSleep(
  t: { active: boolean; audible: boolean; loading: boolean; lastActive: number; awake: boolean; keepAwake?: boolean },
  now: number,
  afterMinutes: number,
): boolean {
  if (afterMinutes <= 0 || !t.awake || t.active || t.audible || t.loading || t.keepAwake) return false
  return now - t.lastActive >= afterMinutes * 60_000
}

// With the browser itself in the background nobody looks at its tabs, so they may go earlier than in front of you. 0 keeps its meaning on both sides.
export function idleMinutes(after: number, inBackground: number, awayMs: number): number {
  return after > 0 && inBackground > 0 && awayMs >= inBackground * 60_000 ? Math.min(after, inBackground) : after
}

// Memory pressure: the system has little RAM left. Idle tabs then drop their caches; how long they stay awake does not change.
export function underPressure(freeKb: number, totalKb: number): boolean {
  if (!(totalKb > 0)) return false
  return freeKb < 1_000_000 || freeKb / totalKb < 0.12 // less than 1 GB or 12 % free
}
// Under memory pressure, a background tab gets its caches dropped once per stay in the background.
export const TRIM_AFTER_MS = 60_000
export function needsTrim(t: { active: boolean; awake: boolean; lastActive: number; trimmedFor?: number }, now: number, underMemoryPressure: boolean): boolean {
  return underMemoryPressure && t.awake && !t.active && t.trimmedFor !== t.lastActive && now - t.lastActive >= TRIM_AFTER_MS
}
