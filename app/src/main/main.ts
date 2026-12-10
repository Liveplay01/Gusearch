// Gusearch main process: window, UI view, config, shortcuts, IPC. Phase 1.
import { app, clipboard, BaseWindow, Menu, dialog, WebContentsView, ipcMain, nativeTheme, session, shell } from 'electron'
import { watch, readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { hasKey, loadConfig, patchToml, type Config, type Issue } from '../core/config.ts'
import { ACTIONS, type ActionName } from '../core/actions.ts'
import { matches, parseAccel, type Accel } from '../core/keys.ts'
import { suggest } from '../core/suggest.ts'
import { Data } from './data.ts'
import { TabManager } from './tabs.ts'
import { setupDownloads } from './downloads.ts'
import { Extensions } from './extensions.ts'
import { Blocker } from './blocker.ts'
import { SyncService } from './sync.ts'
import { Favicons } from './favicons.ts'
import { PICKER, READER, PIP } from './pagescripts.ts'
import { findCommands } from '../core/commands.ts'
import { parseBlock, parsePlacement, placeBlock, TEMPLATE, validId, type Block, type Placement } from '../core/blocks.ts'
import { addHidden, cssFor, resetHidden, validSelector, type HiddenRules } from '../core/hide.ts'
import { ASKABLE, decide, forget, originOf, remember, type Remembered } from '../core/permissions.ts'
import { parseBookmarks, mergeBookmarks } from '../core/importer.ts'
import { rulesFor } from '../core/sites.ts'
import { addPin, addSpace, emptyWorkspace, neighbourSpace, parseWorkspace, removePin, removeSpace, renameSpace, type Workspace } from '../core/spaces.ts'
import type { BlockInfo, ConfigState, FindState, InvokeChannel, PermissionPrompt, Screen, Toast } from '../shared/types.ts'

// Only what the shell itself needs; the tokens live in ui/tokens.css. Duplicated here for the native caption buttons.
const CHROME = { light: { bg: '#F6F6F7', fg: '#1D1D1F' }, dark: { bg: '#0F0D0B', fg: '#EDE8E0' } }
const MIN_SIDE = 56

app.commandLine.appendSwitch('lang', 'de') // error pages, spell check and form controls in German
if (process.env.GUS_USER_DATA) app.setPath('userData', process.env.GUS_USER_DATA)
else app.setPath('userData', join(app.getPath('appData'), 'Gusearch'))
if (process.env.GUS_TEST_PORT) app.commandLine.appendSwitch('remote-debugging-port', process.env.GUS_TEST_PORT) // test hook, off by default

if (!process.env.GUS_TEST_PORT && !app.requestSingleInstanceLock()) app.quit()

let win: BaseWindow
let ui: WebContentsView
let tabs: TabManager
let ext: Extensions
let blocker: Blocker
let sync: SyncService
let favicons: Favicons
let hidden: HiddenRules = {}
let perms: Remembered = {}
const pendingPerms = new Map<number, { cb: (ok: boolean) => void; wcId: number; origin: string; perm: string; priv: boolean }>()
let permSeq = 0
let ws: Workspace = emptyWorkspace()
let privSes: Electron.Session
let data: Data
let screen: Screen = 'browse'
let capturing = false
let find: FindState = { open: false, active: 0, total: 0 }

// ───── config ─────
let configText = ''
let config: Config
let issues: Issue[] = []
let accels: [ActionName, Accel][] = []
const configPath = () => data.path('config.toml')

function applyConfigText(text: string): void {
  const r = loadConfig(text)
  configText = text
  issues = r.issues
  if (!r.syntaxError) {
    config = r.config
    accels = (Object.keys(ACTIONS) as ActionName[]).flatMap((a) => { const p = parseAccel(config.keys[a]); return p ? [[a, p] as [ActionName, Accel]] : [] })
    nativeTheme.themeSource = config.appearance.theme
    blocker?.setEnabled(config.privacy.blocker)
  }
  paintCaption()
  sendConfig()
  applyShellCss()
  sync?.schedule()
}

// ───── blocks: built-ins ship in defaults/blocks, the user's own live in <profile>/blocks ─────
let blockList: (BlockInfo & { css: string })[] = []
let placement: Placement = {}
function loadBlocks(): void {
  let enabled: string[] = []
  try { const j = JSON.parse(data.read('blocks.json') ?? '{}') as { enabled?: unknown }; if (Array.isArray(j.enabled)) enabled = j.enabled.filter((x): x is string => typeof x === 'string') } catch { /* corrupt file: nothing enabled */ }
  let place: Placement = {}
  try { place = parsePlacement((JSON.parse(data.read('blocks.json') ?? '{}') as { placement?: unknown }).placement) } catch { /* ignore */ }
  placement = place
  const out: typeof blockList = []
  for (const [dir, builtin] of [[join(__dirname, 'defaults', 'blocks'), true], [data.path('blocks'), false]] as const) {
    let files: string[] = []
    try { files = readdirSync(dir).filter((f) => f.endsWith('.toml')).sort() } catch { /* no folder yet */ }
    for (const f of files) {
      const id = f.slice(0, -5)
      let text = ''
      try { text = readFileSync(join(dir, f), 'utf8') } catch { continue }
      if (text.length > 20_000) continue
      const r = parseBlock(id, text)
      if (out.some((o) => o.id === id)) continue // a built-in id cannot be shadowed
      const b: Partial<Block> = r.block ?? {}
      const p = place[id]
      out.push({ id, name: b.name ?? id, description: b.description ?? '', slot: p?.slot ?? b.slot ?? '', order: p?.order ?? 1000 + out.length, type: b.type ?? '', label: b.label ?? '', category: b.category ?? '', icon: b.icon ?? '', url: b.url ?? '', command: b.command ?? '', css: b.css ?? '', builtin, enabled: !!r.block && enabled.includes(id), error: r.error })
    }
  }
  blockList = out
}
const visibleBlocks = () => blockList.filter((b) => b.enabled && !b.error && b.type !== 'style').sort((a, b) => a.order - b.order) as (typeof blockList[number] & { slot: Block['slot'] })[]
const saveBlocks = (enabled: string[], place: Placement = placement) => data.write('blocks.json', JSON.stringify({ enabled, placement: place }))
const saveEnabled = (ids: string[]) => saveBlocks(ids)

const configState = (): ConfigState => ({ config, issues, text: configText, path: configPath(), dark: nativeTheme.shouldUseDarkColors, platform: process.platform, blocks: blockList.map(({ css: _css, ...b }) => b) })
function sendConfig(): void {
  const state = configState()
  send('config', state)
}

function paintCaption(): void {
  const c = nativeTheme.shouldUseDarkColors ? CHROME.dark : CHROME.light
  win?.setBackgroundColor(c.bg)
  if (process.platform !== 'darwin') win?.setTitleBarOverlay({ color: c.bg, symbolColor: c.fg, height: 48 }) // macOS keeps its own traffic lights
}

function setConfigValue(section: string, key: string, value: unknown): { ok: boolean; error?: string } {
  if (!hasKey(section, key) || !/^[a-z_]+$/.test(section + key.replace(/_/g, '')) || !['string', 'number', 'boolean'].includes(typeof value)) return { ok: false, error: 'unbekannter Schlüssel' }
  const next = patchToml(configText, section, key, value as string | number | boolean)
  const r = loadConfig(next)
  const bad = r.issues.find((i) => i.level === 'error' && i.message.startsWith(`${section}.${key}`))
  if (r.syntaxError || bad) return { ok: false, error: bad?.message ?? 'ungültig' }
  data.write('config.toml', next)
  applyConfigText(next)
  return { ok: true }
}

// ───── user CSS for the shell: themes/<theme_css>.css, then custom.css ─────
let shellCssKey: string | undefined
function applyShellCss(): void {
  if (!ui || ui.webContents.isDestroyed()) return
  const read = (name: string) => { const t = data.read(name); return t && t.length < 200_000 ? t : '' }
  const theme = config.appearance.theme_css
  const blocksCss = blockList.filter((b) => b.enabled && b.css).map((b) => b.css.replaceAll('[data-block=""]', '')).join('\n')
  const css = [theme ? read(`themes/${theme}.css`) : '', blocksCss, read('custom.css')].filter(Boolean).join('\n')
  const old = shellCssKey
  shellCssKey = undefined
  if (old) void ui.webContents.removeInsertedCSS(old).catch(() => {})
  if (css) void ui.webContents.insertCSS(css, { cssOrigin: 'author' }).then((k) => { shellCssKey = k }).catch(() => {}) // insertCSS is not subject to the page CSP
}

function applySiteRules(wc: Electron.WebContents): void {
  const r = rulesFor(wc.getURL(), config.sites)
  if (r.zoom !== undefined) wc.setZoomFactor(r.zoom / 100)
  if (r.css) void wc.insertCSS(r.css).catch(() => {})
  const host = hostOf(wc.getURL())
  const hide = host ? cssFor(hidden[host] ?? []) : ''
  if (hide) void wc.insertCSS(hide).catch(() => {})
}

function hostOf(url: string): string {
  try { return new URL(url).hostname } catch { return '' }
}

// ───── messaging ─────
function send(channel: string, payload?: unknown): void {
  if (ui && !ui.webContents.isDestroyed()) ui.webContents.send(channel, payload)
}
const pushTabs = () => {
  send('tabs', { ...tabs.state(), spaces: ws.spaces, pins: ws.pins, space: tabs.current()?.spaceId ?? ws.spaces[0]!.id })
  saveSessionSoon()
}
const saveWorkspace = () => { data.write('workspace.json', JSON.stringify(ws, null, 1)); pushTabs(); sync?.kick() }
let blockedTimer: NodeJS.Timeout | undefined
// Blocked requests arrive in bursts; one UI update per half second is enough.
const pushBlockedSoon = () => { blockedTimer ??= setTimeout(() => { blockedTimer = undefined; pushTabs() }, 500) }

const revealable = new Map<string, string>()
const toast = (t: Toast) => send('toast', t)

// ───── screens ─────
function setScreen(s: Screen, prefill?: string): void {
  screen = s
  if (s === 'command') {
    win.contentView.addChildView(ui) // moving a view to the end puts it on top
    ui.webContents.focus()
  } else {
    tabs.syncVisibility()
    if (s === 'browse' && tabs.currentWc()) tabs.focusPage()
    else ui.webContents.focus()
  }
  send('screen', { screen: s, prefill })
  pushTabs()
}

// ───── actions & shortcuts ─────
function toggleBookmark(): void {
  const t = tabs.current()
  if (!t || t.url === 'about:blank') return
  data.bookmarks.toggle(t.url, t.title, Date.now())
  data.saveBookmarks()
  pushTabs()
  sync?.kick()
}

function run(a: ActionName): void {
  const cur = tabs.current()
  switch (a) {
    case 'new_tab': tabs.create('about:blank', true); setScreen('command', ''); break
    case 'close_tab': if (tabs.active !== null) tabs.close(tabs.active); break
    case 'focus_bar': setScreen('command', cur && cur.url !== 'about:blank' ? cur.url : ''); break
    case 'next_tab': tabs.cycle(1); break
    case 'prev_tab': tabs.cycle(-1); break
    case 'reload': tabs.reload(); break
    case 'back': tabs.back(); break
    case 'forward': tabs.forward(); break
    case 'find': if (tabs.currentWc()) { find = { open: true, active: 0, total: 0 }; send('find', find); ui.webContents.focus() } break
    case 'zoom_in': tabs.zoom(1); break
    case 'zoom_out': tabs.zoom(-1); break
    case 'zoom_reset': tabs.zoom(0); break
    case 'bookmark': toggleBookmark(); break
    case 'settings': setScreen(screen === 'settings' ? 'browse' : 'settings'); break
    case 'toggle_sidebar': send('sidebar'); break
    case 'reopen_tab': tabs.reopen(); break
    case 'private_tab': tabs.create('about:blank', true, '', { priv: true }); setScreen('command', ''); break
    case 'print': tabs.currentWc()?.print(); break
    case 'pin_tab': if (cur) togglePin(cur.id); break
    case 'next_space': tabs.setSpace(neighbourSpace(ws, cur?.spaceId ?? ws.spaces[0]!.id, 1)); break
    case 'prev_space': tabs.setSpace(neighbourSpace(ws, cur?.spaceId ?? ws.spaces[0]!.id, -1)); break
  }
}

function togglePin(tabId: number): void {
  const t = tabs.list().find((x) => x.id === tabId)
  if (!t || t.priv) return
  if (t.pinId) { ws = removePin(ws, t.pinId); tabs.setPin(tabId, undefined) }
  else {
    const r = addPin(ws, t.spaceId, t.url, t.title)
    if (!r) return
    ws = r.w
    tabs.setPin(tabId, r.pin.id)
  }
  saveWorkspace()
}

// Returns true when the key was a shortcut (the page must not see it).
function onKey(input: Electron.Input): boolean {
  if (capturing) return false // the shortcut editor is listening: let the key through untouched
  if ((input.control || (process.platform === 'darwin' && input.meta)) && !input.shift && !input.alt && /^[1-9]$/.test(input.key)) { tabs.selectNth(Number(input.key)); return true }
  let key = input.key
  let shift = input.shift
  if (key === '+' && input.control) { key = '='; shift = false } // Ctrl and plus on layouts where plus needs shift
  const mac = process.platform === 'darwin' // Cmd takes the place of Ctrl, so the same [keys] file works on every system
  const e = { key, ctrl: input.control || (mac && input.meta), shift, alt: input.alt, meta: mac ? false : input.meta }
  for (const [a, accel] of accels) {
    if (matches(accel, e)) { run(a); return true }
  }
  return false
}

// ───── commands from the palette ─────
async function runCommand(id: string): Promise<void> {
  const wc = tabs.currentWc()
  const host = hostOf(wc?.getURL() ?? '')
  if (findCommands('').some((c) => c.id === id && c.action)) { setScreen('browse'); run(id as ActionName); return }
  setScreen('browse')
  switch (id) {
    case 'import_bookmarks': {
      const r = await dialog.showOpenDialog(win as never, { title: 'Lesezeichen importieren', properties: ['openFile'], filters: [{ name: 'Lesezeichen (Chrome, Edge, Brave: Bookmarks; Firefox, Zen: HTML)', extensions: ['json', 'html', 'htm', '*'] }] })
      if (r.canceled || !r.filePaths[0]) return
      try {
        const text = readFileSync(r.filePaths[0], 'utf8')
        if (text.length > 20_000_000) throw new Error('Datei zu groß')
        const m = mergeBookmarks(data.bookmarks.all(), parseBookmarks(text, Date.now()))
        data.bookmarks.load(m.list)
        data.saveBookmarks()
        sync?.kick()
        pushTabs()
        send('toast', { id: 'imp' + Date.now(), text: `${m.added} Lesezeichen importiert`, done: true, ok: false })
      } catch (e) {
        send('toast', { id: 'imp' + Date.now(), text: `Import fehlgeschlagen: ${e instanceof Error ? e.message : 'Datei nicht lesbar'}`, done: true, ok: false })
      }
      return
    }
    case 'copy_url': {
      const u = tabs.current()?.url // the tab's own address also works while the page is still loading
      if (u && /^https?:/i.test(u)) { clipboard.writeText(u); send('toast', { id: 'copy' + Date.now(), text: 'Adresse kopiert', done: true, ok: false }) }
      return
    }
    case 'edit_layout': setScreen('layout'); return
    case 'open_config': void shell.openPath(configPath()); return
    case 'open_profile': void shell.openPath(data.dir); return
    case 'clear_history': data.history.clear(); data.saveHistory(); return
    case 'reader': void wc?.executeJavaScript(READER, true).catch(() => {}); return
    case 'split': if (!tabs.toggleSplit()) send('toast', { id: 'spl' + Date.now(), text: 'Für die geteilte Ansicht braucht es einen zweiten Tab im selben Space', done: true, ok: false }); return
    case 'pip': void wc?.executeJavaScript(PIP, true).catch(() => {}); return
    case 'hide_element': {
      if (!wc || !host) return
      wc.focus()
      const sel = (await wc.executeJavaScript(PICKER, true).catch(() => null)) as unknown
      if (!validSelector(sel)) return
      hidden = addHidden(hidden, host, sel)
      data.write('hidden.json', JSON.stringify(hidden))
      void wc.insertCSS(cssFor([sel])).catch(() => {})
      return
    }
    case 'reset_hidden': if (host) { hidden = resetHidden(hidden, host); data.write('hidden.json', JSON.stringify(hidden)); wc?.reload() } return
  }
}

// ───── site permissions ─────
function askPermission(wc: Electron.WebContents, perm: string, requestingUrl: string, priv: boolean, cb: (ok: boolean) => void): void {
  const origin = originOf(requestingUrl || wc.getURL())
  const d = decide(perm, origin, perms)
  if (d !== 'ask') return cb(d === 'allow')
  if (!origin || wc !== tabs.currentWc()) return cb(false) // only the tab in front may ask
  const id = ++permSeq
  pendingPerms.set(id, { cb, wcId: wc.id, origin, perm, priv })
  send('permission', { id, origin, text: ASKABLE[perm] ?? perm } satisfies PermissionPrompt)
}
function answerPermission(id: number, allow: boolean): void {
  const p = pendingPerms.get(id)
  if (!p) return
  pendingPerms.delete(id)
  p.cb(allow)
  if (!p.priv) { perms = remember(perms, p.origin, p.perm, allow ? 'allow' : 'deny'); data.write('permissions.json', JSON.stringify(perms)) }
}
function denyPendingExcept(wcId: number | undefined): void {
  for (const [id, p] of pendingPerms) if (p.wcId !== wcId) { pendingPerms.delete(id); p.cb(false); send('permission', { id, origin: '', text: '' }) }
}

// ───── session ─────
function saveSession(): string {
  const s = tabs.snapshot()
  const b = win.getNormalBounds()
  return JSON.stringify({ ...s, bounds: b, maximized: win.isMaximized() })
}
function saveSessionSoon(): void {
  if (data && tabs) data.debounced('session.json', saveSession)
}

// ───── IPC ─────
const str = (v: unknown, max = 4096): string => { if (typeof v !== 'string' || v.length > max) throw new Error('bad argument'); return v }
const num = (v: unknown): number => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('bad argument'); return v }

