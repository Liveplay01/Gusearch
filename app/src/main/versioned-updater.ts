// Auto-update for the flat, single-installation layout. No versioned folders, no separate launcher:
// update files are staged in %LOCALAPPDATA%\Gusearch\pending\<version>\ and applied on the next start,
// overwriting the running installation in place. Shortcuts keep pointing at the same stable Gusearch.exe,
// so no new .exe per version and no broken shortcuts.
import { app, net } from 'electron'
import { createReadStream, createWriteStream, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { basename, dirname, join, relative, sep } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { parseVersion } from '../core/update.ts'
import { isUpdateVersionNewer, parseUpdateManifest, payloadFiles, type UpdateFile } from '../core/versioned-update.ts'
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
  private readyVersion = ''

  constructor(hooks: UpdaterHooks) {
    this.hooks = hooks
    this.state = { phase: 'idle', current: app.getVersion(), version: '', percent: 0, message: '', notes: '', packaged: app.isPackaged, auto: hooks.enabled() }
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
    // Flat layout: no installer to hold. Updates are applied on next start.
  }

  install(): void {
    if (this.state.phase !== 'ready' || !this.readyVersion) return
    try {
      this.markPending(this.readyVersion)
      app.relaunch()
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
      const staging = join(this.localUpdateRoot(), 'pending', version)

      this.set({ phase: 'downloading', version, percent: 0, notes: plainNotes(release.body), message: `Version ${version} wird vorbereitet …` })
      await this.stageUpdateFiles({
        currentDir,
        targetDir: staging,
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

  // Apply a previously staged pending update: copy staged files over the running installation.
  // Files that are locked (the running exe) are renamed aside and replaced; leftovers are cleaned on the following start.
  async applyPending(): Promise<void> {
    const root = this.localUpdateRoot()
    const marker = join(root, 'pending-version.txt')
    let version: string | null = null
    try { version = readFileSync(marker, 'utf8').trim() || null } catch { return }
    if (!version) return
    const pendingDir = join(root, 'pending', version)
    if (!existsSync(pendingDir)) {
      rmSync(marker, { force: true })
      return
    }
    const cleanup = this.readCleanup(root)
    for (const backup of cleanup) {
      try { rmSync(backup, { force: true }) } catch { /* locked, try again next start */ }
    }
    this.writeCleanup(root, [])

    const currentDir = dirname(process.execPath)
    const files = payloadFiles(pendingDir)
    const leftovers: string[] = []
    for (const file of files) {
      const source = join(pendingDir, file.path)
      const target = join(currentDir, ...file.path.split('/'))
      try { mkdirSync(dirname(target), { recursive: true }) } catch { /* exists */ }
      try {
        copyFileSync(source, target)
      } catch {
        // Target is locked (e.g. Gusearch.exe is running): move it aside, then copy.
        const backup = `${target}.update`
        try { renameSync(target, backup) } catch { /* cannot rename either: give up on this file */ }
        try { copyFileSync(source, target) } catch { /* cannot replace: leave as-is */ }
        leftovers.push(backup)
      }
    }
    if (leftovers.length) this.writeCleanup(root, leftovers)
    rmSync(pendingDir, { recursive: true, force: true })
    rmSync(marker, { force: true })
  }

  private readCleanup(root: string): string[] {
    try {
      const text = readFileSync(join(root, 'pending-cleanup.txt'), 'utf8')
      return text.split('\n').filter(Boolean)
    } catch { return [] }
  }

  private writeCleanup(root: string, paths: string[]): void {
    try { writeFileSync(join(root, 'pending-cleanup.txt'), paths.join('\n'), 'utf8') } catch { /* best effort */ }
  }

  private markPending(version: string): void {
    const root = this.localUpdateRoot()
    mkdirSync(root, { recursive: true })
    const marker = join(root, 'pending-version.txt')
    const temporary = `${marker}.tmp`
    writeFileSync(temporary, version, 'utf8')
    renameSync(temporary, marker)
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

  // Reuse the verified staging logic: downloads into targetDir, hardlinks/copies unchanged files from currentDir.
  private async stageUpdateFiles(options: {
    currentDir: string
    targetDir: string
    version: string
    files: UpdateFile[]
    download: (file: UpdateFile, temporaryPath: string) => Promise<void>
    onProgress?: (percent: number) => void
  }): Promise<void> {
    const { currentDir, targetDir, version, files, download, onProgress } = options
    const marker = join(targetDir, '.gusearch-version')
    if (existsSync(targetDir)) {
      let existingVersion = ''
      try { existingVersion = readFileSync(marker, 'utf8').trim() } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      }
      if (existingVersion && existingVersion !== version) throw new Error('Der Zielordner des Updates gehört nicht zu dieser Version')
      if (existingVersion === version) {
        const complete = await Promise.all(files.map((file) => this.matches(join(targetDir, ...file.path.split('/')), file)))
        if (complete.every(Boolean)) { onProgress?.(100); return }
      }
      rmSync(targetDir, { recursive: true, force: true })
    }

    mkdirSync(dirname(targetDir), { recursive: true })
    for (const name of readdirSync(dirname(targetDir))) {
      if (name.startsWith(`${basename(targetDir)}.staging-`)) rmSync(join(dirname(targetDir), name), { recursive: true, force: true })
    }
    const staging = `${targetDir}.staging-${process.pid}-${Date.now()}`
    rmSync(staging, { recursive: true, force: true })
    mkdirSync(staging, { recursive: true })
    const total = files.reduce((sum, file) => sum + file.size, 0)
    let completed = 0
    let next = 0
    let stopScheduling = false
    const workers = Array.from({ length: Math.min(4, Math.max(1, files.length)) }, async () => {
      while (!stopScheduling) {
        const index = next++
        const file = files[index]
        if (!file) return
        try {
          const destination = join(staging, ...file.path.split('/'))
          mkdirSync(dirname(destination), { recursive: true })
          const current = join(currentDir, ...file.path.split('/'))
          if (await this.matches(current, file)) {
            try { require('node:fs').linkSync(current, destination) } catch { require('node:fs').copyFileSync(current, destination) }
          } else {
            const temporary = `${destination}.tmp`
            await download(file, temporary)
            if (statSync(temporary).size !== file.size || await this.hashFile(temporary) !== file.sha512) throw new Error(`Update-Datei ist beschädigt: ${file.path}`)
            renameSync(temporary, destination)
          }
          completed += file.size
          onProgress?.(total === 0 ? 100 : Math.min(100, Math.round(completed * 100 / total)))
        } catch (error) {
          stopScheduling = true
          throw error
        }
      }
    })
    try {
      const results = await Promise.allSettled(workers)
      const failed = results.find((result): result is PromiseRejectedResult => result.status === 'rejected')
      if (failed) throw failed.reason
      writeFileSync(join(staging, '.gusearch-version'), version, 'utf8')
      renameSync(staging, targetDir)
      onProgress?.(100)
    } catch (error) {
      rmSync(staging, { recursive: true, force: true })
      throw error
    }
  }

  private async matches(path: string, file: UpdateFile): Promise<boolean> {
    try { return statSync(path).size === file.size && await this.hashFile(path) === file.sha512 } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
      throw error
    }
  }

  private async hashFile(path: string): Promise<string> {
    const hash = createHash('sha512')
    for await (const chunk of createReadStream(path)) hash.update(chunk)
    return hash.digest('base64')
  }
}
