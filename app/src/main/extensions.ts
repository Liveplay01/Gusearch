// Chrome extensions (Manifest V3) through electron-chrome-extensions. Installing is always a user click; no auto update.
// The libraries start only when there is an extension: they put a preload into every frame and service worker of the
// session, which every page would pay for without ever using it.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { parseExtensionId } from '../core/extid.ts'
import type { ElectronChromeExtensions } from 'electron-chrome-extensions'
import type { BaseWindow, Session, WebContents } from 'electron'

export type ExtInfo = { id: string; name: string; version: string; action: boolean } // action: it has a toolbar button, so it can be pinned

export type ExtHost = {
  window: () => BaseWindow
  createTab: (url: string, active: boolean) => WebContents
  selectTab: (wc: WebContents) => void
  removeTab: (wc: WebContents) => void
}

const store = () => require('electron-chrome-web-store') as typeof import('electron-chrome-web-store')

export class Extensions {
  private api: ElectronChromeExtensions | undefined
  private tabs = new Map<WebContents, BaseWindow>() // remembered so a library started later knows the open tabs
  private selected: WebContents | undefined
  private dir: string
  private ses: Session
  private host: ExtHost

  constructor(ses: Session, profileDir: string, host: ExtHost) {
    this.ses = ses
    this.host = host
    this.dir = join(profileDir, 'extensions')
    if (existsSync(this.dir) && readdirSync(this.dir).length) this.start()
  }

  private start(): void {
    if (this.api) return
    const { ElectronChromeExtensions } = require('electron-chrome-extensions') as typeof import('electron-chrome-extensions')
    const { host } = this
    ElectronChromeExtensions.handleCRXProtocol(this.ses)
    this.api = new ElectronChromeExtensions({
      session: this.ses,
      createTab: async (d) => [host.createTab(d.url ?? 'about:blank', d.active !== false), host.window() as never],
      selectTab: host.selectTab,
      removeTab: host.removeTab,
    })
    for (const [wc, win] of this.tabs) this.api.addTab(wc, win as never)
    if (this.selected && !this.selected.isDestroyed()) this.api.selectTab(this.selected)
  }

  addTab(wc: WebContents, win: BaseWindow): void {
    this.tabs.set(wc, win)
    wc.once('destroyed', () => this.tabs.delete(wc))
    this.api?.addTab(wc, win as never)
  }

  selectTab(wc: WebContents): void {
    this.selected = wc
    this.api?.selectTab(wc)
  }

  load(): Promise<unknown> | undefined {
    if (!this.api) return // nothing installed: nothing to load, nothing to redraw
    return store().loadAllExtensions(this.ses, this.dir, { allowUnpacked: false })
  }

  list(): ExtInfo[] {
    return this.ses.extensions.getAllExtensions().map((e) => {
      const m = e.manifest as { action?: unknown; browser_action?: unknown }
      return { id: e.id, name: e.name, version: e.version, action: !!(m.action ?? m.browser_action) }
    })
  }

  async install(input: string): Promise<{ ok: boolean; error?: string }> {
    const id = parseExtensionId(input)
    if (!id) return { ok: false, error: 'Keine gültige Erweiterungs-ID (32 Buchstaben a–p) oder Store-Adresse' }
    try {
      this.start()
      await store().installExtension(id, { session: this.ses, extensionsPath: this.dir })
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message.split('\n')[0] : 'Installation fehlgeschlagen' }
    }
  }

  async remove(id: string): Promise<void> {
    if (!/^[a-p]{32}$/.test(id)) return
    await store().uninstallExtension(id, { session: this.ses, extensionsPath: this.dir })
  }
}