function registerIpc(): void {
  const on = (ch: InvokeChannel, fn: (...a: unknown[]) => unknown) =>
    ipcMain.handle(ch, (e, ...a) => {
      if (e.sender !== ui.webContents) throw new Error('forbidden') // only our own UI view may call in
      return fn(...a)
    })
  on('tab:new', () => { tabs.create('about:blank', true); setScreen('command', '') })
  on('tab:new-private', () => { tabs.create('about:blank', true, '', { priv: true }); setScreen('command', '') })
  on('space:set', (id) => { if (ws.spaces.some((s) => s.id === id)) { tabs.setSpace(id as string); if (screen !== 'browse') setScreen('browse') } })
  on('space:add', (name) => { const r = addSpace(ws, str(name, 100)); if (r) { ws = r.w; saveWorkspace(); tabs.setSpace(r.id) } })
  on('space:rename', (id, name) => { ws = renameSpace(ws, str(id, 20), str(name, 100)); saveWorkspace() })
  on('space:remove', (id) => { const r = removeSpace(ws, str(id, 20)); if (r) { ws = r.w; tabs.moveSpace(id as string, r.moveTo); saveWorkspace() } })
  on('pin:toggle', (id) => togglePin(num(id)))
  on('pin:open', (id) => {
    const pin = ws.pins.find((p) => p.id === id)
    if (!pin) return
    const existing = tabs.tabForPin(pin.id)
    if (existing !== undefined) tabs.activate(existing)
    else tabs.create(pin.url, true, pin.title, { spaceId: pin.spaceId, pinId: pin.id })
    if (screen !== 'browse') setScreen('browse')
  })
  on('pin:remove', (id) => { const pid = str(id, 20); const t = tabs.tabForPin(pid); if (t !== undefined) tabs.setPin(t, undefined); ws = removePin(ws, pid); saveWorkspace() })
  on('tab:activate', (id) => { tabs.activate(num(id)); if (screen !== 'browse') setScreen('browse') })
  on('tab:close', (id) => tabs.close(num(id)))
  on('tab:reopen', () => tabs.reopen())
  on('nav:go', (input, newTab) => {
    const text = str(input)
    if (newTab === true) tabs.create(text, true)
    else tabs.navigate(text)
    setScreen('browse')
  })
  on('nav:back', () => tabs.back())
  on('nav:forward', () => tabs.forward())
  on('nav:reload', () => tabs.reload())
  on('nav:stop', () => tabs.stop())
  on('screen:set', (s, prefill) => { if (s === 'browse' || s === 'command' || s === 'settings' || s === 'layout') setScreen(s, typeof prefill === 'string' ? str(prefill) : undefined) })
  on('page:rect', (r) => {
    const o = r as Record<string, unknown>
    tabs.setRect({ x: Math.round(num(o.x)), y: Math.round(num(o.y)), width: Math.max(0, Math.round(num(o.width))), height: Math.max(0, Math.round(num(o.height))) })
  })
  on('suggest', (q) => suggest(str(q, 512), { tabs: tabs.list(), history: data.history, bookmarks: data.bookmarks, engine: config.search.engine, httpsUpgrade: config.privacy.https_upgrade, now: Date.now() }))
  on('find:start', (text) => { find = { open: true, active: 0, total: 0 }; tabs.find(str(text, 512)) })
  on('find:next', (fwd) => { const t = tabs.currentWc(); if (t && find.total) t.findInPage('', { forward: fwd !== false, findNext: true }) })
  on('find:stop', () => { find = { open: false, active: 0, total: 0 }; tabs.stopFind(); tabs.focusPage(); send('find', find) })
  on('config:set', (s, k, v) => setConfigValue(str(s, 40), str(k, 40), v))
  on('config:open', () => shell.openPath(configPath()))
  on('config:state', () => configState())
  on('bookmark:toggle', () => toggleBookmark())
  on('toast:reveal', (id) => { const p = revealable.get(str(id, 20)); if (p) shell.showItemInFolder(p) })
  on('toast:dismiss', (id) => revealable.delete(str(id, 20)))
  if (process.env.GUS_TEST_PORT) {
    // CDP key events skip before-input-event; sendInputEvent goes through the same path as a real key press.
    on('test:key', (accel) => {
      const a = parseAccel(str(accel, 40))
      if (!a) return
      const keyCode = a.key === 'escape' ? 'Escape' : a.key === 'tab' ? 'Tab' : a.key.toUpperCase()
      const modifiers = [a.ctrl && 'control', a.shift && 'shift', a.alt && 'alt'].filter(Boolean) as ('control' | 'shift' | 'alt')[]
      ui.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers })
      ui.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
    })
  }
  on('menu:tab', (id) => {
    const t = tabs.list().find((x) => x.id === num(id))
    if (!t) return
    Menu.buildFromTemplate([
      ...(t.priv ? [] : [{ label: t.pinId ? 'Pin lösen' : 'Anpinnen', click: () => togglePin(t.id) }]),
      { label: 'In Space verschieben', enabled: !t.priv && ws.spaces.length > 1, submenu: ws.spaces.filter((s) => s.id !== t.spaceId).map((s) => ({ label: s.name, click: () => tabs.moveTab(t.id, s.id) })) },
      { label: 'Nie schlafen legen', type: 'checkbox', checked: !!t.keepAwake, click: () => tabs.setKeepAwake(t.id, !t.keepAwake) },
      { label: 'Schlafen legen', enabled: !t.sleeping && tabs.active !== t.id, click: () => tabs.sleep(t.id) },
      { type: 'separator' },
      { label: 'Tab schließen', click: () => tabs.close(t.id) },
    ]).popup()
  })
  on('menu:pin', (id) => {
    const pin = ws.pins.find((p) => p.id === id)
    if (pin) Menu.buildFromTemplate([{ label: 'Pin entfernen', click: () => { const t = tabs.tabForPin(pin.id); if (t !== undefined) tabs.setPin(t, undefined); ws = removePin(ws, pin.id); saveWorkspace() } }]).popup()
  })
  on('tab:move', (id, before) => tabs.move(num(id), before === null ? null : num(before)))
  on('lib:list', (kind, query) => {
    const q = str(query, 200).toLowerCase()
    const rows = kind === 'bookmark'
      ? data.bookmarks.all().map((b) => ({ url: b.u, title: b.t, ts: b.ts }))
      : data.history.recent(500).map((v) => ({ url: v.u, title: v.t, ts: v.ts }))
    return rows.filter((r) => `${r.title} ${r.url}`.toLowerCase().includes(q)).slice(0, 100)
  })
  on('lib:remove', (kind, url) => {
    const u = str(url, 4096)
    if (kind === 'bookmark') { data.bookmarks.remove(u); data.saveBookmarks(); sync?.kick() } else { data.history.remove(u); data.saveHistory() }
    pushTabs()
  })
  on('cmd:run', (id) => runCommand(str(id, 40)))
  on('favicon:get', (host) => favicons.get(str(host, 253)))
  on('permission:answer', (id, allow) => answerPermission(num(id), allow === true))
  on('perm:list', () => Object.entries(perms).flatMap(([origin, m]) => Object.entries(m).map(([perm, decision]) => ({ origin, perm, label: ASKABLE[perm] ?? perm, decision }))))
  on('perm:forget', (origin, perm) => { perms = forget(perms, str(origin, 300), str(perm, 40)); data.write('permissions.json', JSON.stringify(perms)) })
  on('sync:status', () => sync.status())
  on('sync:enable', (url, key) => sync.enable(str(url, 300), typeof key === 'string' ? str(key, 100) : undefined))
  on('sync:now', () => sync.now())
  on('sync:force', (kind, action) => {
    if ((kind === 'bookmark' || kind === 'space' || kind === 'pin') && (action === 'delete' || action === 'restore')) return sync.now([{ kind, action }])
  })
  on('sync:disable', () => sync.disable())
  on('sync:wipe', () => sync.wipe())
  on('sync:key', () => sync.revealKey())
  on('keys:capture', (on) => { capturing = on === true })
  on('custom:open', () => {
    const p = data.path('custom.css')
    if (!existsSync(p)) writeFileSync(p, '/* Eigenes CSS für die Oberfläche. Hooks: [data-hook], [data-screen], [data-layout], [data-state] und die Variablen aus tokens.css. */\n')
    mkdirSync(data.path('themes'), { recursive: true })
    return shell.openPath(p)
  })
  on('block:toggle', (id, on) => {
    const k = str(id, 40)
    if (!blockList.some((b) => b.id === k && !b.error)) return
    const set = new Set(blockList.filter((b) => b.enabled).map((b) => b.id))
    if (on === true) set.add(k); else set.delete(k)
    saveEnabled([...set])
    loadBlocks(); sendConfig(); applyShellCss()
  })
  on('block:place', (id, slot, index) => {
    const k = str(id, 40)
    const s = str(slot, 20) as Block['slot']
    if (!visibleBlocks().some((b) => b.id === k) || !['sidebar', 'topbar', 'start'].includes(s)) return
    saveBlocks(blockList.filter((b) => b.enabled).map((b) => b.id), { ...placement, ...placeBlock(visibleBlocks(), k, s, num(index)) })
    loadBlocks(); sendConfig()
  })
  on('layout:reset', () => { saveBlocks(blockList.filter((b) => b.enabled).map((b) => b.id), {}); loadBlocks(); sendConfig() })
  on('block:new', (name) => {
    const n = str(name, 40).trim() || 'Neuer Baustein'
    let id = n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'baustein'
    mkdirSync(data.path('blocks'), { recursive: true })
    for (let i = 2; existsSync(data.path(`blocks/${id}.toml`)) || blockList.some((b) => b.id === id); i++) id = `${id.replace(/-\d+$/, '')}-${i}`
    writeFileSync(data.path(`blocks/${id}.toml`), TEMPLATE(n))
    saveEnabled([...blockList.filter((b) => b.enabled).map((b) => b.id), id])
    loadBlocks(); sendConfig(); applyShellCss()
    return shell.openPath(data.path(`blocks/${id}.toml`))
  })
  on('block:open', (id) => {
    const k = str(id, 40)
    if (!validId(k) || !existsSync(data.path(`blocks/${k}.toml`))) return
    return shell.openPath(data.path(`blocks/${k}.toml`))
  })
  on('profile:open', () => shell.openPath(data.dir))
  on('ext:list', () => ext.list())
  on('ext:install', (input) => ext.install(str(input, 600)))
  on('ext:remove', async (id) => { await ext.remove(str(id, 40)) })
  on('history:clear', () => { data.history.clear(); data.saveHistory() })
}

