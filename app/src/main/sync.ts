// Sync service: owns the connection settings, runs passes on a timer and after local changes. The key is stored with Windows' own keystore.
import { randomBytes } from 'node:crypto'
import { safeStorage } from 'electron'
import { deriveKeys, newKey } from '../core/crypto.ts'
import { groupOf, syncOnce, type LocalState, type Meta, type RecordKind } from '../core/sync.ts'
import { DEFAULT_GROUPS, hasSettings, SYNC_GROUPS, type SyncGroup } from '../core/syncsettings.ts'
import { HttpTransport, checkServerUrl } from '../core/transport.ts'
import type { SyncStatus } from '../shared/types.ts'
import type { Data } from './data.ts'

type Saved = { url: string; keyEnc: string; device: string; rev: number; meta: Meta; lastSync: number | null; groups?: SyncGroup[] }

export type SyncHost = {
  read: (groups: SyncGroup[]) => LocalState
  write: (s: LocalState, before: LocalState) => void // `before` is what the pass started from: edits made meanwhile must survive
  intervalMinutes: () => number
  onStatus: (s: SyncStatus) => void
}

export class SyncService {
  private saved: Saved | null = null
  private device: string
  private busy = false
  private lastError: string | null = null
  private blocked: Exclude<RecordKind, 'setting'>[] = []
  private timer?: NodeJS.Timeout
  private kickTimer?: NodeJS.Timeout
  private data: Data
  private host: SyncHost

  constructor(data: Data, host: SyncHost) {
    this.data = data
    this.host = host
    try { this.saved = JSON.parse(data.read('sync.json') ?? 'null') as Saved | null } catch { this.saved = null }
    this.device = this.saved?.device ?? randomBytes(6).toString('hex')
  }

  status(): SyncStatus {
    return { enabled: !!this.saved, url: this.saved?.url ?? '', lastSync: this.saved?.lastSync ?? null, lastError: this.lastError, busy: this.busy, blocked: this.blocked, groups: this.groups() }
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
    this.saved = { url, keyEnc: (await safeStorage.encryptStringAsync(key)).toString('base64'), device: this.device, rev: 0, meta: {}, lastSync: null }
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
    this.data.write('sync.json', 'null')
    this.emit()
  }

  async wipe(): Promise<{ ok: boolean; error?: string }> {
    const t = await this.transport()
    if (!t) return { ok: false, error: 'Sync ist aus' }
    try { await t.wipe(); if (this.saved) { this.saved.rev = 0; this.saved.meta = {}; this.persist() }; return { ok: true } } catch (e) { return { ok: false, error: msg(e) } }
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

  // Called after local edits to bookmarks, spaces, pins or notes: one pass a few seconds later, however many edits came in.
  kick(): void {
    if (!this.saved) return
    clearTimeout(this.kickTimer)
    this.kickTimer = setTimeout(() => void this.now(), 5000)
    this.kickTimer.unref()
  }

  async now(force?: { kind: RecordKind; action: 'delete' | 'restore' }[]): Promise<void> {
    const s = this.saved
    const key = await this.key()
    if (!s || s !== this.saved || this.busy) return // switched off or started elsewhere while the key was being read
    if (!key) { this.lastError = 'Schlüssel nicht lesbar. Bitte Sync neu einrichten'; this.emit(); return }
    this.busy = true
    this.emit()
    try {
      const groups = this.groups()
      const before = this.host.read(groups)
      const r = await syncOnce({ transport: new HttpTransport(s.url, deriveKeys(key).token), keys: deriveKeys(key), device: s.device, rev: s.rev, meta: s.meta, state: before, now: Date.now(), groups, force })
      if (s !== this.saved) { this.kick(); return } // switched off, or a group was switched, while this pass ran
      if (r.applied > 0) this.host.write(r.state, before)
      s.rev = r.rev
      s.meta = r.meta
      s.lastSync = Date.now()
      this.blocked = r.blocked
      this.lastError = r.undecryptable ? `${r.undecryptable} Einträge ließen sich nicht entschlüsseln (anderer Schlüssel?)` : null
      this.persist()
    } catch (e) {
      this.lastError = msg(e)
    } finally {
      this.busy = false
      this.emit()
    }
  }
}

const msg = (e: unknown) => (e instanceof Error ? (e.name === 'TimeoutError' ? 'Server antwortet nicht' : e.message) : 'Fehlgeschlagen')
