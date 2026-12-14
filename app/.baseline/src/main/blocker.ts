// Ad and tracker blocking inside the network layer (Ghostery engine). Lists ship with the app; listupdate.ts fetches newer ones.
import { ElectronBlocker } from '@ghostery/adblocker-electron'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ipcMain, type Session } from 'electron'

const COSMETIC = '@ghostery/adblocker/inject-cosmetic-filters'
const MUTATION = '@ghostery/adblocker/is-mutation-observer-enabled'

export class Blocker {
  private engine: ElectronBlocker | null = null
  private counts = new Map<number, number>()
  private hosts = new Map<number, Map<string, number>>() // per tab: which hosts were stopped, for the site-info list
  protected on = false
  protected sessions: Session[]
  private onCount: () => void
  protected exempt: (topUrl: string) => boolean

  /** `exempt` answers for the address of the page being looked at: true means the blocker leaves that site alone. */
  constructor(sessions: Session[], onCount: () => void, exempt: (topUrl: string) => boolean = () => false) {
    this.sessions = sessions
    this.onCount = onCount
    this.exempt = exempt
  }

  // The library calls these four on the engine at request time, so wrapping them here covers every session. Order matters:
  // this runs before the first enable, because the cosmetic handlers are registered by reference.
  private guard(engine: ElectronBlocker): void {
    const top = (d: { resourceType: string; url: string; referrer: string; webContents?: { isDestroyed(): boolean; getURL(): string } }): string =>
      d.resourceType === 'mainFrame' ? d.url : d.webContents && !d.webContents.isDestroyed() ? d.webContents.getURL() : d.referrer
    const e = engine as unknown as {
      onBeforeRequest: (d: Parameters<ElectronBlocker['onBeforeRequest']>[0], cb: Parameters<ElectronBlocker['onBeforeRequest']>[1]) => void
      onHeadersReceived: (d: Parameters<ElectronBlocker['onHeadersReceived']>[0], cb: Parameters<ElectronBlocker['onHeadersReceived']>[1]) => void
      onInjectCosmeticFilters: (ev: Parameters<ElectronBlocker['onInjectCosmeticFilters']>[0], url: string, msg?: unknown) => Promise<void>
    }
    const before = e.onBeforeRequest, headers = e.onHeadersReceived, cosmetic = e.onInjectCosmeticFilters
    e.onBeforeRequest = (d, cb) => (this.exempt(top(d)) ? cb({}) : before(d, cb))
    e.onHeadersReceived = (d, cb) => (this.exempt(top(d)) ? cb({}) : headers(d, cb))
    e.onInjectCosmeticFilters = async (ev, url, msg) => { if (!this.exempt(ev.sender.getURL())) await cosmetic(ev, url, msg as never) }
  }

  protected recordBlocked(tabId: number, url: string): void {
    this.counts.set(tabId, (this.counts.get(tabId) ?? 0) + 1)
    try {
      const h = new URL(url).hostname.replace(/^www\./, '')
      const m = this.hosts.get(tabId) ?? new Map<string, number>()
      if (m.size < 200 || m.has(h)) m.set(h, (m.get(h) ?? 0) + 1)
      this.hosts.set(tabId, m)
    } catch { /* not a URL: counted, not listed */ }
    this.onCount()
  }

