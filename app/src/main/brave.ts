// The blocker: Brave's adblock-rust on every session. `npm run brave` builds the module and its engine;
// without it blocker.ts (Ghostery) does the job.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { app, ipcMain, type Session, type WebContents, type WebFrameMain } from 'electron'
import { Blocker } from './blocker.ts'
import { braveType, frameScript, hideCss, preprocess, sheetScript, toBraveResources } from '../core/brave.ts'

type Engine = {
  deserialize(data: ArrayBuffer): void
  useResources(resources: unknown[]): void
  check(url: string, source: string, type: string, method: string, debug: true): { should_block: boolean; redirect?: string | null; rewritten_url?: string | null }
  csp(url: string, source: string, type: string): string // added by scripts/fetch-brave.mjs
  urlCosmeticResources(url: string): { hide_selectors: string[]; exceptions: string[]; injected_script: string; generichide: boolean; procedural_actions: string[] }
  hiddenClassIdSelectors(classes: string[], ids: string[], exceptions: string[]): string[]
}
type Lib = { FilterSet: new (debug: boolean) => { addFilters(text: string): void }; Engine: new (set: unknown) => Engine }
type Page = { script: string; css: string; generic: boolean; exceptions: string[]; procedural: string[] }

const URLS = ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*']
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 5000) : [])

/** The downloaded engine carries the module's version in its name: an older format would load as an empty engine. */
export const braveLiveName = (dir: string): string => {
  try { return `brave-live-${readFileSync(join(dir, 'version'), 'utf8').replace(/[^\w.+-]/g, '')}.bin` } catch { return 'brave-live.bin' }
}

export class BraveBlocker extends Blocker {
  private lib!: Lib
  private resources: unknown[] = []
  private brave: Engine | null = null
  private badware: Engine | null = null // the only rules that stop a whole page: see judge()
  private preloads = new Map<Session, string>()

  /** `dir` holds the native module and the shipped engine, `resources` is the scriptlet file of the lists. */
  loadBrave(dir: string, resources: string, liveFile: string): boolean {
    const shipped = join(dir, 'engine.bin')
    if (!existsSync(shipped)) return false
    this.lib = require(join(dir, 'index.js')) as Lib
    this.resources = toBraveResources(JSON.parse(readFileSync(resources, 'utf8')))
    const fresher = existsSync(liveFile) && statSync(liveFile).mtimeMs > statSync(shipped).mtimeMs
    this.brave = this.open(readFileSync(fresher ? liveFile : shipped))
    const bad = join(dir, 'badware.txt')
    if (existsSync(bad)) {
      const set = new this.lib.FilterSet(false)
      set.addFilters(preprocess(readFileSync(bad, 'utf8')))
      this.badware = new this.lib.Engine(set)
    }
    ipcMain.on('brave:page', (ev, url) => { ev.returnValue = typeof url === 'string' ? this.page(ev.sender, url) : null })
    ipcMain.handle('brave:classes', (ev, classes, ids, exceptions) =>
      this.on && !this.exempt(ev.sender.getURL()) ? hideCss(this.brave!.hiddenClassIdSelectors(strings(classes), strings(ids), strings(exceptions))) : '')
    // The preload runs in the page itself. Frames inside it are reached from here, so no preload of ours runs in them.
    app.on('web-contents-created', (_e, wc) => wc.on('frame-created', (_ev, { frame }) => { frame?.on('dom-ready', () => this.paintFrame(wc, frame)) }))
    if (this.on) for (const s of this.sessions) this.enable(s)
    return true
  }

  private open(data: Buffer): Engine {
    const engine = new this.lib.Engine(new this.lib.FilterSet(false))
    engine.deserialize(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer)
    engine.useResources(this.resources)
    return engine
  }

  protected override get loaded(): boolean { return this.brave !== null }

  /** Takes over the engine built from freshly downloaded lists. */
  override swap(bin: Buffer): void { this.brave = this.open(bin) }

