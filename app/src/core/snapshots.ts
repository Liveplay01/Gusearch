// Named tab session snapshots ("Sitzungen"): save and restore groups of tabs. Pure.
export type SnapshotTab = { url: string; title: string }
export type Snapshot = { id: string; name: string; ts: number; tabs: SnapshotTab[] }

export function createSnapshot(name: string, tabs: SnapshotTab[], ts: number): Snapshot | null {
  const valid = tabs.filter((t) => /^https?:/i.test(t.url)).map((t) => ({ url: t.url, title: (t.title || t.url).slice(0, 120) }))
  if (!valid.length) return null
  const clean = name.trim().replace(/\s+/g, ' ').slice(0, 60) || `Sitzung (${valid.length} Tabs)`
  return { id: 'snap_' + ts, name: clean, ts, tabs: valid }
}

export function parseSnapshots(raw: unknown): Snapshot[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((s: Partial<Snapshot>) => {
    if (typeof s?.id !== 'string' || typeof s?.name !== 'string' || !Array.isArray(s.tabs)) return []
    const tabs = s.tabs.flatMap((t: Partial<SnapshotTab>) =>
      typeof t?.url === 'string' && /^https?:/i.test(t.url) ? [{ url: t.url, title: typeof t.title === 'string' ? t.title.slice(0, 120) : t.url }] : [])
    return tabs.length ? [{ id: s.id, name: s.name.slice(0, 60), ts: typeof s.ts === 'number' ? s.ts : 0, tabs }] : []
  }).slice(0, 100)
}
