// "Weniger, aber besser" in the running app: the state behind the pause, faded tabs, unused buttons, forgetting,
// held-back notifications and the numbers of the performance page. The rules live in core/calm.ts and core/perf.ts.
import { app, webContents, type WebContents } from 'electron'
import { randomBytes } from 'node:crypto'
import type { Config } from '../core/config.ts'
import type { Data } from './data.ts'
import { addGone, bundleDue, digestText, forgettable, parseGone, parseUiUsage, unusedControls, type Gone, type Held, type UiUsage } from '../core/calm.ts'
import { isBlocked, parseHosts } from '../core/focus.ts'
import { perfAdvice, perfRows, type PerfFlags, type PerfOwner, type PerfSnapshot } from '../core/perf.ts'
import { notificationScript, stopPointScript } from './pagescripts.ts'

const VISIT_MS = 10 * 60_000 // a pause holds for one visit: every page of it renews the ten minutes
const allowed = new Map<string, number>()
let data: Data | undefined
let gone: Gone[] = []
let ui: UiUsage = parseUiUsage(null, Date.now())
let uiDirty = false
let held: Held[] = []
let waiting: Held[] = []
let lastBundle = Date.now()
const listening = new WeakSet<WebContents>()
const MARK = `__gus_${randomBytes(6).toString('hex')}:`

const hostOf = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' } }

export function loadCalm(d: Data): void {
  data = d
  try { gone = parseGone(JSON.parse(d.read('gone.json') ?? '[]')) } catch { gone = [] }
  try { ui = parseUiUsage(JSON.parse(d.read('ui-usage.json') ?? 'null'), Date.now()) } catch { ui = parseUiUsage(null, Date.now()) }
  uiDirty = !d.has('ui-usage.json') // the thirty days start at the first run
  saveCalm()
}

export function saveCalm(): void {
  if (uiDirty) { uiDirty = false; data?.write('ui-usage.json', JSON.stringify(ui)) }
}

// ───── Atemzug ─────
export function breath(url: string, c: Config, now = Date.now()): { wait: number; hint: string } | null {
  const entry = parseHosts(c.focus.breathe).find((h) => isBlocked(url, [h]))
  if (!entry) return null
  if ((allowed.get(entry) ?? 0) > now) { allowed.set(entry, now + VISIT_MS); return null }
  return { wait: c.focus.breathe_seconds, hint: `${hostOf(url)} steht auf deiner Atemzug-Liste. Willst du das jetzt?` }
}

export function allowVisit(url: string, c: Config, now = Date.now()): void {
  const entry = parseHosts(c.focus.breathe).find((h) => isBlocked(url, [h]))
  if (entry) allowed.set(entry, now + VISIT_MS)
}

// ───── faded tabs ─────
export function faded(url: string, title: string): void {
  gone = addGone(gone, { url, title, ts: Date.now() })
  data?.write('gone.json', JSON.stringify(gone))
}
export const goneList = (): Gone[] => gone
export function forgetGone(): void { gone = []; held = []; waiting = []; data?.write('gone.json', '[]') }

// ───── buttons nobody uses ─────
export function used(id: string): void {
  if (!/^[a-z0-9-]{1,40}$/.test(id)) return
  ui.used[id] = Date.now()
  uiDirty = true // written with the other counters, every half minute
}
export const unused = (visible: string[], now = Date.now()): string[] => unusedControls(ui, visible, now)
/** At most one offer a month. */
export function offerDue(now = Date.now()): boolean {
  if (now - ui.offered < 30 * 86_400_000) return false
  ui.offered = now
  uiDirty = true
  return true
}

// ───── forgetting ─────
/** Removes history older than the chosen days, kept pages excepted. Returns how many entries went. */
export function forgetOld(history: { all(): { u: string; ts: number }[]; remove(url: string): void }, days: number, kept: (url: string) => boolean): number {
  const old = forgettable(history.all(), days, Date.now(), kept)
  for (const v of old) history.remove(v.u)
  return old.length
}

// ───── page helpers: notifications and the stop point. Nothing is injected while both are off ─────
export function onPage(wc: WebContents, c: Config, enough: () => void): void {
  const url = wc.getURL()
  if (!/^https?:/i.test(url)) return
  if (c.focus.notifications !== 'now') {
    if (!listening.has(wc)) {
      listening.add(wc)
      wc.on('console-message', (e) => {
        const text = (e as unknown as { message?: string }).message
        if (!text?.startsWith(MARK)) return
        const item = { host: hostOf(wc.getURL()), title: text.slice(MARK.length, MARK.length + 200), ts: Date.now() }
        held = [item, ...held].slice(0, 100)
        if (c.focus.notifications === 'bundled') waiting = [...waiting, item].slice(-100)
      })
    }
    void wc.executeJavaScript(notificationScript(MARK)).catch(() => {})
  }
  if (isBlocked(url, parseHosts(c.focus.stop_sites))) {
    void wc.executeJavaScript(stopPointScript(c.focus.stop_screens), true).then((r) => { if (r === 'enough' && !wc.isDestroyed()) enough() }).catch(() => {})
  }
}
export const heldList = (): Held[] => held

/** The summary of what was held back, once a bundle time has passed; null otherwise. */
export function digest(c: Config, now = Date.now()): string | null {
  if (c.focus.notifications !== 'bundled') { waiting = []; lastBundle = now; return null }
  const due = bundleDue(c.focus.bundle_times, lastBundle, now)
  lastBundle = now
  if (!due || !waiting.length) return null
  const text = digestText(waiting)
  waiting = []
  return text
}

// ───── performance ─────
export type PerfTab = { id: number; title: string; active: boolean; sleeping: boolean; wc?: WebContents }

export function perfSnapshot(tabs: PerfTab[], shells: WebContents[], flags: Omit<PerfFlags, 'awake' | 'sleeping' | 'freeMb' | 'totalMb'>): PerfSnapshot {
  const metrics = app.getAppMetrics()
  const owners: PerfOwner[] = []
  const known = new Set<number>()
  const own = (wc: WebContents, o: Omit<PerfOwner, 'pid'>): void => {
    if (wc.isDestroyed()) return
    known.add(wc.id)
    owners.push({ pid: wc.getOSProcessId(), ...o })
  }
  for (const t of tabs) if (t.wc) own(t.wc, { kind: 'tab', label: t.title, tabId: t.id, active: t.active })
  for (const wc of shells) own(wc, { kind: 'shell', label: 'Oberfläche von Gusearch' })
  for (const wc of webContents.getAllWebContents()) {
    if (known.has(wc.id) || wc.isDestroyed()) continue
    const url = wc.getURL()
    if (url.startsWith('chrome-extension://')) own(wc, { kind: 'extension', label: `Erweiterung: ${wc.getTitle() || hostOf(url)}` })
  }
  const rows = perfRows(metrics.map((m) => ({ pid: m.pid, type: m.type, name: m.name ?? m.serviceName, kb: m.memory.workingSetSize, cpu: m.cpu.percentCPUUsage })), owners)
  const mem = process.getSystemMemoryInfo()
  const awake = tabs.filter((t) => t.wc).length
  const sleeping = tabs.filter((t) => t.sleeping).length
  const freeMb = Math.round(mem.free / 1024), totalMb = Math.round(mem.total / 1024)
  return {
    rows,
    mb: rows.reduce((n, r) => n + r.mb, 0),
    cpu: Math.round(rows.reduce((n, r) => n + r.cpu, 0) * 10) / 10,
    freeMb, totalMb, awake, sleeping,
    advice: perfAdvice(rows, { ...flags, awake, sleeping, freeMb, totalMb }),
  }
}