  private page(wc: WebContents, url: string): Page | null {
    if (!this.on || this.exempt(wc.getURL())) return null
    try {
      const r = this.brave!.urlCosmeticResources(url)
      // uBlock's scriptlets read an object of this name.
      const script = r.injected_script ? `(() => { const scriptletGlobals = {};\n${r.injected_script}\n})()` : ''
      return { script, css: hideCss(r.hide_selectors), generic: !r.generichide, exceptions: r.exceptions, procedural: r.procedural_actions }
    } catch (e) {
      console.warn('brave:', e instanceof Error ? e.message : e)
      return null
    }
  }

  private paintFrame(wc: WebContents, frame: WebFrameMain): void {
    if (wc.isDestroyed() || !this.sessions.includes(wc.session) || !frame.parent || !/^https?:/i.test(frame.url)) return
    const p = this.page(wc, frame.url)
    if (!p) return
    void frame.executeJavaScript(frameScript(p.script, p.css)).then(async (found: unknown) => {
      if (!p.generic || !Array.isArray(found)) return
      const css = hideCss(this.brave!.hiddenClassIdSelectors(strings(found[0]), strings(found[1]), p.exceptions))
      if (css) await frame.executeJavaScript(sheetScript(css))
    }).catch(() => {}) // the frame left before we got there
  }

  private judge(d: Electron.OnBeforeRequestListenerDetails): Electron.CallbackResponse {
    const main = d.resourceType === 'mainFrame'
    const top = main ? d.url : d.webContents && !d.webContents.isDestroyed() ? d.webContents.getURL() : d.referrer
    if (this.exempt(top)) return {}
    let r
    // A plain `||host^` matches a page too, so asking the big engine would stop every click on an advertising link.
    if (main) {
      if (!this.badware?.check(d.url, d.url, 'document', d.method, true).should_block) return {}
      this.recordBlocked(d.webContentsId ?? -1, d.url)
      return { cancel: true }
    }
    try { r = this.brave!.check(d.url, top || d.url, braveType(d.resourceType), d.method, true) } catch { return {} } // an address the engine cannot read
    if (!r.should_block) return r.rewritten_url ? { redirectURL: r.rewritten_url } : {}
    this.recordBlocked(d.webContentsId ?? -1, d.url)
    return r.redirect ? { redirectURL: r.redirect } : { cancel: true }
  }

  /** `$csp` rules: one more policy on the document, next to the page's own. */
  private policy(d: Electron.OnHeadersReceivedListenerDetails): Electron.HeadersReceivedResponse {
    const main = d.resourceType === 'mainFrame'
    const top = main ? d.url : d.webContents && !d.webContents.isDestroyed() ? d.webContents.getURL() : d.referrer
    if (this.exempt(top)) return {}
    let csp = ''
    try { csp = this.brave!.csp(d.url, top || d.url, main ? 'document' : 'sub_frame') } catch { return {} }
    if (!csp) return {}
    const headers = { ...d.responseHeaders }
    const name = Object.keys(headers).find((h) => h.toLowerCase() === 'content-security-policy') ?? 'content-security-policy'
    headers[name] = [...(headers[name] ?? []), csp]
    return { responseHeaders: headers }
  }

  protected override enable(s: Session): void {
    s.webRequest.onBeforeRequest({ urls: URLS }, (d, cb) => cb(this.judge(d)))
    s.webRequest.onHeadersReceived({ urls: ['http://*/*', 'https://*/*'], types: ['mainFrame', 'subFrame'] }, (d, cb) => cb(this.policy(d)))
    if (!this.preloads.has(s)) this.preloads.set(s, s.registerPreloadScript({ type: 'frame', filePath: join(__dirname, 'brave.js') }))
  }

  protected override disable(s: Session): void {
    s.webRequest.onBeforeRequest(null)
    s.webRequest.onHeadersReceived(null)
    const id = this.preloads.get(s)
    if (id) { s.unregisterPreloadScript(id); this.preloads.delete(s) }
  }
}
