// Auto-update through electron-updater: check quietly, download in the background, install on the next start.
// Nothing here runs in development or in the test harness; main decides when to call check().
import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateState } from '../shared/types.ts'

export type UpdaterHooks = {
  enabled: () => boolean
  onState: (s: UpdateState) => void
  onReady: (version: string) => void
  onManual: (text: string) => void
}

const message = (e: unknown): string => {
  const text = e instanceof Error ? e.message : String(e)
  return text.replace(/\s+/g, ' ').slice(0, 180)
}

export class Updater {
  private state: UpdateState
  private manual = false
  private hooks: UpdaterHooks

  constructor(hooks: UpdaterHooks) {
    this.hooks = hooks
    this.state = { phase: 'idle', current: app.getVersion(), version: '', percent: 0, message: '', packaged: app.isPackaged, auto: hooks.enabled() }
    autoUpdater.autoDownload = false // the user sees the version first; download starts right after
    autoUpdater.autoInstallOnAppQuit = true // closing the app installs a finished download, never a forced restart
    autoUpdater.allowPrerelease = false
    autoUpdater.on('checking-for-update', () => this.set({ phase: 'checking', message: 'Suche nach Updates …' }))
    autoUpdater.on('update-available', (info) => {
      this.set({ phase: 'available', version: info.version, percent: 0, message: `Version ${info.version} wird geladen …` })
      void autoUpdater.downloadUpdate().catch((e: unknown) => this.fail(e))
    })
    autoUpdater.on('update-not-available', () => {
      this.set({ phase: 'none', version: '', percent: 0, message: 'Auf dem neuesten Stand' })
      if (this.manual) this.hooks.onManual(`Gusearch ${app.getVersion()} ist aktuell`)
    })
    autoUpdater.on('download-progress', (p) => this.set({ phase: 'downloading', percent: Math.max(0, Math.min(100, Math.round(p.percent))) }))
    autoUpdater.on('update-downloaded', (info) => {
      this.set({ phase: 'ready', version: info.version, percent: 100, message: `Version ${info.version} ist bereit` })
      this.hooks.onReady(info.version)
    })
    autoUpdater.on('error', (e) => this.fail(e))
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
    try { await autoUpdater.checkForUpdates() } catch (e) { this.fail(e) }
  }

  install(): void {
    if (this.state.phase !== 'ready') return
    setImmediate(() => autoUpdater.quitAndInstall(false, true))
  }
}
