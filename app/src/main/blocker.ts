// Ad and tracker blocking inside the network layer (Ghostery engine). Lists ship with the app; nothing is fetched at runtime.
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
  private on = false
  private sessions: Session[]
  private onCount: () => void

  constructor(sessions: Session[], onCount: () => void) {
    this.sessions = sessions
    this.onCount = onCount
  }

  // Parsing EasyList costs seconds, so the parsed engine is cached next to the profile and reused while the lists are unchanged.
  load(listDir: string, cacheFile: string): { rules: number; fromCache: boolean } | null {
    if (!existsSync(listDir)) return null
    // Shipped build: `npm run lists` serialises the parsed engine next to the lists, so no start ever parses text.
    const shipped = join(listDir, 'engine.bin')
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
      writeFileSync(cacheFile, this.engine.serialize())
      writeFileSync(keyFile, key)
    }
    return this.finish(fromCache)
  }

  private finish(fromCache: boolean): { rules: number; fromCache: boolean } {
    const engine = this.engine!
    engine.on('request-blocked', (r) => {
      this.counts.set(r.tabId, (this.counts.get(r.tabId) ?? 0) + 1)
      try {
        const h = new URL(r.url).hostname.replace(/^www\./, '')
        const m = this.hosts.get(r.tabId) ?? new Map<string, number>()
        if (m.size < 200 || m.has(h)) m.set(h, (m.get(h) ?? 0) + 1)
        this.hosts.set(r.tabId, m)
      } catch { /* not a URL: counted, not listed */ }
      this.onCount()
    })
    if (this.on) for (const s of this.sessions) this.enable(s)
    return { rules: engine.getFilters().networkFilters.length, fromCache }
  }

  setEnabled(on: boolean): void {
    if (on === this.on) return
    this.on = on
    if (!this.engine) return
    for (const s of this.sessions) { if (on) this.enable(s); else this.disable(s) }
  }

  // The library registers its two ipcMain handlers per session, but Electron allows one handler per channel and the handlers are
  // identical for one engine. So: replace before enabling, and put them back after a disable while another session still blocks.
  private enable(s: Session): void {
    const e = this.engine!
    if (e.isBlockingEnabled(s)) return
    ipcMain.removeHandler(COSMETIC); ipcMain.removeHandler(MUTATION)
    e.enableBlockingInSession(s)
  }

  private disable(s: Session): void {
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
    if (this.on && this.engine) this.enable(s)
  }

  get ready(): boolean { return this.engine !== null }
  blocked(wcId: number): number { return this.counts.get(wcId) ?? 0 }
  reset(wcId: number): void { this.counts.delete(wcId); this.hosts.delete(wcId) }
  /** The hosts stopped most often on this tab. */
  top(wcId: number, n = 6): { host: string; count: number }[] {
    return [...(this.hosts.get(wcId) ?? [])].sort((a, b) => b[1] - a[1]).slice(0, n).map(([host, count]) => ({ host, count }))
  }
}
