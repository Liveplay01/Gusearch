// Sync service: owns the connection settings, runs passes on a timer and after local changes. The key is stored with Windows' own keystore.
import { randomBytes } from 'node:crypto'
import { safeStorage } from 'electron'
import { deriveKeys, newKey } from '../core/crypto.ts'
import { groupOf, ServerReset, syncOnce, type LocalState, type Meta, type Pending, type RecordKind } from '../core/sync.ts'
import { DEFAULT_GROUPS, hasSettings, SYNC_GROUPS, type SyncGroup } from '../core/syncsettings.ts'
import { HttpTransport, checkServerUrl } from '../core/transport.ts'
import type { SyncStatus } from '../shared/types.ts'
import type { Data } from './data.ts'

type Saved = { url: string; keyEnc: string; device: string; rev: number; meta: Meta; lastSync: number | null; groups?: SyncGroup[]; v?: 2 | 3; pending?: Pending; epoch?: number; reset?: boolean }
type Force = { kind: RecordKind; action: 'delete' | 'restore' }
// After a wipe nothing goes up again by itself: that would undo it.
const WIPED = 'Der Server wurde geleert. „Jetzt abgleichen“ lädt die Daten dieses Geräts wieder hoch'

export type SyncHost = {
  read: (groups: SyncGroup[]) => Promise<LocalState>
  write: (s: LocalState, before: LocalState) => Promise<void> // `before` is what the pass started from: edits made meanwhile must survive
  intervalMinutes: () => number
  onStatus: (s: SyncStatus) => void
}

export class SyncService {
  private saved: Saved | null = null
  private device: string
  private busy = false
  private lastError: string | null = null
  private blocked: Exclude<RecordKind, 'setting' | 'order'>[] = []
  private timer?: NodeJS.Timeout
  private kickTimer?: NodeJS.Timeout
  private data: Data
  private host: SyncHost
  private again = false // asked for while a pass ran
  private takingOver = false
  private forced: Force[] = [] // what the user decided about deletions, kept until a pass has done it

  constructor(data: Data, host: SyncHost) {
    this.data = data
    this.host = host
    try { this.saved = JSON.parse(data.read('sync.json') ?? 'null') as Saved | null } catch { this.saved = null }
    this.device = this.saved?.device ?? randomBytes(6).toString('hex')
    // Once: profiles from before everything synced by default.
    if (this.saved && this.saved.v !== 2) {
      const config = data.read('config.toml')
      if (config !== null) {
        data.write('config.before-sync.toml', config)
        data.write('config.toml', config.replace(/^(interval_minutes\s*=\s*)15\b/m, (_, key: string) => `${key}1`)) // the old default, written into every profile
      }
      this.saved = { ...this.saved, v: 2, rev: 0, groups: [...SYNC_GROUPS] }
      this.persist()
    }
    // Raise when a new kind of record appears: an older version skipped those, so the server is read from the start once.
    if (this.saved && this.saved.v !== 3) {
      this.saved = { ...this.saved, v: 3, rev: 0 }
      this.persist()
    }
  }

  status(): SyncStatus {
    return { enabled: !!this.saved, url: this.saved?.url ?? '', lastSync: this.saved?.lastSync ?? null, lastError: this.saved?.reset ? WIPED : this.lastError, busy: this.busy, blocked: this.blocked, groups: this.groups() }
  }

  private groups(): SyncGroup[] { return this.saved?.groups ?? DEFAULT_GROUPS }

  // Switching a group forgets what was synced for it and reads the server from the start, so joining merges and never deletes.
  setGroup(group: string, on: boolean): void {
    const s = this.saved
    if (!s || !SYNC_GROUPS.includes(group as SyncGroup) || this.groups().includes(group as SyncGroup) === on) return
    const groups = SYNC_GROUPS.filter((g) => (g === group ? on : this.groups().includes(g)))
    // A new object: a pass that is running right now sees it and throws its result away.
    this.saved = { ...s, groups, rev: 0, meta: Object.fromEntries(Object.entries(s.meta).filter(([id]) => groupOf(id) !== group)) }
    this.blocked = []
    this.persist()
    this.emit()
    this.kick()
  }

  // config.toml changed: only worth a pass while settings sync.
  configChanged(): void { if (hasSettings(this.groups())) this.kick() }

  private emit(): void { this.host.onStatus(this.status()) }
  private persist(): void { if (this.saved) this.data.write('sync.json', JSON.stringify(this.saved)) }

  private async key(): Promise<string | null> {
    if (!this.saved) return null
    try { return (await safeStorage.decryptStringAsync(Buffer.from(this.saved.keyEnc, 'base64'))).result } catch { return null }
  }

  revealKey(): Promise<string | null> { return this.key() }

