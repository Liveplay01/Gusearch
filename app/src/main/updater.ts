// Auto-update through electron-updater: check and download quietly, install silently when the app exits.
// Nothing here runs in development or in the test harness; main decides when to call check().
import { app } from 'electron'
import type { UpdateState } from '../shared/types.ts'

export type UpdaterHooks = {
  enabled: () => boolean
  allowPrerelease: () => boolean
  onState: (s: UpdateState) => void
  onReady: (version: string) => void
  onManual: (text: string) => void
}

const message = (e: unknown): string => {
  const text = e instanceof Error ? e.message : String(e)
  return text.replace(/\s+/g, ' ').slice(0, 180)
}

// GitHub gives the release notes as HTML (or a list of per-version entries). The settings page shows short plain text.
const plainNotes = (raw: unknown): string => {
  const text = typeof raw === 'string' ? raw : Array.isArray(raw) ? raw.map((r) => (r && typeof r === 'object' && 'note' in r ? String((r as { note: unknown }).note ?? '') : '')).join('\n') : ''
  return text
    .replace(/<\/(li|p|h\d|div|ul|ol)>|<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
    .slice(0, 600)
}

export class Updater {
  private state: UpdateState
  private manual = false
  private hooks: UpdaterHooks
  private lib: typeof import('electron-updater').autoUpdater | undefined

  constructor(hooks: UpdaterHooks) {
    this.hooks = hooks
    this.state = { phase: 'idle', current: app.getVersion(), version: '', percent: 0, message: '', notes: '', packaged: app.isPackaged, auto: hooks.enabled() }
  }

  // electron-updater costs about 200 ms to load (measured), and the first check is 20 s after the start: load it then.
  private updater() {
    if (this.lib) return this.lib
    const { autoUpdater } = require('electron-updater') as typeof import('electron-updater')
    this.lib = autoUpdater
    autoUpdater.autoDownload = false // the user sees the version first; download starts right after
    autoUpdater.autoInstallOnAppQuit = true // a finished update installs on exit without interrupting the current session
    autoUpdater.on('checking-for-update', () => this.set({ phase: 'checking', message: 'Suche nach Updates …' }))
    autoUpdater.on('update-available', (info) => {
      this.set({ phase: 'available', version: info.version, percent: 0, notes: plainNotes(info.releaseNotes), message: `Version ${info.version} wird geladen …` })
      void autoUpdater.downloadUpdate().catch((e: unknown) => this.fail(e))
    })
    autoUpdater.on('update-not-available', () => {
      this.set({ phase: 'none', version: '', percent: 0, notes: '', message: 'Auf dem neuesten Stand' })
      if (this.manual) this.hooks.onManual(`Gusearch ${app.getVersion()} ist aktuell`)
    })
    autoUpdater.on('download-progress', (p) => this.set({ phase: 'downloading', percent: Math.max(0, Math.min(100, Math.round(p.percent))) }))
    autoUpdater.on('update-downloaded', (info) => {
      this.set({ phase: 'ready', version: info.version, percent: 100, notes: plainNotes(info.releaseNotes) || this.state.notes, message: `Version ${info.version} wird beim Beenden automatisch installiert` })
      this.hooks.onReady(info.version)
    })
    autoUpdater.on('error', (e) => this.fail(e))
    return autoUpdater
  }

  private set(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch, auto: this.hooks.enabled() }
    this.hooks.onState(this.get())
  }

  private fail(e: unknown): void {
    const text = message(e)
    this.set({ phase: 'error', message: `Update fehlgeschlagen: ${text}` })
    if (this.manual) this.hooks.onManual(`Update-Suche fehlgeschlagen: ${text}`)
    if (this.manual) this.manual = false
  }

  get(): UpdateState {
    return { ...this.state, auto: this.hooks.enabled() }
  }

  async check(manual: boolean): Promise<void> {
    this.manual = manual
    if (!app.isPackaged) {
      this.set({ phase: 'off', message: 'Updates gibt es nur in der installierten Version' })
      if (manual) this.hooks.onManual('Nur die installierte Version kann sich selbst aktualisieren')
      return
    }
    try {
      const updater = this.updater()
      updater.allowPrerelease = this.hooks.allowPrerelease()
      await updater.checkForUpdates()
    } catch (e) { this.fail(e) }
  }

  /** This exit must not run a downloaded installer; the next one does. */
  holdInstall(): void {
    if (this.lib) this.lib.autoInstallOnAppQuit = false
  }

  install(): void {
    if (this.state.phase !== 'ready') return
    // Silent: no installer wizard between the click and the new version. forceRunAfter starts Gusearch again by itself.
    setImmediate(() => this.updater().quitAndInstall(true, true))
  }
}
