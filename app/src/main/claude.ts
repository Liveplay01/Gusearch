// The other half of preload/claude.ts: side panel, debugger, tab groups and claude.ai messages for Claude for Chrome.
// Only that one extension reaches these, and the debugger only the normal tabs of the main session.
import { ipcMain, webContents, WebContentsView, type BaseWindow, type ServiceWorkerMain, type Session, type WebContents } from 'electron'
import { join } from 'node:path'
import { webAuthFlow, type AuthFlow } from './authflow.ts'
import { SCROLLBAR_CSS } from '../core/scrollbar.ts'

export const CLAUDE_ID = 'fcoeoabgfenejglbffodgkkbkcdhcgfn'
const ROOT = `chrome-extension://${CLAUDE_ID}/`

export type Panel = { view: WebContentsView; shows: (wcId: number) => boolean }
export type ClaudeHost = {
  windowOf: (wc: WebContents) => BaseWindow | undefined // undefined: not a tab the extension may touch
  setPanel: (tab: WebContents, panel: Panel | null) => void
  /** True, and says so to the person, when the page in front of them is none the extension knows: it then still takes the tab before. */
  unseen: (tabId: number) => boolean
  /** Sign-in diagnosis (claude.log): message types and outcomes, never their content. */
  log: (line: string) => void
  /** What `mark` says about a tab may have changed. */
  changed: () => void
}

// Once a view's page is gone (window.close() in it, or closed by us), view.webContents is undefined.
const live = (view: WebContentsView): WebContents | undefined => (view.webContents?.isDestroyed() === false ? view.webContents : undefined)

type Group = { id: number; title: string; color: string; collapsed: boolean; windowId: number }
const fromSite = (url: string): boolean => { try { const u = new URL(url); return u.protocol === 'https:' && /(^|\.)claude\.ai$/.test(u.hostname) } catch { return false } }

export type Mark = 'open' | 'working'