  // Parsing EasyList costs seconds, so the parsed engine is cached next to the profile and reused while the lists are unchanged.
  load(listDir: string, cacheFile: string, liveFile?: string): { fromCache: boolean } | null {
    if (!existsSync(listDir)) return null
    // Shipped build: `npm run lists` serialises the parsed engine next to the lists, so no start ever parses text.
    const shipped = join(listDir, 'engine.bin')
    // Lists fetched after this release was built win over the shipped ones.
    if (liveFile && existsSync(liveFile) && (!existsSync(shipped) || statSync(liveFile).mtimeMs > statSync(shipped).mtimeMs)) {
      try {
        this.engine = ElectronBlocker.deserialize(readFileSync(liveFile))
        return this.finish(true)
      } catch { /* damaged or from another library version: use the shipped one */ }
    }
    if (existsSync(shipped)) {
      try {
        this.engine = ElectronBlocker.deserialize(readFileSync(shipped))
        return this.finish(true)
      } catch { /* engine from another library version: parse the lists below */ }
    }
    const files = readdirSync(listDir).filter((f) => f.endsWith('.txt')).sort()
    if (!files.length) return null
    const key = files.map((f) => `${f}:${statSync(join(listDir, f)).size}`).join('|')
    const keyFile = cacheFile + '.key'
    let fromCache = false
    try {
      if (existsSync(cacheFile) && readFileSync(keyFile, 'utf8') === key) {
        this.engine = ElectronBlocker.deserialize(readFileSync(cacheFile))
        fromCache = true
      }
    } catch { /* stale or corrupt cache: rebuild below */ }
    if (!this.engine) {
      this.engine = ElectronBlocker.parse(files.map((f) => readFileSync(join(listDir, f), 'utf8')).join('\n'))
      const res = join(listDir, 'resources.json')
      if (existsSync(res)) { const text = readFileSync(res, 'utf8'); this.engine.updateResources(text, String(text.length)) }
      writeFileSync(cacheFile, this.engine.serialize())
      writeFileSync(keyFile, key)
    }
    return this.finish(fromCache)
  }

  private finish(fromCache: boolean): { fromCache: boolean } {
    const engine = this.engine!
    this.guard(engine)
    engine.on('request-blocked', (r) => this.recordBlocked(r.tabId, r.url))
    if (this.on) for (const s of this.sessions) this.enable(s)
    // No rule count here: getFilters() unpacks every rule of the compact engine (226 ms and 50 MB, measured).
    return { fromCache }
  }

  /** Takes over a freshly built engine while running. */
  swap(bin: Buffer): void {
    const next = ElectronBlocker.deserialize(bin) // throws before anything is switched off
    if (this.engine && this.on) for (const s of this.sessions) this.disable(s)
    this.engine = next
    this.finish(true)
  }

  setEnabled(on: boolean): void {
    if (on === this.on) return
    this.on = on
    if (!this.loaded) return
    for (const s of this.sessions) { if (on) this.enable(s); else this.disable(s) }
  }

  // The library registers its two ipcMain handlers per session, but Electron allows one handler per channel and the handlers are
  // identical for one engine. So: replace before enabling, and put them back after a disable while another session still blocks.
  protected get loaded(): boolean { return this.engine !== null }

  protected enable(s: Session): void {
    const e = this.engine!
    if (e.isBlockingEnabled(s)) return
    ipcMain.removeHandler(COSMETIC); ipcMain.removeHandler(MUTATION)
    e.enableBlockingInSession(s)
    // The library has every response asked about, but it only adds a CSP header to documents: ask for those alone.
    s.webRequest.onHeadersReceived({ urls: ['http://*/*', 'https://*/*'], types: ['mainFrame', 'subFrame'] }, (d, cb) => e.onHeadersReceived(d, cb))
  }

  protected disable(s: Session): void {
    const e = this.engine!
    if (!e.isBlockingEnabled(s)) return
    e.disableBlockingInSession(s)
    if (this.sessions.some((o) => e.isBlockingEnabled(o))) {
      ipcMain.handle(COSMETIC, e.onInjectCosmeticFilters); ipcMain.handle(MUTATION, e.onIsMutationObserverEnabled)
    }
  }

  addSession(s: Session): void {
    if (this.sessions.includes(s)) return
    this.sessions.push(s)
    if (this.on && this.loaded) this.enable(s)
  }

  get ready(): boolean { return this.loaded }
  blocked(wcId: number): number { return this.counts.get(wcId) ?? 0 }
  reset(wcId: number): void { this.counts.delete(wcId); this.hosts.delete(wcId) }
  /** The hosts stopped most often on this tab. */
  top(wcId: number, n = 6): { host: string; count: number }[] {
    return [...(this.hosts.get(wcId) ?? [])].sort((a, b) => b[1] - a[1]).slice(0, n).map(([host, count]) => ({ host, count }))
  }
}
