// uBlock Origin, shipped with the app, filters the normal tabs. Electron lets an app's own webRequest listener override
// extensions, so no blocker.ts or webguard.ts header listener may sit on a session that runs it (see preload/ubo-control.ts).
import { webContents, type Session } from 'electron'

export const UBO_ID = 'ikgdfiamchpcjamacnjnffnfhpbobeop' // from the key in scripts/fetch-ubo.mjs
export type AdblockState = { ads: boolean; trackers: boolean; off: string[]; gpc: boolean; cookies: boolean; ua: string }

let queue: Promise<void> = Promise.resolve()

/** Loads uBlock once and hands it the settings. Calls run one after another. */
export function syncUblock(ses: Session, dir: string, state: AdblockState): Promise<void> {
  queue = queue.then(() => apply(ses, dir, state)).catch((e) => console.warn('ublock:', e instanceof Error ? e.message : e))
  return queue
}

// shortcut: a page that loads in the first second after start gets through unfiltered; hold the first tab if that shows.
async function apply(ses: Session, dir: string, state: AdblockState): Promise<void> {
  if (!ses.extensions.getExtension(UBO_ID)) await ses.extensions.loadExtension(dir)
  for (let i = 0; i < 100; i++) {
    const bg = webContents.getAllWebContents().find((w) => !w.isDestroyed() && w.getURL() === `chrome-extension://${UBO_ID}/background.html`)
    // At start the background page is replaced once while it loads: a call into the first frame fails, so try again.
    try {
      if (bg && await bg.executeJavaScript(`typeof self.gusearch === 'function' && self.gusearch(${JSON.stringify(state)}).then(() => true)`)) return
    } catch { /* frame gone */ }
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('background page did not start')
}
