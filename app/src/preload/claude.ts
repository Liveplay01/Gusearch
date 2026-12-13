// Claude for Chrome needs APIs Electron does not have. This preload adds them in its service worker and pages, and lets
// claude.ai send it messages (externally_connectable). main/claude.ts answers. It does nothing anywhere else.
import { contextBridge, ipcRenderer } from 'electron'

const bridge = {
  call: (method: string, args: unknown[]) => ipcRenderer.invoke('claude:call', method, args),
  external: (message: unknown) => ipcRenderer.invoke('claude:external', message),
  listen: (cb: (name: string, args: unknown[]) => void) => { ipcRenderer.on('claude:event', (_e, name: string, args: unknown[]) => cb(name, args)) },
}

// Runs in the page's own world: it must not use anything from outside its body.
function extensionApis(b: typeof bridge, id: string): void {
  const c = (globalThis as any).chrome
  if (c?.runtime?.id !== id) return
  const event = () => {
    const list = new Set<(...a: any[]) => unknown>()
    return { list, addListener: (f: any) => { list.add(f) }, removeListener: (f: any) => { list.delete(f) }, hasListener: (f: any) => list.has(f), emit: (...a: any[]) => { for (const f of [...list]) { try { f(...a) } catch (e) { console.error(e) } } } }
  }
  // Chrome APIs take a callback or return a promise.
  const dual = (run: (...a: any[]) => Promise<any>) => (...a: any[]) => {
    const cb = typeof a[a.length - 1] === 'function' ? a.pop() : null
    const p = run(...a)
    if (!cb) return p
    p.then((r) => cb(r), (e) => { console.error(e); cb() })
  }
  const api = (method: string) => dual((...a) => b.call(method, a))

  // This preload runs twice: before the extension library, which then freezes `chrome` (new APIs must be there first),
  // and after it (what the library defines is changed then).
  if (Object.isExtensible(c)) {
    if (c.sidePanel) return
    const onEvent = event(), onDetach = event()
    const add = (name: string, value: unknown) => Object.defineProperty(c, name, { value, enumerable: true, configurable: true })
    add('sidePanel', { setOptions: api('panel.options'), open: api('panel.open'), setPanelBehavior: api('noop'), getPanelBehavior: api('noop'), getOptions: api('noop') })
    add('debugger', { attach: api('debugger.attach'), detach: api('debugger.detach'), sendCommand: api('debugger.send'), getTargets: api('debugger.targets'), onEvent, onDetach })
    add('tabGroups', {
      TAB_GROUP_ID_NONE: -1,
      Color: Object.fromEntries(['grey', 'blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange'].map((x) => [x.toUpperCase(), x])),
      get: api('groups.get'), query: api('groups.query'), update: api('groups.update'), move: api('noop'),
      onCreated: event(), onUpdated: event(), onRemoved: event(), onMoved: event(),
    })
    add('identity', { getRedirectURL: (path = '') => `https://${id}.chromiumapp.org/${path}`, launchWebAuthFlow: () => Promise.reject(new Error('launchWebAuthFlow is not available in Gusearch')) })
    return
  }
  const onEvent = c.debugger.onEvent, onDetach = c.debugger.onDetach

  // The groups live in main: every tab handed to the extension says which one it is in.
  const tabs = c.tabs
  const grouped = async (list: any[]) => { const of = await b.call('groups.of', [list.map((t) => t.id)]); return list.map((t) => ({ ...t, groupId: of[t.id] ?? -1 })) }
  const get = tabs.get.bind(tabs), query = tabs.query.bind(tabs), create = tabs.create.bind(tabs), update = tabs.update.bind(tabs)
  const one = async (t: any) => (t ? (await grouped([t]))[0] : t)
  tabs.get = dual(async (n: number) => one(await get(n)))
  tabs.create = dual(async (p: any) => one(await create(p)))
  tabs.update = dual(async (...a: any[]) => one(await update(...a)))
  tabs.query = dual(async ({ groupId, ...q }: any = {}) => { const r = await grouped(await query(q)); return groupId === undefined ? r : r.filter((t) => t.groupId === groupId) })
  tabs.group = api('groups.group')
  tabs.ungroup = api('groups.ungroup')

  const contexts = c.runtime.getContexts?.bind(c.runtime)
  if (contexts) c.runtime.getContexts = dual(async (filter: any) => {
    const types: string[] = filter?.contextTypes ?? []
    if (types.length && !types.includes('SIDE_PANEL')) return contexts(filter)
    const rest = types.length === 1 ? [] : await contexts(filter)
    return [...rest, ...await b.call('panel.contexts', [])]
  })

  // A click on the toolbar button closes an open panel, as in Chrome.
  const clicked = c.action?.onClicked
  if (clicked) {
    const real = clicked.addListener.bind(clicked)
    clicked.addListener = (f: (tab: any) => void) => real(async (tab: any) => { if (!await b.call('panel.closeIfOpen', [tab?.id])) f(tab) })
  }

  // Messages from claude.ai arrive here: Electron never fires the real event.
  const external = event()
  const waiting: unknown[][] = []
  const deliver = (req: number, message: unknown, sender: unknown) => {
    if (!external.list.size) { waiting.push([req, message, sender]); return }
    let done = false
    const reply = (r: unknown) => { if (!done) { done = true; void b.call('external.reply', [req, r]) } }
    let later = false
    for (const f of [...external.list]) if (f(message, sender, reply) === true) later = true
    if (!later) reply(undefined)
  }
  const outside = c.runtime.onMessageExternal
  if (outside) {
    outside.addListener = (f: any) => { external.addListener(f); for (const [r, m, s] of waiting.splice(0)) deliver(r as number, m, s) }
    outside.removeListener = external.removeListener
    outside.hasListener = external.hasListener
  }
  b.listen((name, args) => {
    if (name === 'external') deliver(args[0] as number, args[1], args[2])
    else if (name === 'debugger.onEvent') onEvent.emit(...args)
    else if (name === 'debugger.onDetach') onDetach.emit(...args)
  })
}

// claude.ai talks to the extension with chrome.runtime.sendMessage(id, message), as it does in Chrome.
function siteApi(b: typeof bridge, id: string): void {
  const w = window as any
  w.chrome ??= {}
  w.chrome.runtime ??= {}
  w.chrome.runtime.sendMessage = (to: string, message: unknown, ...rest: unknown[]) => {
    const cb = rest.find((x) => typeof x === 'function') as ((r?: unknown) => void) | undefined
    const p = to === id ? b.external(message) : Promise.reject(new Error('Could not establish connection. Receiving end does not exist.'))
    if (!cb) return p
    p.then((r) => cb(r), () => cb())
  }
}

const ID = 'fcoeoabgfenejglbffodgkkbkcdhcgfn' // same as CLAUDE_ID in main/claude.ts
const worker = process.type === 'service-worker'
if (worker || location.protocol === 'chrome-extension:') contextBridge.executeInMainWorld({ func: extensionApis as never, args: [bridge, ID] })
else if (/(^|\.)claude\.ai$/.test(location.hostname) && location.protocol === 'https:' && ipcRenderer.sendSync('claude:installed')) contextBridge.executeInMainWorld({ func: siteApi as never, args: [bridge, ID] })
