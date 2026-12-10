// Gusearch main process: window, UI view, config, shortcuts, IPC. Phase 1.
import { app, BaseWindow, WebContentsView, ipcMain, nativeTheme, session, shell } from 'electron'
import { watch, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { hasKey, loadConfig, patchToml, type Config, type Issue } from '../core/config.ts'
import { ACTIONS, type ActionName } from '../core/actions.ts'
import { matches, parseAccel, type Accel } from '../core/keys.ts'
import { suggest } from '../core/suggest.ts'
import { Data } from './data.ts'
import { TabManager } from './tabs.ts'
import { setupDownloads } from './downloads.ts'
import type { ConfigState, FindState, InvokeChannel, Screen, Toast } from '../shared/types.ts'

// Only what the shell itself needs; the tokens live in ui/tokens.css. Duplicated here for the native caption buttons.
const CHROME = { light: { bg: '#F6F6F7', fg: '#1D1D1F' }, dark: { bg: '#0F0D0B', fg: '#EDE8E0' } }
const MIN_SIDE = 56

if (process.env.GUS_USER_DATA) app.setPath('userData', process.env.GUS_USER_DATA)
else app.setPath('userData', join(app.getPath('appData'), 'Gusearch'))
if (process.env.GUS_TEST_PORT) app.commandLine.appendSwitch('remote-debugging-port', process.env.GUS_TEST_PORT) // test hook, off by default

if (!process.env.GUS_TEST_PORT && !app.requestSingleInstanceLock()) app.quit()

let win: BaseWindow
let ui: WebContentsView
let tabs: TabManager
let data: Data
let screen: Screen = 'browse'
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
  }
  paintCaption()
  sendConfig()
}

function sendConfig(): void {
  const state: ConfigState = { config, issues, text: configText, path: configPath() }
  send('config', state)
}

function paintCaption(): void {
  const c = nativeTheme.shouldUseDarkColors ? CHROME.dark : CHROME.light
  win?.setBackgroundColor(c.bg)
  win?.setTitleBarOverlay({ color: c.bg, symbolColor: c.fg, height: 48 })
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

// ───── messaging ─────
function send(channel: string, payload?: unknown): void {
  if (ui && !ui.webContents.isDestroyed()) ui.webContents.send(channel, payload)
}
const pushTabs = () => { send('tabs', tabs.state()); saveSessionSoon() }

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
  }
}

// Returns true when the key was a shortcut (the page must not see it).
function onKey(input: Electron.Input): boolean {
  let key = input.key
  let shift = input.shift
  if (key === '+' && input.control) { key = '='; shift = false } // Ctrl and plus on layouts where plus needs shift
  const e = { key, ctrl: input.control, shift, alt: input.alt, meta: input.meta }
  for (const [a, accel] of accels) {
    if (matches(accel, e)) { run(a); return true }
  }
  return false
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
  on('screen:set', (s, prefill) => { if (s === 'browse' || s === 'command' || s === 'settings') setScreen(s, typeof prefill === 'string' ? str(prefill) : undefined) })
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
  on('config:state', () => ({ config, issues, text: configText, path: configPath() }) satisfies ConfigState)
  on('bookmark:toggle', () => toggleBookmark())
  on('toast:reveal', (id) => { const p = revealable.get(str(id, 20)); if (p) shell.showItemInFolder(p) })
  on('toast:dismiss', (id) => revealable.delete(str(id, 20)))
  on('history:clear', () => { data.history.clear(); data.saveHistory() })
}

