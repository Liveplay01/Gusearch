import { app, net } from 'electron'
import { createWriteStream, existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { parseVersion } from '../core/update.ts'
import { isUpdateVersionNewer, parseUpdateManifest, stageUpdateFiles, type UpdateFile } from '../core/versioned-update.ts'
import type { UpdateState } from '../shared/types.ts'

const OWNER = 'Liveplay01'
const REPO = 'Gusearch'
const API = `https://api.github.com/repos/${OWNER}/${REPO}`

type UpdaterHooks = {
  enabled: () => boolean
  allowPrerelease: () => boolean
  onState: (state: UpdateState) => void
  onReady: (version: string) => void
  onManual: (message: string) => void
}

type Release = {
  tag_name?: unknown
  prerelease?: unknown
  draft?: unknown
  body?: unknown
  assets?: unknown
}

const releaseVersion = (tag: string): string => tag.replace(/^v/, '')

const plainNotes = (value: unknown): string => typeof value === 'string'
  ? value.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim().slice(0, 600)
  : ''

export class Updater {
  private state: UpdateState
  private hooks: UpdaterHooks
  private busy = false
  private manual = false
  private held = false
  private readyVersion = ''

  constructor(hooks: UpdaterHooks) {
    this.hooks = hooks
    this.state = { phase: 'idle', current: app.getVersion(), version: '', percent: 0, message: '', notes: '', packaged: app.isPackaged, auto: hooks.enabled() }
    app.on('will-quit', () => this.activateOnQuit())
  }

  private set(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch, auto: this.hooks.enabled() }
    this.hooks.onState(this.get())
  }

  private fail(error: unknown): void {
    const text = error instanceof Error ? error.message : String(error)
    this.set({ phase: 'error', message: `Update fehlgeschlagen: ${text.replace(/\s+/g, ' ').slice(0, 180)}` })
    if (this.manual) this.hooks.onManual(`Update fehlgeschlagen: ${text.replace(/\s+/g, ' ').slice(0, 180)}`)
    this.manual = false
  }

  get(): UpdateState {
    return { ...this.state, auto: this.hooks.enabled() }
  }

  holdInstall(): void {
    this.held = true
  }

  install(): void {
    if (this.state.phase !== 'ready' || !this.readyVersion) return
    try {
      const launcher = process.env.GUSEARCH_LAUNCHER
      if (!launcher || !existsSync(launcher)) throw new Error('Der stabile Gusearch-Starter wurde nicht gefunden')
      this.activate(this.readyVersion)
      app.relaunch({ execPath: launcher, args: process.argv.slice(1) })
      app.quit()
    } catch (error) {
      this.fail(error)
    }
  }

  async check(manual: boolean): Promise<void> {
    this.manual = manual
    if (!app.isPackaged || process.platform !== 'win32') {
      this.set({ phase: 'off', message: 'Automatische Updates gibt es nur in der installierten Windows-Version' })
      if (manual) this.hooks.onManual('Updates gibt es nur in der installierten Windows-Version')
      return
    }
    if (this.busy) return
    this.busy = true
    this.set({ phase: 'checking', message: 'Suche nach Updates …' })
    try {
      const release = await this.latestRelease()
      if (typeof release.tag_name !== 'string' || release.draft === true) throw new Error('GitHub hat keine gültige Release-Version geliefert')
      const version = releaseVersion(release.tag_name)
      if (!parseVersion(version)) throw new Error(`Ungültige Release-Version: ${release.tag_name}`)
      if (!isUpdateVersionNewer(version, app.getVersion())) {
        this.set({ phase: 'none', version: '', percent: 0, notes: '', message: 'Auf dem neuesten Stand' })
        if (this.manual) this.hooks.onManual(`Gusearch ${app.getVersion()} ist aktuell`)
        this.manual = false
        return
      }

      const asset = this.manifestAsset(release)
      if (!asset) throw new Error('Die GitHub-Release enthält kein versioniertes Update-Manifest')
      const response = await net.fetch(asset, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'Gusearch' }, signal: AbortSignal.timeout(30_000) })
      if (!response.ok) throw new Error(`Update-Manifest: HTTP ${response.status}`)
      const manifest = parseUpdateManifest(await response.json(), version, OWNER, REPO)
      const currentDir = dirname(process.execPath)
      const versionsRoot = join(this.localUpdateRoot(), 'versions')
      const targetDir = join(versionsRoot, manifest.version)

      this.set({ phase: 'downloading', version, percent: 0, notes: plainNotes(release.body), message: `Version ${version} wird vorbereitet …` })
      await stageUpdateFiles({
        currentDir,
        targetDir,
        version,
        files: manifest.files,
        download: (file, temporaryPath) => this.download(file, temporaryPath),
        onProgress: (percent) => this.set({ phase: 'downloading', percent, version, message: `Version ${version} wird vorbereitet …` }),
      })
      this.readyVersion = manifest.version
      this.set({ phase: 'ready', version, percent: 100, notes: plainNotes(release.body), message: `Version ${version} wird beim nächsten Start verwendet` })
      this.hooks.onReady(version)
    } catch (error) {
      this.fail(error)
    } finally {
      this.busy = false
    }
  }

  private async latestRelease(): Promise<Release> {
    const url = this.hooks.allowPrerelease() ? `${API}/releases?per_page=50` : `${API}/releases/latest`
    const response = await net.fetch(url, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'Gusearch' }, signal: AbortSignal.timeout(15_000) })
    if (!response.ok) throw new Error(`GitHub-Release: HTTP ${response.status}`)
    const json: unknown = await response.json()
    if (!this.hooks.allowPrerelease()) {
      if (!json || typeof json !== 'object') throw new Error('GitHub hat keine gültige Release geliefert')
      return json as Release
    }
    if (!Array.isArray(json)) throw new Error('GitHub hat keine gültige Release-Liste geliefert')
    const release = json.find((item) => item && typeof item === 'object' && (item as Release).draft !== true && (item as Release).prerelease === true)
    if (!release || typeof release !== 'object') throw new Error('Keine Vorabversion auf GitHub gefunden')
    return release as Release
  }

  private manifestAsset(release: Release): string | null {
    if (!Array.isArray(release.assets)) return null
    const asset = release.assets.find((item) => item && typeof item === 'object' && (item as { name?: unknown }).name === 'update-manifest.json') as { browser_download_url?: unknown } | undefined
    if (typeof asset?.browser_download_url !== 'string') return null
    try {
      const url = new URL(asset.browser_download_url)
      return url.protocol === 'https:' && url.hostname === 'github.com' && !url.port && !url.username && !url.password &&
        url.pathname.startsWith(`/${OWNER}/${REPO}/releases/download/`) && !url.search && !url.hash
        ? url.href
        : null
    } catch { return null }
  }

  private async download(file: UpdateFile, temporaryPath: string): Promise<void> {
    const response = await net.fetch(file.url, { headers: { 'user-agent': 'Gusearch' }, signal: AbortSignal.timeout(180_000) })
    if (!response.ok) throw new Error(`Download von ${file.path}: HTTP ${response.status}`)
    if (!response.body) throw new Error(`Leere Antwort für ${file.path}`)
    await pipeline(Readable.from(response.body as AsyncIterable<Uint8Array>), createWriteStream(temporaryPath, { flags: 'wx' }))
  }

  private localUpdateRoot(): string {
    const local = process.env.LOCALAPPDATA
    if (!local) throw new Error('Der Windows-Ordner für lokale Updates ist nicht verfügbar')
    return join(local, 'Gusearch')
  }

  private activate(version: string): void {
    if (!/^\d+\.\d+(?:\.\d+)?(?:[-+][A-Za-z0-9.-]+)?$/.test(version)) throw new Error('Ungültige Update-Version')
    const versionDir = join(this.localUpdateRoot(), 'versions', version)
    if (!existsSync(join(versionDir, 'GusearchApp.exe'))) throw new Error('Das vorbereitete Update ist unvollständig')
    const root = this.localUpdateRoot()
    const marker = join(root, 'active-version.txt')
    mkdirSync(root, { recursive: true })
    const temporary = `${marker}.tmp`
    writeFileSync(temporary, version, 'utf8')
    renameSync(temporary, marker)
  }

  private activateOnQuit(): void {
    if (this.held || this.state.phase !== 'ready' || !this.readyVersion) return
    try { this.activate(this.readyVersion) } catch (error) { this.fail(error) }
  }
}