// ───── window ─────
function createWindow(): void {
  let state: { bounds?: Electron.Rectangle; maximized?: boolean; tabs?: { url: string; title: string; spaceId?: string; pinId?: string }[]; active?: number } = {}
  try { state = JSON.parse(data.read('session.json') ?? '{}') } catch { /* unreadable session: start fresh */ }

  const dark = nativeTheme.shouldUseDarkColors
  win = new BaseWindow({
    width: state.bounds?.width ?? 1280, height: state.bounds?.height ?? 800,
    x: state.bounds?.x, y: state.bounds?.y,
    minWidth: 640, minHeight: 420, show: false,
    backgroundColor: (dark ? CHROME.dark : CHROME.light).bg,
    title: 'Gusearch',
    titleBarStyle: 'hidden',
    ...(process.platform === 'darwin' ? { trafficLightPosition: { x: 16, y: 16 } } : {}),
    titleBarOverlay: process.platform === 'darwin' ? false : { color: (dark ? CHROME.dark : CHROME.light).bg, symbolColor: (dark ? CHROME.dark : CHROME.light).fg, height: 48 },
  })
  if (state.maximized) win.maximize()

  const ses = session.fromPartition('persist:main')
  privSes = session.fromPartition('gusearch-private') // no "persist:" prefix: kept in memory only
  // Permissions: fullscreen and clipboard-write are automatic, the askable ones prompt once per site, everything else is denied.
  for (const s of [ses, privSes]) {
    s.setUserAgent(app.userAgentFallback.replace(/\sElectron\/\S+/, '').replace(/\sgusearch\/\S+/i, ''))
    s.setPermissionRequestHandler((wc, p, cb, details) => (wc ? askPermission(wc, p, (details as { requestingUrl?: string }).requestingUrl ?? '', s === privSes, cb) : cb(false)))
    s.setPermissionCheckHandler((_wc, p, origin) => decide(p, originOf(origin), perms) === 'allow')
    setupDownloads(s, (t) => { send('toast', t) }, (id, p) => revealable.set(id, p))
  }

  ui = new WebContentsView({
    webPreferences: { session: ses, preload: join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  })
  ui.setBackgroundColor('#00000000')
  win.contentView.addChildView(ui)
  const layoutUi = () => { const [w = 0, h = 0] = win.getContentSize(); ui.setBounds({ x: 0, y: 0, width: w, height: h }); tabs?.layout() }
  win.on('resize', layoutUi)
  win.on('app-command', (_e, cmd) => { if (cmd === 'browser-backward') tabs.back(); else if (cmd === 'browser-forward') tabs.forward() }) // mouse side buttons on Windows
  win.on('closed', () => { ui.webContents.close() })

  const uiWc = ui.webContents
  uiWc.setWindowOpenHandler(() => ({ action: 'deny' }))
  uiWc.on('will-navigate', (e) => e.preventDefault())
  uiWc.on('before-input-event', (e, input) => { if (input.type === 'keyDown' && onKey(input)) e.preventDefault() })


  blocker = new Blocker([ses, privSes], pushBlockedSoon)
  blocker.setEnabled(config.privacy.blocker)
  ext = new Extensions(ses, win, data.dir, {
    createTab: (url, active) => tabs.ensureView(tabs.create(url, active)),
    selectTab: (wc) => tabs.activateByWc(wc),
    removeTab: (wc) => tabs.closeByWc(wc),
  })
  void ext.load().catch((e) => console.error('extensions:', e))

  tabs = new TabManager({
    win, ui,
    sessionFor: (priv) => (priv ? privSes : ses),
    spaceId: () => ws.spaces[0]!.id,
    onClosed: (title) => send('toast', { id: 'closed', text: title ? `Geschlossen: ${title}` : 'Tab geschlossen', done: true, ok: false, undo: true }),
    onPrivateEmpty: () => { void privSes.clearStorageData(); void privSes.clearCache() },
    blockedCount: (id) => blocker.blocked(id),
    onMainNavigation: (id) => blocker.reset(id),
    onPageReady: applySiteRules,
    onFavicon: (wc, urls, priv) => { if (!priv) { const h = hostOf(wc.getURL()); if (h) void favicons.fetchFor(h, urls, wc.session) } },
    onViewCreated: (wc) => ext.api.addTab(wc, win as never),
    onActivated: (wc) => { ext.api.selectTab(wc); denyPendingExcept(wc.id) },
    engine: () => ({ template: config.search.engine, httpsUpgrade: config.privacy.https_upgrade }),
    sleepAfterMinutes: () => config.tabs.sleep_after_minutes,
    onChange: pushTabs,
    onFind: (f) => { find = { ...find, ...f }; send('find', find) },
    onVisit: (url, title) => { const v = data.history.add(url, title, Date.now()); if (v) data.appendVisit(v) },
    onTitle: (url, title) => { data.history.setTitle(url, title); const v = data.history.all().find((x) => x.u === url); if (v) data.appendVisit(v) },
    onKey: (input) => onKey(input),
    onFullscreen: (on) => { win.setFullScreen(on); ui.setVisible(!on); tabs.setFullscreen(on) },
    isBookmarked: (u) => data.bookmarks.has(u),
    settingsOpen: () => screen === 'settings' || screen === 'layout', // both replace the page
  })

  layoutUi()
  uiWc.loadFile(join(__dirname, 'ui', 'index.html'))
  uiWc.once('did-finish-load', () => {
    sendConfig()
    pushTabs()
    applyShellCss()
    send('sync', sync.status())
  })

  // Restore: only the active tab gets a renderer, every other tab starts asleep.
  const saved = config.tabs.restore_session ? state.tabs ?? [] : []
  if (saved.length) {
    const ids = saved.map((t) => {
      const space = ws.spaces.some((s) => s.id === t.spaceId) ? t.spaceId! : ws.spaces[0]!.id
      return tabs.createSleeping(t.url, t.title, space, ws.pins.some((p) => p.id === t.pinId) ? t.pinId : undefined)
    })
    tabs.activate(ids[Math.min(state.active ?? 0, ids.length - 1)]!)
  } else {
    tabs.create('about:blank', true)
  }
  const args = process.argv.slice(app.isPackaged ? 1 : 2).filter((a) => /^https?:\/\//i.test(a))
  for (const a of args) tabs.create(a, true)

  win.show()
  // Lists load after the window is up: the first start parses them (seconds), later starts read the cache.
  setImmediate(() => {
    try {
      const r = blocker.load(join(__dirname, 'lists'), data.path('blocker.bin'))
      if (!r) console.warn('blocker: no lists found, run `npm run lists`')
    } catch (e) { console.error('blocker:', e) }
  })
  if (process.env.GUS_TEST_PORT) win.setAlwaysOnTop(true, 'screen-saver') // test runs: keeps other windows out of screen grabs
  if (!process.env.GUS_TEST_PORT && !saved.length && !args.length) setScreen('command', '')
  // Test hook only exists when the debug port env is set: faster scan and a clock skew, so sleeping is testable without waiting 20 minutes.
  const test = !!process.env.GUS_TEST_PORT
  const skew = test ? Number(process.env.GUS_TEST_SKEW_MIN ?? 0) * 60_000 : 0
  setInterval(() => tabs.sleepIdle(Date.now() + skew), test ? 500 : 60_000).unref()
  nativeTheme.on('updated', () => { paintCaption(); sendConfig() })
  win.on('close', () => data.flush('session.json', saveSession))
}

app.on('second-instance', (_e, argv) => {
  if (win.isMinimized()) win.restore()
  win.focus()
  for (const a of argv.filter((x) => /^https?:\/\//i.test(x))) tabs.create(a, true)
})
app.on('window-all-closed', () => app.quit())

app.whenReady().then(() => {
  data = new Data(app.getPath('userData'))
  if (!data.has('config.toml')) data.write('config.toml', readFileSync(join(__dirname, 'defaults', 'config.toml'), 'utf8'))
  try { hidden = JSON.parse(data.read('hidden.json') ?? '{}') as HiddenRules } catch { hidden = {} }
  try { perms = JSON.parse(data.read('permissions.json') ?? '{}') as Remembered } catch { perms = {} }
  favicons = new Favicons(data.dir, (host) => send('favicon', host))
  try { ws = parseWorkspace(JSON.parse(data.read('workspace.json') ?? 'null')) } catch { ws = emptyWorkspace() }
  loadBlocks()
  applyConfigText(data.read('config.toml') ?? '')
  // Reload when the file changes on disk. Our own writes arrive with identical text and are skipped.
  let t: NodeJS.Timeout | undefined
  watch(data.dir, { recursive: true }, (_ev, name) => {
    const n = String(name)
    if (n !== 'config.toml' && n !== 'custom.css' && !n.startsWith('themes') && !n.startsWith('blocks')) return
    clearTimeout(t)
    t = setTimeout(() => {
      if (n.startsWith('blocks')) { loadBlocks(); sendConfig() }
      const text = data.read('config.toml')
      if (text !== null && text !== configText) applyConfigText(text)
      else applyShellCss()
    }, 150)
  })
  sync = new SyncService(data, {
    read: () => ({ bookmarks: data.bookmarks.all(), spaces: ws.spaces, pins: ws.pins }),
    write: (s) => {
      data.bookmarks.load(s.bookmarks)
      data.saveBookmarks()
      ws = { spaces: s.spaces, pins: s.pins }
      data.write('workspace.json', JSON.stringify(ws, null, 1))
      tabs.reconcile(ws.spaces.map((x) => x.id), ws.pins.map((x) => x.id))
      pushTabs()
    },
    intervalMinutes: () => config.sync.interval_minutes,
    onStatus: (s) => send('sync', s),
  })
  registerIpc()
  createWindow()
  sync.schedule()
  if (sync.status().enabled) setTimeout(() => void sync.now(), 3000).unref()
})
