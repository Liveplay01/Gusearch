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
