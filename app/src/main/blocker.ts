// Ad and tracker blocking inside the network layer (Ghostery engine). Lists ship with the app; listupdate.ts fetches newer ones.
import { ElectronBlocker } from '@ghostery/adblocker-electron'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ipcMain, type Session } from 'electron'
import { Worker } from 'node:worker_threads'

const COSMETIC = '@ghostery/adblocker/inject-cosmetic-filters'
const MUTATION = '@ghostery/adblocker/is-mutation-observer-enabled'

type MatchWorker = { engine: ElectronBlocker; worker: Worker; failed: boolean }
type MatchRequest = Parameters<ElectronBlocker['onBeforeRequest']>[0]
type MatchCallback = Parameters<ElectronBlocker['onBeforeRequest']>[1]
type MatchResponse = { cancel?: boolean; redirectURL?: string }
type MatchReply = { id: number; response?: MatchResponse; blocked?: boolean; tabId?: number; url?: string; error?: string }

export class Blocker {
  private engine: ElectronBlocker | null = null
  private matcher: MatchWorker | null = null
  private nextMatchId = 0
  private pending = new Map<number, { worker: Worker; details: MatchRequest; callback: MatchCallback; fallback: (details: MatchRequest, callback: MatchCallback) => void }>()
  private failedWorkers = new WeakSet<Worker>()
  private counts = new Map<number, number>()
  private hosts = new Map<number, Map<string, number>>() // per tab: which hosts were stopped, for the site-info list
  private on = false
  private sessions: Session[]
  private onCount: () => void
  private exempt: (topUrl: string) => boolean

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
      onBeforeRequest: (d: MatchRequest, cb: MatchCallback) => void
      onHeadersReceived: (d: Parameters<ElectronBlocker['onHeadersReceived']>[0], cb: Parameters<ElectronBlocker['onHeadersReceived']>[1]) => void
      onInjectCosmeticFilters: (ev: Parameters<ElectronBlocker['onInjectCosmeticFilters']>[0], url: string, msg?: unknown) => Promise<void>
    }
    const before = e.onBeforeRequest, headers = e.onHeadersReceived, cosmetic = e.onInjectCosmeticFilters
    e.onBeforeRequest = (d, cb) => {
      if (this.exempt(top(d))) { cb({}); return }
      const matcher = this.matcher
      if (!matcher || matcher.engine !== engine || matcher.failed) { before(d, cb); return }
      const id = ++this.nextMatchId
      this.pending.set(id, { worker: matcher.worker, details: d, callback: cb, fallback: before })
      try {
        matcher.worker.postMessage({
          id,
          details: {
            id: d.id,
            url: d.url,
            resourceType: d.resourceType,
            referrer: d.referrer,
            webContentsId: d.webContentsId,
          },
        })
      } catch (error) {
        this.pending.delete(id)
        console.error('blocker matcher worker:', error)
        before(d, cb)
      }
    }
    e.onHeadersReceived = (d, cb) => (this.exempt(top(d)) ? cb({}) : headers(d, cb))
    e.onInjectCosmeticFilters = async (ev, url, msg) => { if (!this.exempt(ev.sender.getURL())) await cosmetic(ev, url, msg as never) }
  }

  private startMatcher(engine: ElectronBlocker): void {
    if (this.matcher?.engine === engine) return
    const previous = this.matcher
    const worker = new Worker(join(__dirname, 'blockerworker.js'), { workerData: { serialized: engine.serialize() } })
    worker.unref()
    this.matcher = { engine, worker, failed: false }
    worker.on('message', (reply: MatchReply) => {
      const pending = this.pending.get(reply.id)
      if (!pending || pending.worker !== worker) return
      this.pending.delete(reply.id)
      if (reply.error || !reply.response) {
        console.error('blocker matcher worker:', reply.error ?? 'invalid response')
        pending.fallback(pending.details, pending.callback)
        return
      }
      if (reply.blocked && reply.tabId !== undefined && reply.url !== undefined) this.recordBlocked(reply.tabId, reply.url)
      pending.callback(reply.response)
    })
    worker.on('error', (error) => this.failMatcher(worker, error instanceof Error ? error : new Error(String(error))))
    worker.on('exit', (code) => {
      const hasPending = [...this.pending.values()].some((request) => request.worker === worker)
      if (code !== 0 || hasPending) this.failMatcher(worker, new Error(`worker exited (${code})`))
    })
    if (previous) {
      try { previous.worker.postMessage({ stop: true }) } catch (error) { this.failMatcher(previous.worker, error instanceof Error ? error : new Error(String(error))) }
    }
  }

  private failMatcher(worker: Worker, error: Error): void {
    if (this.failedWorkers.has(worker)) return
    this.failedWorkers.add(worker)
    if (this.matcher?.worker === worker) this.matcher.failed = true
    console.error('blocker matcher worker:', error)
    for (const [id, request] of this.pending) {
      if (request.worker !== worker) continue
      this.pending.delete(id)
      request.fallback(request.details, request.callback)
    }
  }

  private recordBlocked(tabId: number, url: string): void {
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
  load(listDir: string, cacheFile: string, liveFile?: string): { rules: number; fromCache: boolean } | null {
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

  private finish(fromCache: boolean): { rules: number; fromCache: boolean } {
    const engine = this.engine!
    this.guard(engine)
    engine.on('request-blocked', (r) => this.recordBlocked(r.tabId, r.url))
    if (this.on) for (const s of this.sessions) this.enable(s)
    return { rules: engine.getFilters().networkFilters.length, fromCache }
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
    if (!this.engine) return
    for (const s of this.sessions) { if (on) this.enable(s); else this.disable(s) }
  }

  // The library registers its two ipcMain handlers per session, but Electron allows one handler per channel and the handlers are
  // identical for one engine. So: replace before enabling, and put them back after a disable while another session still blocks.
  private enable(s: Session): void {
    const e = this.engine!
    if (e.isBlockingEnabled(s)) return
    this.startMatcher(e)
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