  async enable(rawUrl: string, existingKey?: string): Promise<{ ok: boolean; error?: string }> {
    const url = checkServerUrl(rawUrl)
    if (!url) return { ok: false, error: 'Adresse muss mit https:// beginnen (http nur für localhost)' }
    if (!await safeStorage.isAsyncEncryptionAvailable()) return { ok: false, error: 'Der Schlüsselspeicher von Windows ist nicht verfügbar' }
    const key = existingKey?.trim() || newKey()
    try { deriveKeys(key) } catch { return { ok: false, error: 'Der Schlüssel ist ungültig' } }
    this.saved = { url, keyEnc: (await safeStorage.encryptStringAsync(key)).toString('base64'), device: this.device, rev: 0, meta: {}, lastSync: null, v: 3 }
    this.persist()
    this.lastError = null
    this.schedule()
    void this.now()
    return { ok: true }
  }

  disable(): void {
    this.saved = null
    this.blocked = []
    this.lastError = null
    clearInterval(this.timer)
    clearTimeout(this.kickTimer)
    this.kickTimer = undefined
    this.data.write('sync.json', 'null')
    this.emit()
  }

  async wipe(): Promise<{ ok: boolean; error?: string }> {
    const t = await this.transport()
    const before = this.saved
    if (!t || !before) return { ok: false, error: 'Sync ist aus' }
    const paused = { ...before, reset: true }
    this.saved = paused // no new pass, and a running one throws its result away
    while (this.busy) await new Promise((r) => setTimeout(r, 100)) // its upload must not land after the wipe
    try {
      await t.wipe()
      if (this.saved === paused) { this.saved = { ...paused, rev: 0, meta: {}, pending: {}, epoch: undefined }; this.persist() }
      this.emit()
      return { ok: true }
    } catch (e) {
      if (this.saved === paused) this.saved = before
      return { ok: false, error: msg(e) }
    }
  }

  // The user asked for a pass: after a wipe that is the go-ahead to merge this device into the empty server.
  private resume(): void {
    if (!this.saved?.reset) return
    this.saved = { ...this.saved, reset: false, rev: 0, meta: {}, pending: {}, epoch: undefined }
    this.persist()
  }

  manual(): Promise<void> {
    this.resume()
    return this.now()
  }

  private async transport(): Promise<HttpTransport | null> {
    const key = await this.key()
    if (!this.saved || !key) return null
    return new HttpTransport(this.saved.url, deriveKeys(key).token)
  }

  schedule(): void {
    clearInterval(this.timer)
    const min = this.host.intervalMinutes()
    if (this.saved && min > 0) this.timer = setInterval(() => void this.now(), min * 60_000)
    this.timer?.unref()
  }

  // Called after anything that syncs changed. Not restarted by further changes, so steady browsing cannot starve it.
  kick(): void {
    if (!this.saved || this.kickTimer) return
    this.kickTimer = setTimeout(() => { this.kickTimer = undefined; void this.now() }, 3000)
    this.kickTimer.unref()
  }

  /** This device's state replaces what the others have. */
  takeover(): Promise<void> {
    this.resume()
    this.takingOver = true
    return this.now()
  }

  /** The user deleted on purpose (cleared the history): pass it on instead of asking. */
  allowDelete(kind: RecordKind): void {
    this.forced.push({ kind, action: 'delete' })
    this.kick()
  }

  async now(force?: Force[]): Promise<void> {
    if (force) { this.forced.push(...force); this.resume() } // kept, also when a pass is running right now
    const s = this.saved
    const key = await this.key()
    if (!s || s !== this.saved || s.reset) return // switched off, wiped or started elsewhere while the key was being read
    if (this.busy) { this.again = true; return }
    if (!key) { this.lastError = 'Schlüssel nicht lesbar. Bitte Sync neu einrichten'; this.emit(); return }
    this.busy = true
    this.emit()
    try {
      const groups = this.groups()
      const before = await this.host.read(groups)
      const takeover = this.takingOver, forced = [...this.forced]
      const r = await syncOnce({ transport: new HttpTransport(s.url, deriveKeys(key).token), keys: deriveKeys(key), device: s.device, rev: s.rev, meta: s.meta, state: before, now: Date.now(), groups, takeover, force: forced, pending: (s.pending ??= {}), epoch: s.epoch })
      if (s !== this.saved) { this.kick(); return } // switched off, or a group was switched, while this pass ran
      if (r.applied > 0) await this.host.write(r.state, before)
      if (takeover) this.takingOver = false
      this.forced = this.forced.filter((f) => !forced.includes(f))
      s.epoch = r.epoch || undefined
      if (r.conflicts) this.again = true // another device wrote meanwhile: merge right away
      s.rev = r.rev
      s.meta = r.meta
      s.lastSync = Date.now()
      this.blocked = r.blocked
      this.lastError = r.undecryptable ? `${r.undecryptable} Einträge ließen sich nicht entschlüsseln (anderer Schlüssel?)`
        : r.tooBig ? `${r.tooBig} Einträge sind dem Server zu groß` : null
      this.persist()
    } catch (e) {
      this.lastError = e instanceof ServerReset ? null : msg(e)
      if (s === this.saved) {
        if (e instanceof ServerReset) s.reset = true
        this.persist() // keeps when each change was made, also while offline
      }
    } finally {
      this.busy = false
      this.emit()
      if (this.again) { this.again = false; this.kick() }
    }
  }
}

const msg = (e: unknown) => (e instanceof Error ? (e.name === 'TimeoutError' ? 'Server antwortet nicht' : e.message) : 'Fehlgeschlagen')
