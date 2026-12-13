// Chrome extensions (Manifest V3) through electron-chrome-extensions. Installing is always a user click; no auto update.
import { ElectronChromeExtensions } from 'electron-chrome-extensions'
import { installExtension, loadAllExtensions, uninstallExtension } from 'electron-chrome-web-store'
import { join } from 'node:path'
import { parseExtensionId } from '../core/extid.ts'
import type { BaseWindow, Session, WebContents } from 'electron'

export type ExtInfo = { id: string; name: string; version: string; action: boolean } // action: it has a toolbar button, so it can be pinned

export type ExtHost = {
  window: () => BaseWindow
  createTab: (url: string, active: boolean) => WebContents
  selectTab: (wc: WebContents) => void
  removeTab: (wc: WebContents) => void
}

export class Extensions {
  readonly api: ElectronChromeExtensions
  private dir: string
  private ses: Session

  constructor(ses: Session, profileDir: string, host: ExtHost) {
    this.ses = ses
    this.dir = join(profileDir, 'extensions')
    ElectronChromeExtensions.handleCRXProtocol(ses)
    this.api = new ElectronChromeExtensions({
      session: ses,
      createTab: async (d) => [host.createTab(d.url ?? 'about:blank', d.active !== false), host.window() as never],
      selectTab: host.selectTab,
      removeTab: host.removeTab,
    })
  }

  load(): Promise<unknown> {
    return loadAllExtensions(this.ses, this.dir, { allowUnpacked: false })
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
      await installExtension(id, { session: this.ses, extensionsPath: this.dir })
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message.split('\n')[0] : 'Installation fehlgeschlagen' }
    }
  }

  async remove(id: string): Promise<void> {
    if (!/^[a-p]{32}$/.test(id)) return
    await uninstallExtension(id, { session: this.ses, extensionsPath: this.dir })
  }
}
