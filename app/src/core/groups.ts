// Tab groups: a named, coloured run of neighbouring tabs in one space. Pure; the tab manager owns the state.
import { isAccent } from './color.ts'

export type TabGroup = { id: string; name: string; color: string; collapsed?: boolean; spaceId: string } // color: preset name or #RRGGBB

export const MAX_GROUP_NAME = 24
export const GROUP_COLORS = ['blue', 'green', 'violet', 'rose', 'orange']

export const cleanGroupName = (n: string): string => n.trim().replace(/\s+/g, ' ').slice(0, MAX_GROUP_NAME)

export function nextGroupId(groups: TabGroup[]): string {
  return 'g' + (Math.max(0, ...groups.map((g) => Number(g.id.slice(1)) || 0)) + 1)
}

// The preset that is used least so far, in palette order: new groups look different from their neighbours.
export function nextGroupColor(groups: TabGroup[]): string {
  const used = (c: string) => groups.filter((g) => g.color === c).length
  return GROUP_COLORS.reduce((best, c) => (used(c) < used(best) ? c : best), GROUP_COLORS[0]!)
}

// Tab `id` moves right behind the last other member of the group, so a group stays one run. No members yet: the tab keeps its place.
export function placeInGroup(order: number[], id: number, groupOf: (id: number) => string | undefined, groupId: string): number[] {
  const rest = order.filter((x) => x !== id)
  let last = -1
  rest.forEach((x, i) => { if (groupOf(x) === groupId) last = i })
  if (last < 0) return order
  rest.splice(last + 1, 0, id)
  return rest
}

// A tab dropped in front of `beforeId` joins that tab's group only when it lands inside the run (the tab before it is in the group too).
// Dropped above the first member, below the last one, or at the end, it stays outside.
export function groupAfterDrop(rest: number[], beforeId: number | null, groupOf: (id: number) => string | undefined): string | undefined {
  if (beforeId === null) return undefined
  const i = rest.indexOf(beforeId)
  if (i <= 0) return undefined
  const g = groupOf(beforeId)
  return g && groupOf(rest[i - 1]!) === g ? g : undefined
}

// A saved list may be hand-edited or damaged: keep what is valid, never throw.
export function parseGroups(raw: unknown, spaceIds: string[]): TabGroup[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  return raw.flatMap((g: Partial<TabGroup>) => {
    const name = typeof g?.name === 'string' ? cleanGroupName(g.name) : ''
    if (typeof g?.id !== 'string' || !/^g\d+$/.test(g.id) || seen.has(g.id) || typeof g.spaceId !== 'string' || !spaceIds.includes(g.spaceId)) return []
    seen.add(g.id)
    return [{ id: g.id, name, color: isAccent(g.color) ? g.color! : GROUP_COLORS[0]!, ...(g.collapsed ? { collapsed: true } : {}), spaceId: g.spaceId }]
  })
}

// A group's run of tabs jumps one step over its neighbour: a single tab, or the whole run of another group.
// `eligible` skips tabs that are not part of this tab strip (pinned, other space). Nothing to jump over: the order stays.
export function moveRun(order: number[], members: number[], dir: -1 | 1, groupOf: (id: number) => string | undefined, eligible: (id: number) => boolean): number[] {
  const inRun = new Set(members)
  const first = order.findIndex((x) => inRun.has(x))
  if (first < 0) return order
  const rest = order.filter((x) => !inRun.has(x))
  const p = order.slice(0, first).filter((x) => !inRun.has(x)).length // where the run sat inside `rest`
  let at = -1
  if (dir < 0) {
    let i = p - 1
    while (i >= 0 && !eligible(rest[i]!)) i--
    if (i < 0) return order
    const g = groupOf(rest[i]!)
    while (g && i > 0 && groupOf(rest[i - 1]!) === g) i--
    at = i
  } else {
    let i = p
    while (i < rest.length && !eligible(rest[i]!)) i++
    if (i >= rest.length) return order
    const g = groupOf(rest[i]!)
    while (g && i + 1 < rest.length && groupOf(rest[i + 1]!) === g) i++
    at = i + 1
  }
  rest.splice(at, 0, ...members.filter((x) => inRun.has(x)))
  return rest
}
