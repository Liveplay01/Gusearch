// The other half of preload/claude.ts: side panel, debugger, tab groups and claude.ai messages for Claude for Chrome.
// Only that one extension reaches these, and the debugger only the normal tabs of the main session.
import { ipcMain, webContents, WebContentsView, type BaseWindow, type ServiceWorkerMain, type Session, type WebContents } from 'electron'
import { join } from 'node:path'
import { SCROLLBAR_CSS } from '../core/scrollbar.ts'

export const CLAUDE_ID = 'fcoeoabgfenejglbffodgkkbkcdhcgfn'
const ROOT = `chrome-extension://${CLAUDE_ID}/`

export type Panel = { view: WebContentsView; shows: (wcId: number) => boolean }
export type ClaudeHost = {
  windowOf: (wc: WebContents) => BaseWindow | undefined // undefined: not a tab the extension may touch
  setPanel: (tab: WebContents, panel: Panel | null) => void
  /** Sign-in diagnosis (claude.log): message types and outcomes, never their content. */
  log: (line: string) => void
}

type Group = { id: number; title: string; color: string; collapsed: boolean; windowId: number }
const fromSite = (url: string): boolean => { try { const u = new URL(url); return u.protocol === 'https:' && /(^|\.)claude\.ai$/.test(u.hostname) } catch { return false } }

