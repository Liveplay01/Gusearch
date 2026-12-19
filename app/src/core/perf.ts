// Settings > Performance: who uses what right now, and what would help. Pure; main/calm.ts collects the numbers.

export type PerfKind = 'tab' | 'shell' | 'extension' | 'gpu' | 'engine' | 'other'
/** One process as Electron reports it (memory in KB, cpu in percent of the whole processor). */
// Chromium's service names are English; the common ones are said in the page's language.
const SERVICES: Record<string, string> = { '': 'Hilfsprozess', 'Network Service': 'Netzwerk', 'Audio Service': 'Ton', 'Video Capture': 'Kamera' }
export type PerfProcess = { pid: number; type: string; name?: string; kb: number; cpu: number }
/** What runs in a process, as far as we know it. */
export type PerfOwner = { pid: number; kind: PerfKind; label: string; tabId?: number; active?: boolean }
export type PerfRow = { kind: PerfKind; label: string; detail: string; mb: number; cpu: number; tabs: number[]; active: boolean }
export type PerfAdvice = { id: string; text: string; button: string; set?: [string, string, boolean | number]; command?: string }
export type PerfFlags = { autoSleep: boolean; fastMode: boolean; glass: boolean; liquid: boolean; vpn: boolean; blocker: boolean; awake: number; sleeping: number; freeMb: number; totalMb: number }
export type PerfSnapshot = { rows: PerfRow[]; mb: number; cpu: number; freeMb: number; totalMb: number; awake: number; sleeping: number; advice: PerfAdvice[] }

const typeLabel = (p: PerfProcess): [PerfKind, string] =>
  p.type === 'Browser' ? ['engine', 'Gusearch selbst']
    : p.type === 'GPU' ? ['gpu', 'Grafik']
      : p.type === 'Utility' ? ['engine', SERVICES[p.name ?? ''] ?? p.name ?? 'Hilfsprozess']
        : p.type === 'Tab' ? ['other', 'Hintergrund (Erweiterungen, Worker)']
          : ['other', p.name || p.type]

/** One row per process; tabs that share a process share a row. Heaviest first. */
export function perfRows(processes: PerfProcess[], owners: PerfOwner[]): PerfRow[] {
  const by = new Map<number, PerfOwner[]>()
  for (const o of owners) by.set(o.pid, [...(by.get(o.pid) ?? []), o])
  const merged = new Map<string, PerfRow>()
  for (const p of processes) {
    const own = by.get(p.pid) ?? []
    const [kind, label] = typeLabel(p)
    const first = own[0]
    const tabs = own.filter((o) => o.tabId !== undefined).map((o) => o.tabId!)
    const row: PerfRow = {
      kind: first?.kind ?? kind,
      label: first?.label ?? label,
      detail: own.length > 1 ? `und ${own.length - 1} weitere im selben Prozess` : '',
      mb: p.kb / 1024, cpu: p.cpu, tabs, active: own.some((o) => o.active),
    }
    // Processes nobody owns and that carry the same name are one line ("Hintergrund" x5).
    const key = own.length ? `pid${p.pid}` : `${row.kind}:${row.label}`
    const prev = merged.get(key)
    if (prev) { prev.mb += row.mb; prev.cpu += row.cpu } else merged.set(key, row)
  }
  return [...merged.values()].map((r) => ({ ...r, mb: Math.round(r.mb), cpu: Math.round(r.cpu * 10) / 10 })).sort((a, b) => b.mb - a.mb)
}

/** Only what would really help, most useful first. Every entry has one button that does it. */
export function perfAdvice(rows: PerfRow[], f: PerfFlags): PerfAdvice[] {
  const out: PerfAdvice[] = []
  if (!f.autoSleep) out.push({ id: 'auto-sleep', text: 'Automatisches Schlafen ist aus: jeder offene Tab behält seinen Speicher.', button: 'Einschalten', set: ['tabs', 'auto_sleep', true] })
  if (f.awake > 6) out.push({ id: 'awake', text: `${f.awake} Tabs sind wach. Die im Hintergrund können schlafen und laden beim Öffnen neu.`, button: 'Andere schlafen legen', command: 'sleep_others' })
  const busy = rows.find((r) => r.kind === 'tab' && !r.active && r.cpu >= 5)
  if (busy) out.push({ id: 'busy', text: `„${busy.label}“ arbeitet im Hintergrund (${busy.cpu} % Prozessor).`, button: 'Schlafen legen', command: `perf_sleep:${busy.tabs[0]}` })
  if (!f.blocker) out.push({ id: 'blocker', text: 'Der Werbeblocker ist aus. Werbung kostet Ladezeit und Speicher.', button: 'Einschalten', set: ['privacy', 'blocker', true] })
  const tight = f.totalMb > 0 && f.freeMb / f.totalMb < 0.15
  if (!f.fastMode && (tight || f.glass)) out.push({ id: 'fast', text: f.glass ? 'Der durchscheinende Fensterstil und die Animationen kosten Grafikleistung.' : 'Der Arbeitsspeicher wird knapp. Ohne Effekte hat der Rechner weniger zu tun.', button: 'Schnellmodus', set: ['appearance', 'fast_mode', true] })
  if (f.vpn) out.push({ id: 'vpn', text: 'Das VPN (Tor) macht Seiten deutlich langsamer. Sein Prozess zählt unten nicht mit.', button: 'VPN aus', set: ['privacy', 'vpn', false] })
  return out
}