// ───── window ─────
function createWindow(): void {
  let state: { bounds?: Electron.Rectangle; maximized?: boolean; tabs?: { url: string; title: string }[]; active?: number } = {}
  try { state = JSON.parse(data.read('session.json') ?? '{}') } catch { /* unreadable session: start fresh */ }

  const dark = nativeTheme.shouldUseDarkColors
  win = new BaseWindow({
    width: state.bounds?.width ?? 1280, height: state.bounds?.height ?? 800,
    x: state.bounds?.x, y: state.bounds?.y,
    minWidth: 640, minHeight: 420, show: false,
    backgroundColor: (dark ? CHROME.dark : CHROME.light).bg,
    title: 'Gusearch',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: (dark ? CHROME.dark : CHROME.light).bg, symbolColor: (dark ? CHROME.dark : CHROME.light).fg, height: 48 },
  })
  if (state.maximized) win.maximize()

  ui = new WebContentsView({
    webPreferences: { preload: join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  })
  ui.setBackgroundColor('#00000000')
  win.contentView.addChildView(ui)
  const layoutUi = () => { const [w, h] = win.getContentSize(); ui.setBounds({ x: 0, y: 0, width: w, height: h }); tabs?.layout() }
  win.on('resize', layoutUi)
  win.on('closed', () => { ui.webContents.close() })

  const uiWc = ui.webContents
  uiWc.setWindowOpenHandler(() => ({ action: 'deny' }))
  uiWc.on('will-navigate', (e) => e.preventDefault())
  uiWc.on('before-input-event', (e, input) => { if (input.type === 'keyDown' && onKey(input)) e.preventDefault() })

  const ses = session.fromPartition('persist:main')
  ses.setUserAgent(app.userAgentFallback.replace(/\sElectron\/\S+/, '').replace(/\sgusearch\/\S+/i, ''))
  // Deny everything except what a page needs without asking. A permission prompt comes with Phase 2.
  const allowed = new Set(['fullscreen', 'clipboard-sanitized-write'])
  ses.setPermissionRequestHandler((_wc, p, cb) => cb(allowed.has(p)))
  ses.setPermissionCheckHandler((_wc, p) => allowed.has(p))
  setupDownloads(ses, (t) => { send('toast', t) }, (id, p) => revealable.set(id, p))

  tabs = new TabManager({
    win, ses, ui,
    engine: () => ({ template: config.search.engine, httpsUpgrade: config.privacy.https_upgrade }),
    sleepAfterMinutes: () => config.tabs.sleep_after_minutes,
    onChange: pushTabs,
    onFind: (f) => { find = { ...find, ...f }; send('find', find) },
    onVisit: (url, title) => { const v = data.history.add(url, title, Date.now()); if (v) data.appendVisit(v) },
    onTitle: (url, title) => { data.history.setTitle(url, title); const v = data.history.all().find((x) => x.u === url); if (v) data.appendVisit(v) },
    onKey: (input) => onKey(input),
    onFullscreen: (on) => { win.setFullScreen(on); ui.setVisible(!on); tabs.setFullscreen(on) },
    isBookmarked: (u) => data.bookmarks.has(u),
    settingsOpen: () => screen === 'settings',
  })

  layoutUi()
  uiWc.loadFile(join(__dirname, 'ui', 'index.html'))
  uiWc.once('did-finish-load', () => {
    sendConfig()
    pushTabs()
  })

  // Restore: only the active tab gets a renderer, every other tab starts asleep.
  const saved = config.tabs.restore_session ? state.tabs ?? [] : []
  if (saved.length) {
    const ids = saved.map((t) => tabs.createSleeping(t.url, t.title))
    tabs.activate(ids[Math.min(state.active ?? 0, ids.length - 1)]!)
  } else {
    tabs.create('about:blank', true)
  }
  const args = process.argv.slice(app.isPackaged ? 1 : 2).filter((a) => /^https?:\/\//i.test(a))
  for (const a of args) tabs.create(a, true)

  win.show()
  if (!process.env.GUS_TEST_PORT && !saved.length && !args.length) setScreen('command', '')
  setInterval(() => tabs.sleepIdle(), 60_000).unref()
  nativeTheme.on('updated', paintCaption)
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
  applyConfigText(data.read('config.toml') ?? '')
  // Reload when the file changes on disk. Our own writes arrive with identical text and are skipped.
  let t: NodeJS.Timeout | undefined
  watch(data.dir, (_ev, name) => {
    if (name !== 'config.toml') return
    clearTimeout(t)
    t = setTimeout(() => { const text = data.read('config.toml'); if (text !== null && text !== configText) applyConfigText(text) }, 150)
  })
  registerIpc()
  createWindow()
})
