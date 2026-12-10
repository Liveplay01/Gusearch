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