export function setupClaude(ses: Session, host: ClaudeHost): { close: () => void } {
  const paths = new Map<number, string>()
  const groups = new Map<number, Group>()
  const groupOf = new Map<number, number>()
  const watched = new WeakSet<WebContents>()
  const pending = new Map<number, (r: unknown) => void>()
  let nextGroup = 1
  let nextRequest = 1
  let panel: { view: WebContentsView; tab: WebContents; id: number } | null = null
  let worker: ServiceWorkerMain | null = null

  const emit = (name: string, args: unknown[]): void => {
    try { worker?.send('claude:event', name, args) } catch { /* the worker stopped */ }
    if (panel && !panel.view.webContents.isDestroyed()) panel.view.webContents.send('claude:event', name, args)
  }

  const tab = (tabId: unknown): WebContents => {
    const wc = typeof tabId === 'number' ? webContents.fromId(tabId) : undefined
    if (!wc || wc.isDestroyed() || !host.windowOf(wc)) throw new Error(`No tab with given id ${String(tabId)}.`)
    if (!/^(https?:|about:blank)/.test(wc.getURL() || 'about:blank')) throw new Error('Cannot access this page.')
    return wc
  }

  const closePanel = (): void => {
    const p = panel
    if (!p) return
    panel = null
    if (!p.tab.isDestroyed()) host.setPanel(p.tab, null)
    if (!p.view.webContents.isDestroyed()) p.view.webContents.close()
  }

  const openPanel = (tabId: number): void => {
    const wc = tab(tabId)
    const url = new URL(paths.get(tabId) ?? 'sidepanel.html', ROOT).href
    if (!url.startsWith(ROOT)) throw new Error('not a page of this extension')
    if (panel?.id === tabId && !panel.view.webContents.isDestroyed()) return
    closePanel()
    const view = new WebContentsView({ webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false } })
    const mine = { view, tab: wc, id: tabId }
    panel = mine
    view.webContents.once('destroyed', () => { if (panel === mine) closePanel() }) // the panel closes itself with window.close()
    wc.once('destroyed', () => { if (panel === mine) closePanel() })
    view.webContents.on('dom-ready', () => { void view.webContents.insertCSS(SCROLLBAR_CSS, { cssOrigin: 'user' }).catch(() => {}) })
    void view.webContents.loadURL(url)
    // The panel stays while the tab it belongs to, or one Claude grouped with it, is in front.
    host.setPanel(wc, { view, shows: (id) => id === tabId || (groupOf.has(id) && groupOf.get(id) === groupOf.get(tabId)) })
  }

  const attach = (target: { tabId?: number }, version: string): void => {
    const wc = tab(target.tabId)
    wc.debugger.attach(version)
    if (watched.has(wc)) return
    watched.add(wc)
    wc.debugger.on('message', (_e, method, params, sessionId) => emit('debugger.onEvent', [{ tabId: target.tabId, ...(sessionId ? { sessionId } : {}) }, method, params]))
    wc.debugger.on('detach', (_e, reason) => emit('debugger.onDetach', [{ tabId: target.tabId }, reason]))
  }

  const calls: Record<string, (...a: any[]) => unknown> = {
    noop: () => ({}),
    'panel.options': (o: { tabId?: number; path?: string; enabled?: boolean }) => {
      if (o.tabId !== undefined && o.path) paths.set(o.tabId, o.path)
      if (o.enabled === false && panel && (o.tabId === undefined || o.tabId === panel.id)) closePanel()
    },
    'panel.open': (o: { tabId?: number }) => openPanel(o.tabId!),
    'panel.closeIfOpen': (tabId: number) => { const open = panel?.id === tabId; if (open) closePanel(); return open },
    'panel.contexts': () => (panel && !panel.view.webContents.isDestroyed() ? [{ contextType: 'SIDE_PANEL', documentUrl: panel.view.webContents.getURL(), tabId: -1, windowId: -1, frameId: 0 }] : []),
    'debugger.attach': attach,
    'debugger.detach': (t: { tabId?: number }) => { const wc = tab(t.tabId); if (wc.debugger.isAttached()) wc.debugger.detach() },
    'debugger.send': async (t: { tabId?: number; sessionId?: string }, method: string, params?: Record<string, unknown>) => {
      const wc = tab(t.tabId)
      if (method === 'Page.navigate' && !/^(https?:|about:blank)/i.test(String(params?.url ?? ''))) throw new Error('Cannot navigate to this address.')
      return wc.debugger.sendCommand(method, params ?? {}, t.sessionId)
    },
    'debugger.targets': () => webContents.getAllWebContents().filter((wc) => host.windowOf(wc)).map((wc) => ({ type: 'page', id: String(wc.id), tabId: wc.id, attached: wc.debugger.isAttached(), url: wc.getURL(), title: wc.getTitle() })),
    'groups.group': (o: { tabIds: number | number[]; groupId?: number }) => {
      const ids = [o.tabIds].flat()
      const id = o.groupId ?? nextGroup++
      if (!groups.has(id)) groups.set(id, { id, title: '', color: 'grey', collapsed: false, windowId: -1 })
      for (const t of ids) { tab(t); groupOf.set(t, id) }
      return id
    },
    'groups.ungroup': (ids: number | number[]) => { for (const t of [ids].flat()) groupOf.delete(t) },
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
    return run(method, args)
  })
  ipcMain.on('claude:installed', (e) => {
    e.returnValue = e.sender.session === ses && !!ses.extensions.getExtension(CLAUDE_ID)
    host.log(`claude.ai page loaded, bridge ${e.returnValue ? 'on' : 'off'}`)
  })
  ipcMain.handle('claude:external', async (e, message) => {
    const url = e.senderFrame?.url ?? ''
    if (e.sender.session !== ses || !fromSite(url) || !ses.extensions.getExtension(CLAUDE_ID)) throw new Error('Could not establish connection. Receiving end does not exist.')
    const kind = String((message as { type?: unknown } | null)?.type ?? '?').slice(0, 40)
    host.log(`page -> extension: ${kind}`)
    worker = await ses.serviceWorkers.startWorkerForScope(ROOT)
    const id = nextRequest++
    const sender = { url, origin: new URL(url).origin, frameId: 0, tab: { id: e.sender.id, url: e.sender.getURL(), title: e.sender.getTitle(), windowId: -1 } }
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
  return { close: closePanel }
}

/** Call before the extension library starts and once more after it (see preload/claude.ts). */
export function claudePreloads(ses: Session): void {
  for (const type of ['frame', 'service-worker'] as const) ses.registerPreloadScript({ type, filePath: join(__dirname, 'claude.js') })
}