export function setupClaude(ses: Session, host: ClaudeHost): { close: () => void; mark: (tabId: number) => Mark | undefined } {
  const paths = new Map<number, string>()
  const groups = new Map<number, Group>()
  const groupOf = new Map<number, number>()
  const watched = new WeakSet<WebContents>()
  const driven = new Set<number>() // tabs Claude has the debugger on
  const pending = new Map<number, (r: unknown) => void>()
  let nextGroup = 1
  let nextRequest = 1
  let panel: { view: WebContentsView; tab: WebContents; id: number } | null = null
  let worker: ServiceWorkerMain | null = null
  const signingIn = new Set<number>() // hidden sign-in pages: no bridge there, so claude.ai answers with a redirect

  const emit = (name: string, args: unknown[]): void => {
    try { worker?.send('claude:event', name, args) } catch { /* the worker stopped */ }
    if (panel) live(panel.view)?.send('claude:event', name, args)
  }

  const tab = (tabId: unknown): WebContents => {
    const wc = typeof tabId === 'number' ? webContents.fromId(tabId) : undefined
    if (!wc || wc.isDestroyed() || !host.windowOf(wc)) throw new Error(`No tab with given id ${String(tabId)}.`)
    if (!/^(https?:|about:blank)/.test(wc.getURL() || 'about:blank')) throw new Error('Cannot access this page.')
    return wc
  }

  const sameGroup = (a: number, b: number): boolean => a === b || (groupOf.has(a) && groupOf.get(a) === groupOf.get(b))

  const closePanel = (): void => {
    const p = panel
    if (!p) return
    panel = null
    if (!p.tab.isDestroyed()) host.setPanel(p.tab, null)
    live(p.view)?.close()
    host.changed()
  }

  const openPanel = (tabId: number): void => {
    const wc = tab(tabId)
    if (host.unseen(tabId)) return
    const url = new URL(paths.get(tabId) ?? 'sidepanel.html', ROOT).href
    if (!url.startsWith(ROOT)) throw new Error('not a page of this extension')
    if (panel?.id === tabId && live(panel.view)) return
    closePanel()
    // claude.ai runs in a frame inside the panel and asks the extension from there: the preloads must reach that frame.
    const view = new WebContentsView({ webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: true } })
    const mine = { view, tab: wc, id: tabId }
    panel = mine
    view.webContents.once('destroyed', () => { if (panel === mine) closePanel() }) // the panel closes itself with window.close()
    wc.once('destroyed', () => { if (panel === mine) closePanel() })
    view.webContents.on('dom-ready', () => { void view.webContents.insertCSS(SCROLLBAR_CSS, { cssOrigin: 'user' }).catch(() => {}) })
    void view.webContents.loadURL(url)
    // The panel stays while the tab it belongs to, or one Claude grouped with it, is in front.
    host.setPanel(wc, { view, shows: (id) => sameGroup(id, tabId) })
    host.changed()
  }

  const attach = (target: { tabId?: number }, version: string): void => {
    const wc = tab(target.tabId)
    wc.debugger.attach(version)
    driven.add(wc.id)
    host.changed()
    if (watched.has(wc)) return
    watched.add(wc)
    wc.debugger.on('message', (_e, method, params, sessionId) => emit('debugger.onEvent', [{ tabId: target.tabId, ...(sessionId ? { sessionId } : {}) }, method, params]))
    wc.debugger.on('detach', (_e, reason) => { driven.delete(target.tabId!); host.changed(); emit('debugger.onDetach', [{ tabId: target.tabId }, reason]) })
  }

  const calls: Record<string, (...a: any[]) => unknown> = {
    noop: () => ({}),
    'tabs.own': () => undefined, // the service worker is no tab; pages are answered in the handler below
    'identity.auth': (o: AuthFlow) => webAuthFlow(ses, `https://${CLAUDE_ID}.chromiumapp.org/`, o ?? {}, (id) => signingIn.add(id)),
    'panel.options': (o: { tabId?: number; path?: string; enabled?: boolean }) => {
      if (o.tabId !== undefined && o.path) paths.set(o.tabId, o.path)
      if (o.enabled === false && panel && (o.tabId === undefined || o.tabId === panel.id)) closePanel()
    },
    'panel.open': (o: { tabId?: number }) => openPanel(o.tabId!),
    'panel.closeIfOpen': (tabId: number) => { if (host.unseen(tabId)) return true; const open = panel?.id === tabId; if (open) closePanel(); return open },
    'panel.contexts': () => {
      const web = panel && live(panel.view)
      return web ? [{ contextType: 'SIDE_PANEL', documentUrl: web.getURL(), tabId: -1, windowId: -1, frameId: 0 }] : []
    },
    'debugger.attach': attach,
    'debugger.detach': (t: { tabId?: number }) => { const wc = tab(t.tabId); if (wc.debugger.isAttached()) wc.debugger.detach(); driven.delete(wc.id); host.changed() },
    'debugger.send': async (t: { tabId?: number; sessionId?: string }, method: string, params?: Record<string, unknown>) => {
      const wc = tab(t.tabId)
      if (method === 'Page.navigate' && !/^(https?:|about:blank)/i.test(String(params?.url ?? ''))) throw new Error('Cannot navigate to this address.')
      // Chrome's words: the extension attaches again when it reads them. Electron says "No target available".
      if (!wc.debugger.isAttached()) throw new Error(`Debugger is not attached to the tab with id: ${wc.id}.`)
      return wc.debugger.sendCommand(method, params ?? {}, t.sessionId)
    },
    'debugger.targets': () => webContents.getAllWebContents().filter((wc) => host.windowOf(wc)).map((wc) => ({ type: 'page', id: String(wc.id), tabId: wc.id, attached: wc.debugger.isAttached(), url: wc.getURL(), title: wc.getTitle() })),
    'groups.group': (o: { tabIds: number | number[]; groupId?: number }) => {
      const ids = [o.tabIds].flat()
      const id = o.groupId ?? nextGroup++
      if (!groups.has(id)) groups.set(id, { id, title: '', color: 'grey', collapsed: false, windowId: -1 })
      for (const t of ids) { tab(t); groupOf.set(t, id) }
      host.changed()
      return id
    },
    'groups.ungroup': (ids: number | number[]) => { for (const t of [ids].flat()) groupOf.delete(t); host.changed() },
    'groups.of': (ids: number[]) => Object.fromEntries(ids.flatMap((id) => (groupOf.has(id) ? [[id, groupOf.get(id)]] : []))),
    'groups.get': (id: number) => { const g = groups.get(id); if (!g) throw new Error(`No group with id: ${id}.`); return g },
    'groups.query': (q: Partial<Group> = {}) => [...groups.values()].filter((g) => [...groupOf.values()].includes(g.id) && (q.title === undefined || g.title === q.title) && (q.color === undefined || g.color === q.color)),
    'groups.update': (id: number, change: Partial<Group>) => { const g = groups.get(id); if (!g) throw new Error(`No group with id: ${id}.`); return Object.assign(g, change, { id }) },
    'external.reply': (id: number, response: unknown) => { pending.get(id)?.(response) },
  }
  const run = (method: unknown, args: unknown): unknown => {
    const f = typeof method === 'string' ? calls[method] : undefined
    if (!f || !Array.isArray(args)) throw new Error('unknown call')
    return f(...args)
  }

  ipcMain.handle('claude:call', (e, method, args) => {
    if (e.sender.session !== ses || !e.senderFrame?.url.startsWith(ROOT)) throw new Error('not allowed')
    if (method === 'tabs.own') return host.windowOf(e.sender) ? e.sender.id : undefined
    return run(method, args)
  })
  ipcMain.on('claude:installed', (e) => {
    const on = e.sender.session === ses && !signingIn.has(e.sender.id) && !!ses.extensions.getExtension(CLAUDE_ID)
    e.returnValue = on // write-only: reading it back gives undefined
    host.log(`claude.ai page loaded, bridge ${on ? 'on' : 'off'}`)
  })
  ipcMain.handle('claude:external', async (e, message) => {
    const url = e.senderFrame?.url ?? ''
    if (e.sender.session !== ses || !fromSite(url) || !ses.extensions.getExtension(CLAUDE_ID)) throw new Error('Could not establish connection. Receiving end does not exist.')
    const kind = String((message as { type?: unknown } | null)?.type ?? '?').slice(0, 40)
    host.log(`page -> extension: ${kind}`)
    worker = await ses.serviceWorkers.startWorkerForScope(ROOT)
    const id = nextRequest++
    // As in Chrome, a message from the side panel names no tab. The extension tells the panel apart by that.
    const tab = panel && live(panel.view) === e.sender ? undefined : { id: e.sender.id, url: e.sender.getURL(), title: e.sender.getTitle(), windowId: -1 }
    const sender = { url, origin: new URL(url).origin, frameId: 0, ...(tab && { tab }) }
    return new Promise((resolve) => {
      const timer = setTimeout(() => { pending.delete(id); host.log(`extension -> page: ${kind} no answer`); resolve(undefined) }, 120_000)
      pending.set(id, (r) => {
        clearTimeout(timer); pending.delete(id)
        const a = r as { success?: unknown; error?: unknown } | undefined
        host.log(`extension -> page: ${kind} ${a?.success === false ? `failed: ${String(a.error).slice(0, 160)}` : 'ok'}`)
        resolve(r)
      })
      emit('external', [id, message, sender])
    })
  })
  ses.serviceWorkers.on('running-status-changed', ({ versionId, runningStatus }) => {
    if (runningStatus !== 'starting') return
    const w = ses.serviceWorkers.getWorkerFromVersionID(versionId)
    if (!w || w.scope !== ROOT) return
    worker = w
    w.ipc.removeHandler('claude:call')
    w.ipc.handle('claude:call', (_e, method, args) => run(method, args))
  })
  return { close: closePanel, mark: (id) => (driven.has(id) ? 'working' : panel && sameGroup(id, panel.id) ? 'open' : undefined) }
}

/** Call before the extension library starts and once more after it (see preload/claude.ts). */
export function claudePreloads(ses: Session): void {
  for (const type of ['frame', 'service-worker'] as const) ses.registerPreloadScript({ type, filePath: join(__dirname, 'claude.js') })
}
