// Gusearch main process: window, UI view, config, shortcuts, IPC. Phase 1.
import * as electron from 'electron'
import { app, clipboard, ClipboardItem, BaseWindow, Menu, dialog, nativeImage, WebContentsView, globalShortcut, ipcMain, nativeTheme, session, shell } from 'electron'
import { watch, readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync, rmSync, renameSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { tokenFrom } from '../core/apiauth.ts'
import { parseStartLinks, type StartLink } from '../core/start.ts'
import { ApiServer } from './api.ts'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { hasKey, loadConfig, patchToml, type Config, type Issue } from '../core/config.ts'
import { ACTIONS, type ActionName } from '../core/actions.ts'
import { PRESETS, nearestPreset } from '../core/color.ts'
import { msToNextMinute, scheduleDark } from '../core/schedule.ts'
import { matches, parseAccel, toElectronAccel, type Accel } from '../core/keys.ts'
import { proxyConfig } from '../core/proxy.ts'
import { effectiveProxy, VPN_OFF } from '../core/vpn.ts'
import { Vpn } from './vpn.ts'
import { DUSK_CSS, duskOn, toggleDusk } from '../core/dusk.ts'
import { bookmarksToHtml, historyToJson } from '../core/exporter.ts'
import { qrSvg } from '../core/qr.ts'
import { addHighlight, emptyNotes, normalizePageKey, parseNotes, removeHighlight, setPageNote, type NotesStore } from '../core/notes.ts'
import { createSnapshot, parseSnapshots, type Snapshot } from '../core/snapshots.ts'
import { suggest } from '../core/suggest.ts'
import { ALIASES } from '../core/actions.ts'
import { urlsFromArgv } from '../core/launch.ts'
import { classifyScheme, schemeName } from '../core/protocols.ts'
import { archiveUrl, incrementUrl, parentUrl, rootUrl, wrapUrl } from '../core/urltools.ts'
import { addRead, parseReadLater, removeRead, type ReadItem } from '../core/readlater.ts'
import { ALL_COMMANDS } from '../core/commands.ts'
import { askCredentials, setupHeaders, setupScreenShare } from './webguard.ts'
import { Data } from './data.ts'
import { TabManager } from './tabs.ts'
import { setupDownloads, togglePause, uniquePath, type Download } from './downloads.ts'
import { Extensions } from './extensions.ts'
import { Blocker } from './blocker.ts'
import { SyncService } from './sync.ts'
import { Favicons } from './favicons.ts'
import { PICKER, READER, PIP, READ_ALOUD, REGION, applyHighlightsScript, scrollHighlightScript } from './pagescripts.ts'
import { findCommands } from '../core/commands.ts'
import { parseBlock, parsePlacement, placeBlock, SLOTS, TEMPLATE, validId, type Block, type Placement } from '../core/blocks.ts'
import { PARTS, allowedIn, partById } from '../core/layout.ts'
import { addHidden, cssFor, resetHidden, validSelector, type HiddenRules } from '../core/hide.ts'
import { ASKABLE, decide, forget, forgetOrigin, originOf, remember, type Remembered } from '../core/permissions.ts'
import { parseBookmarks, mergeBookmarks } from '../core/importer.ts'
import { bump, parseStats, roll, type Stats } from '../core/stats.ts'
import * as browserImport from './browserimport.ts'
import { hostMatches, rulesFor } from '../core/sites.ts'
import { addPin, addSpace, emptyWorkspace, neighbourSpace, parseWorkspace, removePin, removeSpace, renameSpace, setSpaceColor, toggleSpaceIsolation, type Workspace } from '../core/spaces.ts'
import { newerRelease, releaseApi } from '../core/update.ts'
import { defaultState, isGusearchDefault, parseUserChoice, PROGID } from '../core/defaultbrowser.ts'
import { Updater } from './updater.ts'
import { activeProfile, addProfile, DEFAULT_PROFILE_ID, emptyProfiles, parseProfiles, profileFromArgs, removeProfile, renameProfile, setProfileColor, validProfileId, type Profiles } from '../core/profiles.ts'
import type { ApiInfo, BlockInfo, ConfigState, DefaultBrowserState, FindState, InvokeChannel, NotesPayload, PermissionPrompt, ProfileState, Screen, SiteInfoState, StartData, Toast } from '../shared/types.ts'

// Only what the shell itself needs; the tokens live in ui/tokens.css. Duplicated here for the native caption buttons.
const CHROME = { light: { bg: '#F6F6F7', fg: '#1D1D1F' }, dark: { bg: '#0F0D0B', fg: '#EDE8E0' } }
const MIN_SIDE = 56

// Startup timing marks (ms since process start), written only when GUS_TRACE names a file. Used by the benchmark.
const T = (name: string): void => { if (process.env.GUS_TRACE) (require('node:fs') as typeof import('node:fs')).appendFileSync(process.env.GUS_TRACE, `${name} ${Math.round(performance.now())}\n`) }
T('main-eval')
app.commandLine.appendSwitch('lang', 'de') // error pages, spell check and form controls in German
// One folder per profile. The standard profile stays in the old location, so existing data keeps working.
const BASE_DIR = process.env.GUS_USER_DATA || join(app.getPath('appData'), 'Gusearch')
const PROFILES_FILE = join(BASE_DIR, 'profiles.json')
function readProfiles(): Profiles {
  try { return parseProfiles(JSON.parse(readFileSync(PROFILES_FILE, 'utf8'))) } catch { return emptyProfiles() }
}
function writeProfiles(p: Profiles): void {
  try {
    mkdirSync(BASE_DIR, { recursive: true })
    writeFileSync(PROFILES_FILE + '.tmp', JSON.stringify(p, null, 1))
    renameSync(PROFILES_FILE + '.tmp', PROFILES_FILE)
  } catch (e) { console.warn('profiles:', e) }
}
const profileDir = (id: string): string => (id === DEFAULT_PROFILE_ID ? BASE_DIR : join(BASE_DIR, 'profiles', id))
let profiles = readProfiles()
const launchedProfile = profileFromArgs(process.argv)
if (launchedProfile && profiles.list.some((p) => p.id === launchedProfile) && profiles.active !== launchedProfile) {
  profiles = { ...profiles, active: launchedProfile }
  writeProfiles(profiles)
}
app.setPath('userData', profileDir(profiles.active))
if (process.env.GUS_TEST_PORT) app.commandLine.appendSwitch('remote-debugging-port', process.env.GUS_TEST_PORT) // test hook, off by default
else {
  // The DevTools port (Playwright, Puppeteer, Selenium) is chosen before Chromium starts, so [api] is read straight from the file here. Off by default; changes apply after a restart.
  try {
    const early = loadConfig(readFileSync(join(app.getPath('userData'), 'config.toml'), 'utf8'))
    if (!early.syntaxError && early.config.api.remote_debugging) app.commandLine.appendSwitch('remote-debugging-port', String(early.config.api.debug_port))
  } catch { /* first start: no file yet */ }
}

if (!process.env.GUS_TEST_PORT && !app.requestSingleInstanceLock()) app.quit()

let win: BaseWindow
let ui: WebContentsView
let libWin: BaseWindow | undefined // the library: its own window while the layout is being arranged
let libView: WebContentsView | undefined
let tabs: TabManager
let ext: Extensions
let blocker: Blocker
let sync: SyncService
let favicons: Favicons
let hidden: HiddenRules = {}
let dusk: string[] = [] // hosts whose pages are forced dark
let jsOffHosts: string[] = [] // hosts with JS disabled via site inspector
let siteZoom: Record<string, number> = {} // exact host -> zoom percent, selected in the site inspector
let awakeHosts: string[] = [] // hosts that must not be put to sleep
let noHistoryHosts: string[] = [] // hosts whose visits are not written to the history
let notes: NotesStore = emptyNotes()
let snapshots: Snapshot[] = []
const configuredSessions = new Set<Electron.Session>()
let appliedProxy = ''
let appliedVpn = ''
let vpn: Vpn | undefined
let launcherKey = ''
let perms: Remembered = {}
let readLater: ReadItem[] = []
let lastExternal = '' // test runs only: the last link that asked to open another app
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
    applyTheme()
    applyIcon()
    blocker?.setEnabled(config.privacy.blocker)
    applyVpn()
    applyProxy()
    applyLauncher()
    applySpellcheck()
    applyApi()
    if (ui && !ui.webContents.isDestroyed()) ui.webContents.setZoomFactor(config.appearance.ui_scale / 100) // scales the whole shell; the UI reports the page rect back in real pixels
  }
  paintCaption()
  sendConfig()
  applyShellCss()
  sync?.schedule()
}

// Theme: "schedule" is dark between dark_from and dark_until; a timer re-checks at every full minute while it is active.
let themeTimer: NodeJS.Timeout | undefined
function applyTheme(): void {
  clearTimeout(themeTimer)
  const a = config.appearance
  if (a.theme !== 'schedule') { nativeTheme.themeSource = a.theme; return }
  nativeTheme.themeSource = scheduleDark(new Date(), a.dark_from, a.dark_until) ? 'dark' : 'light'
  themeTimer = setTimeout(applyTheme, msToNextMinute(new Date()))
  themeTimer.unref()
}

// Programme icon (taskbar, alt-tab): follows the accent colour unless config pins it to white or black.
function iconVariant(): string { const i = config.appearance.icon; return i === 'accent' ? nearestPreset(config.appearance.accent) : i }
function applyIcon(): void {
  if (!win || win.isDestroyed()) return
  const img = nativeImage.createFromPath(join(__dirname, 'icons', `gusearch-${iconVariant()}.png`))
  if (!img.isEmpty()) win.setIcon(img)
}

// One proxy for all sessions (pages, extensions and the browser's own requests); empty = the system's setting.
// The built-in VPN (Tor) takes precedence over the proxy setting while it is on.
const wantedProxy = (): string => effectiveProxy(config.privacy.proxy, config.privacy.vpn, vpn?.port ?? 0)
function applyProxy(): void {
  const want = wantedProxy()
  if (want === appliedProxy) return
  appliedProxy = want
  // The default session carries the browser's own requests (update check). closeAllConnections: keep-alive sockets opened before the switch must not outlive it.
  for (const s of [...configuredSessions, session.defaultSession]) void s.setProxy(proxyConfig(want)).then(() => s.closeAllConnections()).catch((e) => console.warn('proxy:', e))
}

// Start or stop Tor when [privacy] vpn / vpn_country change. Starting is synchronous up to the port, so applyProxy (called right after) already routes through the tunnel.
function applyVpn(): void {
  if (!vpn) return
  const want = config.privacy.vpn ? `on:${config.privacy.vpn_country}` : 'off'
  if (want === appliedVpn) return
  appliedVpn = want
  if (config.privacy.vpn) vpn.start(config.privacy.vpn_country)
  else vpn.stop()
  applyWebRtc()
}

// WebRTC can open UDP sockets that ignore the proxy and show the real address. With the VPN on, only proxied UDP is allowed (Tor has none, so calls stop working).
function webRtcPolicy(): 'default' | 'disable_non_proxied_udp' { return config.privacy.vpn ? 'disable_non_proxied_udp' : 'default' }
function applyWebRtc(): void {
  for (const wc of electron.webContents.getAllWebContents()) { try { wc.setWebRTCIPHandlingPolicy(webRtcPolicy()) } catch { /* destroyed */ } }
}

// Spell checking is opt-in: the dictionaries are downloaded on first use, and that is a request nobody asked for otherwise.
function spellLangs(): string[] { return config.web.spellcheck.split(',').map((x) => x.trim()).filter(Boolean) }
function applySpellcheck(): void {
  const langs = spellLangs()
  for (const s of configuredSessions) {
    try {
      s.setSpellCheckerEnabled(langs.length > 0)
      if (langs.length) s.setSpellCheckerLanguages(langs.filter((l) => s.availableSpellCheckerLanguages.includes(l)))
    } catch (e) { console.warn('spellcheck:', e) }
  }
}

// A key of your own raises the command bar from any app. Off unless set in [window] launcher_key.
function applyLauncher(): void {
  const want = config.window.launcher_key
  if (want === launcherKey) return
  const old = launcherKey && parseAccel(launcherKey)
  if (old) globalShortcut.unregister(toElectronAccel(old))
  launcherKey = ''
  const a = want ? parseAccel(want) : null
  if (!a) return
  if (globalShortcut.register(toElectronAccel(a), showLauncher)) launcherKey = want
  else console.warn('launcher_key: Kürzel ist belegt:', want)
}
function showLauncher(): void {
  if (!win || !tabs) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  run('new_tab')
}

// ───── blocks: built-ins ship in defaults/blocks, the user's own live in <profile>/blocks ─────
let blockList: (BlockInfo & { css: string })[] = []
let placement: Placement = {}
function loadBlocks(): void {
  let enabled: string[] = []
  let hidden: string[] = [] // built-in parts the user took away; everything else of the shell is shown by default
  let unpinned: string[] = [] // extensions the user took off the bars; a new extension is pinned at first
  let place: Placement = {}
  try {
    const j = JSON.parse(data.read('blocks.json') ?? '{}') as { enabled?: unknown; hidden?: unknown; unpinned?: unknown; placement?: unknown }
    const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
    enabled = ids(j.enabled)
    hidden = ids(j.hidden)
    unpinned = ids(j.unpinned)
    place = parsePlacement(j.placement)
  } catch { /* corrupt file: nothing enabled, default layout */ }
  placement = place
  const out: typeof blockList = []
  for (const p of PARTS) { // the shell's own controls come first, so no file can shadow them
    const q = place[p.id]
    const ok = !!q && p.slots.includes(q.slot)
    out.push({ id: p.id, name: p.name, description: p.description, slot: ok ? q.slot : p.slot, order: ok ? q.order : p.order, type: 'part', label: p.name, category: 'Oberfläche', icon: '', url: '', command: '', css: '', builtin: true, enabled: !!p.locked || !hidden.includes(p.id) })
  }
  // Every installed extension with a toolbar button is an item of its own: pinned = shown in a bar, like a pin in Chrome.
  ;(ext?.list() ?? []).filter((e) => e.action).forEach((e, i) => {
    const id = `ext-${e.id}`
    const q = place[id]
    out.push({ id, name: e.name, description: `Erweiterung, Version ${e.version}`, slot: q?.slot ?? 'topbar', order: q?.order ?? 1500 + i, type: 'extension', label: e.name, category: 'Erweiterungen', icon: '', url: '', command: '', css: '', builtin: true, enabled: !unpinned.includes(id) })
  })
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
const enabledBlocks = () => blockList.filter((b) => b.enabled && b.type !== 'part' && b.type !== 'extension').map((b) => b.id)
const hiddenParts = () => blockList.filter((b) => b.type === 'part' && !b.enabled).map((b) => b.id)
const unpinnedExts = () => blockList.filter((b) => b.type === 'extension' && !b.enabled).map((b) => b.id)
const saveBlocks = (enabled: string[], hidden: string[], place: Placement = placement, unpinned: string[] = unpinnedExts()) => data.write('blocks.json', JSON.stringify({ enabled, hidden, unpinned, placement: place }))

// The window is see-through only when the style asks for it and the system can do it (Windows 11 acrylic, macOS vibrancy).
const glassOn = (): boolean => config.appearance.style === 'glass' && (process.platform === 'win32' || process.platform === 'darwin')
const configState = (): ConfigState => ({ config, issues, text: configText, path: configPath(), dark: nativeTheme.shouldUseDarkColors, platform: process.platform, blocks: blockList.map(({ css: _css, ...b }) => b), glass: glassOn(), vpn: vpn?.state ?? VPN_OFF })
function sendConfig(): void {
  const state = configState()
  send('config', state)
}

const profileState = (): ProfileState => ({ active: activeProfile(profiles), list: profiles.list, defaultId: DEFAULT_PROFILE_ID })
const pushProfiles = (): void => { send('profile', profileState()) }

function paintCaption(): void {
  if (!win || win.isDestroyed()) return
  const c = nativeTheme.shouldUseDarkColors ? CHROME.dark : CHROME.light
  // Glass: the window paints nothing itself, the system blurs the desktop behind it and the shell's translucent surfaces sit on that.
  const glass = !!config && glassOn()
  win.setBackgroundColor(glass ? '#00000000' : c.bg)
  try {
    if (process.platform === 'win32') win.setBackgroundMaterial(glass ? 'acrylic' : 'none')
    else if (process.platform === 'darwin') win.setVibrancy(glass ? 'under-window' : null)
  } catch (e) { console.warn('glass:', e) } // older Windows 10: the translucent look then sits on plain colour
  // No native caption overlay on Windows and Linux: the shell draws its own window buttons from the theme tokens. macOS keeps its traffic lights.
}
const windowState = () => ({ maximized: !!win && win.isMaximized(), fullscreen: !!win && win.isFullScreen() })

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
  const url = wc.getURL()
  const r = rulesFor(url, config.sites)
  const defUa = app.userAgentFallback.replace(/\sElectron\/\S+/, '').replace(/\sgusearch\/\S+/i, '')
  wc.setUserAgent(r.ua ?? defUa)
  const host = hostOf(url)
  // A config.toml rule is intentional and therefore wins over the quick site setting.
  // Reset explicitly on every navigation: WebContents otherwise keeps the previous site's zoom.
  wc.setZoomFactor((r.zoom ?? (host ? siteZoom[host] : undefined) ?? 100) / 100)
  if (r.css) void wc.insertCSS(r.css).catch(() => {})
  if (r.dark || (host && duskOn(dusk, host))) void wc.insertCSS(DUSK_CSS).catch(() => {})
  const hide = host ? cssFor(hidden[host] ?? []) : ''
  if (hide) void wc.insertCSS(hide).catch(() => {})
  const jsOff = r.js === false || (!!host && jsOffHosts.some((h) => hostMatches(host, h)))
  try {
    if (jsOff) {
      if (!wc.debugger.isAttached()) wc.debugger.attach('1.3')
      void wc.debugger.sendCommand('Emulation.setScriptExecutionDisabled', { value: true }).catch(() => {})
    } else if (wc.debugger.isAttached()) {
      void wc.debugger.sendCommand('Emulation.setScriptExecutionDisabled', { value: false }).catch(() => {})
      wc.debugger.detach()
    }
  } catch { /* debugger may already be attached (e.g. DevTools) */ }
  const pageKey = normalizePageKey(url)
  const hl = pageKey ? notes.pages[pageKey]?.highlights.map((x) => x.text) ?? [] : []
  if (hl.length) void wc.executeJavaScript(applyHighlightsScript(hl), true).catch(() => {})
}

function buildSiteInfo(): SiteInfoState | null {
  const cur = tabs.current()
  const url = cur?.url ?? ''
  if (!url || url === 'about:blank') return null
  const host = hostOf(url)
  const r = rulesFor(url, config.sites)
  const wc = tabs.currentWc()
  const origin = originOf(url)
  const grants = origin ? perms[origin] ?? {} : {}
  return {
    url,
    host: host || url,
    secure: url.startsWith('https:'),
    local: host === 'localhost' || host === '127.0.0.1' || url.startsWith('file:'),
    blocked: wc ? blocker.blocked(wc.id) : 0,
    zoom: Math.round((wc?.getZoomFactor() ?? 1) * 100),
    dusk: r.dark || (!!host && duskOn(dusk, host)),
    blockerOff: !config.privacy.blocker,
    jsOff: r.js === false || (!!host && jsOffHosts.some((h) => hostMatches(host, h))),
    keepAwake: !!host && awakeHosts.some((h) => hostMatches(host, h)),
    noHistory: !!host && noHistoryHosts.some((h) => hostMatches(host, h)),
    permissions: Object.entries(grants).map(([perm, decision]) => ({ label: ASKABLE[perm] ?? perm, decision })),
  }
}

function buildNotesPayload(): NotesPayload {
  const cur = tabs.current()
  const url = cur?.url ?? ''
  const key = normalizePageKey(url)
  const page = key ? notes.pages[key] : undefined
  return {
    url: key || url,
    title: cur?.customTitle || cur?.title || hostOf(url) || 'Notizen',
    pageNote: page?.note ?? '',
    scratchpad: notes.scratchpad,
    highlights: page?.highlights ?? [],
  }
}
const saveNotes = () => data.write('annotations.json', JSON.stringify(notes))
const saveSnapshots = () => data.write('snapshots.json', JSON.stringify(snapshots))

function hostOf(url: string): string {
  try { return new URL(url).hostname } catch { return '' }
}

// ───── messaging ─────
const LIB_EVENTS = new Set(['config', 'drag']) // what the library window needs to hear
function send(channel: string, payload?: unknown): void {
  if (ui && !ui.webContents.isDestroyed()) ui.webContents.send(channel, payload)
  if (LIB_EVENTS.has(channel) && libView && !libView.webContents.isDestroyed()) libView.webContents.send(channel, payload)
}
// One-time hints: each thing is explained the first time it happens, in a short toast, and never again (hints.json keeps the list).
const hintsSeen = new Set<string>()
let hintsLoaded = false
function hintOnce(key: string, text: string): void {
  if (!hintsLoaded) { hintsLoaded = true; try { for (const k of JSON.parse(data.read('hints.json') ?? '[]') as string[]) hintsSeen.add(k) } catch { /* damaged file: hints may show again once */ } }
  if (hintsSeen.has(key) || !data.has('welcome.done')) return // the welcome card comes first
  hintsSeen.add(key)
  data.write('hints.json', JSON.stringify([...hintsSeen]))
  toast({ id: 'hint-' + key, text, done: true, ok: false })
}
const pushTabs = () => {
  const st = tabs.state()
  send('tabs', { ...st, spaces: ws.spaces, pins: ws.pins, space: tabs.currentSpace(ws.spaces[0]!.id) })
  if (st.tabs.some((t) => t.sleeping)) hintOnce('sleep', 'Ein Tab schläft jetzt und braucht keinen Speicher. Ein Klick weckt ihn.')
  saveSessionSoon()
}
const saveWorkspace = () => { data.write('workspace.json', JSON.stringify(ws, null, 1)); pushTabs(); sync?.kick() }
let blockedTimer: NodeJS.Timeout | undefined
// Blocked requests arrive in bursts; one UI update per half second is enough.
const pushBlockedSoon = () => { blockedTimer ??= setTimeout(() => { blockedTimer = undefined; pushTabs() }, 500) }

const revealable = new Map<string, string>()
const openable = new Map<string, string>() // toast id -> https page that its button opens
const toastActions = new Map<string, () => void>() // toast id -> action its button runs (update restart)
const toast = (t: Toast) => send('toast', t)

// Auto-update: quiet checks, background download, install on restart. The menu entry stays as a manual check.
const updater = new Updater({
  enabled: () => config?.update.check !== false,
  onState: (s) => send('update', s),
  onReady: (version) => {
    const id = 'upd' + version
    toastActions.set(id, () => updater.install())
    toast({ id, text: `Version ${version} ist bereit`, open: 'Neu starten', done: true, ok: false })
  },
  onManual: (text) => toast({ id: 'upd' + Date.now(), text, done: true, ok: false }),
})

// ───── profiles: switching restarts the app with another user-data folder ─────
let relaunching = false
function relaunchArgs(id: string): string[] {
  const args: string[] = []
  for (let i = 1; i < process.argv.length; i++) {
    const a = process.argv[i]!
    if (a.startsWith('--profile=')) continue
    if (a === '--profile') { i++; continue } // its value is dropped too
    args.push(a)
  }
  args.push(`--profile=${id}`)
  return args
}

async function switchProfile(id: string): Promise<void> {
  const target = profiles.list.find((p) => p.id === id)
  if (!validProfileId(id) || !target || id === profiles.active) return
  const r = await dialog.showMessageBox(win as never, {
    type: 'question', buttons: ['Abbrechen', 'Profil wechseln'], defaultId: 0, cancelId: 0,
    message: `Zu „${target.name}“ wechseln?`, detail: 'Gusearch startet dafür neu. Offene Tabs bleiben im aktuellen Profil gespeichert.',
  })
  if (r.response !== 1) return
  profiles = { ...profiles, active: id }
  writeProfiles(profiles)
  relaunching = true
  try { if (data && tabs && win && !win.isDestroyed()) data.flush('session.json', saveSession) } catch { /* the session is a convenience, not a must */ }
  try { saveStats() } catch { /* stats may not exist yet */ }
  try { globalShortcut.unregisterAll() } catch { /* none registered */ }
  app.relaunch({ args: relaunchArgs(id) })
  app.exit(0)
}

function profileMenu(): void {
  Menu.buildFromTemplate([
    ...profiles.list.map((p) => ({
      label: p.name, type: 'radio' as const, checked: p.id === profiles.active,
      click: () => { void switchProfile(p.id) },
    })),
    { type: 'separator' },
    { label: 'Profile verwalten …', click: () => { setScreen('settings'); send('settings-page', 'profil') } },
  ]).popup()
}

// ───── library window: a real window of its own, so it can be moved beside the shell while arranging ─────
function openLib(): void {
  if (!libWin || libWin.isDestroyed()) {
    const b = win.getBounds()
    const w = 360
    const h = Math.max(360, Math.min(640, b.height - 80))
    libWin = new BaseWindow({
      parent: win, width: w, height: h, x: Math.max(0, b.x + b.width - w - 24), y: b.y + 72, minWidth: 300, minHeight: 320,
      frame: false, resizable: true, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, show: false,
      backgroundColor: (nativeTheme.shouldUseDarkColors ? CHROME.dark : CHROME.light).bg, title: 'Bibliothek',
    })
    const view = new WebContentsView({ webPreferences: { session: ui.webContents.session, preload: join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false } })
    libView = view
    const lw = libWin
    lw.contentView.addChildView(view)
    const fit = () => { const [cw = 0, ch = 0] = lw.getContentSize(); view.setBounds({ x: 0, y: 0, width: cw, height: ch }) }
    lw.on('resize', fit)
    fit()
    view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    view.webContents.on('will-navigate', (e) => e.preventDefault())
    view.webContents.once('did-finish-load', () => { view.webContents.send('config', configState()) })
    void view.webContents.loadFile(join(__dirname, 'ui', 'lib.html'))
    lw.on('closed', () => { libWin = undefined; libView = undefined; if (screen === 'layout') setScreen('browse') })
  }
  libWin.show()
}

// ───── screens ─────
function setScreen(s: Screen, prefill?: string): void {
  screen = s
  if (s === 'layout') openLib()
  else if (libWin && !libWin.isDestroyed() && libWin.isVisible()) libWin.hide()
  if (s !== 'browse') tabs.closePeek()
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
    case 'new_tab': tabs.deselect(); setScreen('command', ''); break // "Neuer Tab" lights up; the tab itself is made when an address is entered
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
    case 'reload_hard': tabs.currentWc()?.reloadIgnoringCache(); break
    case 'library': setScreen('settings'); send('library', 'history'); break
    case 'fullscreen': win.setFullScreen(!win.isFullScreen()); break // the shell stays; html fullscreen (video) is separate
    case 'devtools': { const wc = tabs.currentWc(); if (wc) { if (wc.isDevToolsOpened()) wc.closeDevTools(); else wc.openDevTools({ mode: 'detach' }) } break }
    case 'pin_tab': if (cur) togglePin(cur.id); break
    case 'next_space': tabs.setSpace(neighbourSpace(ws, cur?.spaceId ?? ws.spaces[0]!.id, 1)); break
    case 'prev_space': tabs.setSpace(neighbourSpace(ws, cur?.spaceId ?? ws.spaces[0]!.id, -1)); break
    case 'search_tabs': setScreen('command', '? '); break
    case 'notes': send('notes', buildNotesPayload()); break
    case 'open_file': void openFileDialog(); break
    case 'save_page': void savePageDialog(); break
    case 'view_source': if (cur && /^https?:/i.test(cur.url)) tabs.create('view-source:' + cur.url, true, '', { afterTabId: cur.id }); break
    case 'find_next':
    case 'find_prev': {
      const w = tabs.currentWc()
      if (w && find.open && find.total) w.findInPage('', { forward: a === 'find_next', findNext: true })
      else run('find')
      break
    }
    case 'home': if (config.tabs.home) tabs.navigate(config.tabs.home); else setScreen('command', ''); break
    case 'up_level': { const p = cur && parentUrl(cur.url); if (p) tabs.navigate(p); break }
    case 'downloads': setScreen('settings'); send('library', 'download'); break
    case 'wipe': setScreen('command', '> löschen'); break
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

const aliasAccels: [ActionName, Accel][] = ALIASES.flatMap(([k, a]) => { const p = parseAccel(k); return p ? [[a, p] as [ActionName, Accel]] : [] })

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
  for (const [a, accel] of aliasAccels) {
    if (matches(accel, e)) { run(a); return true }
  }
  return false
}

// The list of finished downloads (Verlauf > Downloads). Private tabs' downloads are listed too: the file is on disk either way.
let downloads: Download[] = []
function recordDownload(d: Download): void {
  downloads = [d, ...downloads.filter((x) => x.path !== d.path)].slice(0, 200)
  data.write('downloads.json', JSON.stringify(downloads))
}

const fileSafe = (s: string) => s.replace(/[^\w.-]/g, '_')
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')
// A file the user asked for (picture, PDF): the toast can reveal it in the folder.
function savedToast(file: string): void {
  const id = 'saved' + Date.now()
  revealable.set(id, file)
  toast({ id, text: basename(file), done: true, ok: true, saved: true })
}
async function exportTo(title: string, name: string, ext: string, produce: () => string): Promise<void> {
  const r = await dialog.showSaveDialog(win as never, { title, defaultPath: join(app.getPath('downloads'), name), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] })
  if (r.canceled || !r.filePath) return
  try { writeFileSync(r.filePath, produce()); toast({ id: 'exp' + Date.now(), text: `Gespeichert: ${basename(r.filePath)}`, done: true, ok: false }) }
  catch (e) { toast({ id: 'exp' + Date.now(), text: `Export fehlgeschlagen: ${e instanceof Error ? e.message : 'Datei nicht schreibbar'}`, done: true, ok: false }) }
}

const saveReadLater = () => data.write('readlater.json', JSON.stringify(readLater))
function addToReadLater(url: string, title: string): void {
  if (!/^https?:/i.test(url)) return
  readLater = addRead(readLater, url, title, Date.now())
  saveReadLater()
  toast({ id: 'rl' + Date.now(), text: 'Auf der Leseliste. Anzeigen: „+“ in der Adressleiste', done: true, ok: false })
}
function forgetHistory(n: number, what: string): void {
  data.saveHistory()
  toast({ id: 'fh' + Date.now(), text: n ? `${n} Einträge ${what} gelöscht` : `Nichts ${what} gefunden`, done: true, ok: false })
}

// Memory per tab in MB, for the "%" list. Tabs of one site can share a process: then they show the same number.
function memoryMap(): Record<number, number> {
  const byPid = new Map(app.getAppMetrics().map((m) => [m.pid, m.memory.workingSetSize]))
  const out: Record<number, number> = {}
  for (const t of tabs.list()) {
    const w = tabs.wcOf(t.id)
    if (!w || w.isDestroyed()) continue
    const kb = byPid.get(w.getOSProcessId())
    if (kb) out[t.id] = Math.round(kb / 1024)
  }
  return out
}

// A link wants another program (zoommtg:, steam:, slack: …). Never silently: the user says yes first.
let askingExternal = false
function askExternal(url: string): void {
  if (process.env.GUS_TEST_PORT) { lastExternal = url; return }
  if (askingExternal) return
  askingExternal = true
  const shown = url.length > 300 ? url.slice(0, 300) + '…' : url
  void dialog.showMessageBox(win as never, { type: 'question', buttons: ['Öffnen', 'Abbrechen'], defaultId: 1, cancelId: 1, noLink: true, title: 'Andere App öffnen?', message: `Diese Seite möchte „${schemeName(url)}“ öffnen.`, detail: shown })
    .then((r) => { if (r.response === 0 && classifyScheme(url) === 'ask') void shell.openExternal(url) })
    .finally(() => { askingExternal = false })
}

async function openFileDialog(): Promise<void> {
  const r = await dialog.showOpenDialog(win as never, { title: 'Datei öffnen', properties: ['openFile'], filters: [{ name: 'Webseiten, PDF, Bilder', extensions: ['html', 'htm', 'xhtml', 'pdf', 'svg', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif'] }, { name: 'Alle Dateien', extensions: ['*'] }] })
  const f = r.filePaths[0]
  if (!r.canceled && f) tabs.create(pathToFileURL(f).href, true)
}
async function savePageDialog(): Promise<void> {
  const wc = tabs.currentWc()
  const t = tabs.current()
  if (!wc || !t || !/^https?:/i.test(t.url)) return
  const r = await dialog.showSaveDialog(win as never, { title: 'Seite speichern', defaultPath: join(app.getPath('downloads'), `${fileSafe(t.title || 'seite').slice(0, 80)}.html`), filters: [{ name: 'Webseite, komplett', extensions: ['html'] }] })
  if (r.canceled || !r.filePath) return
  try { await wc.savePage(r.filePath, 'HTMLComplete'); savedToast(r.filePath) }
  catch (e) { toast({ id: 'sp' + Date.now(), text: `Speichern fehlgeschlagen: ${e instanceof Error ? e.message : 'Datei nicht schreibbar'}`, done: true, ok: false }) }
}

// ───── commands from the palette ─────
async function runCommand(id: string): Promise<void> {
  const wc = tabs.currentWc()
  const host = hostOf(wc?.getURL() ?? '')
  if (ALL_COMMANDS.some((c) => c.id === id && c.action)) { setScreen('browse'); run(id as ActionName); return }
  setScreen('browse')
  if (id.startsWith('read:')) { // a row of the reading list: open it and take it off
    const u = id.slice(5)
    readLater = removeRead(readLater, u)
    saveReadLater()
    tabs.create(u, true)
    return
  }
  if (id.startsWith('sleep:')) { // a row of the memory list
    const n = Number(id.slice(6))
    toast({ id: 'slp' + Date.now(), text: tabs.sleep(n) ? 'Tab schläft jetzt' : 'Der Tab vorne bleibt wach', done: true, ok: false })
    return
  }
  if (id.startsWith('memory:')) return
  switch (id) {
    case 'default_browser': {
      openDefaultBrowserSettings()
      toast({ id: 'defb' + Date.now(), text: app.isPackaged ? 'Wähle in den Windows-Einstellungen Gusearch als Standardbrowser' : 'Nur die installierte Version kann Standardbrowser werden', done: true, ok: false })
      return
    }
    case 'switch_profile': profileMenu(); return
    case 'manage_profiles': setScreen('settings'); send('settings-page', 'profil'); return
    case 'about': setScreen('settings'); send('settings-page', 'ueber'); return
    case 'always_on_top': {
      win.setAlwaysOnTop(!win.isAlwaysOnTop())
      toast({ id: 'aot' + Date.now(), text: win.isAlwaysOnTop() ? 'Fenster bleibt im Vordergrund' : 'Fenster normal', done: true, ok: false })
      return
    }
    case 'site_root': { const u = rootUrl(tabs.current()?.url ?? ''); if (u) tabs.navigate(u); return }
    case 'page_next':
    case 'page_prev': {
      const u = incrementUrl(tabs.current()?.url ?? '', id === 'page_next' ? 1 : -1)
      if (u) tabs.navigate(u)
      else toast({ id: 'pg' + Date.now(), text: 'Keine Zahl in dieser Adresse', done: true, ok: false })
      return
    }
    case 'copy_tab_urls': {
      const sp = tabs.current()?.spaceId
      const urls = tabs.list().filter((t) => t.spaceId === sp && !t.priv && /^https?:/i.test(t.url)).map((t) => t.url)
      clipboard.writeText(urls.join('\n'))
      toast({ id: 'ctu' + Date.now(), text: `${urls.length} Adressen kopiert`, done: true, ok: false })
      return
    }
    case 'open_clipboard_urls': {
      const urls = [...new Set((await clipboard.readText()).match(/https?:\/\/[^\s<>"')\]]+/gi) ?? [])].slice(0, 20)
      urls.forEach((u, i) => tabs.create(u, i === urls.length - 1))
      toast({ id: 'ocu' + Date.now(), text: urls.length ? `${urls.length} Links geöffnet` : 'Keine Links in der Zwischenablage', done: true, ok: false })
      return
    }
    case 'read_aloud': {
      const r = await wc?.executeJavaScript(READ_ALOUD, true).catch(() => 'unsupported')
      if (r === 'empty' || r === 'unsupported') toast({ id: 'ra' + Date.now(), text: r === 'empty' ? 'Nichts zum Vorlesen gefunden' : 'Vorlesen geht auf dieser Seite nicht', done: true, ok: false })
      return
    }
    case 'translate': {
      const t = tabs.current()
      if (t && /^https?:/i.test(t.url)) tabs.create(wrapUrl(config.search.translate, t.url), true, '', { afterTabId: t.id })
      return
    }
    case 'archive': { const t = tabs.current(); const u = t && archiveUrl(t.url); if (u) tabs.create(u, true, '', { afterTabId: t!.id }); return }
    case 'read_later': { const t = tabs.current(); if (t) addToReadLater(t.url, t.title); return }
    case 'read_list': setScreen('command', '+ '); return
    case 'memory': setScreen('command', '% '); return
    case 'history_hour': forgetHistory(data.history.removeSince(Date.now() - 3_600_000), 'der letzten Stunde'); return
    case 'history_today': forgetHistory(data.history.removeSince(new Date().setHours(0, 0, 0, 0)), 'von heute'); return
    case 'history_site': if (host) forgetHistory(data.history.removeHost(host), `von ${host}`); return
    case 'bookmark_all': {
      const sp = tabs.current()?.spaceId
      let n = 0
      for (const t of tabs.list()) {
        if (t.spaceId !== sp || t.priv || !/^https?:/i.test(t.url) || data.bookmarks.has(t.url)) continue
        data.bookmarks.toggle(t.url, t.title, Date.now())
        n++
      }
      if (n) { data.saveBookmarks(); pushTabs(); sync?.kick() }
      toast({ id: 'bma' + Date.now(), text: n ? `${n} Lesezeichen gesetzt` : 'Alle Tabs sind schon Lesezeichen', done: true, ok: false })
      return
    }
    case 'check_update': void checkForUpdate(true); return
    case 'mute_all': for (const t of tabs.list()) if (!t.muted) tabs.toggleMute(t.id); return
    case 'show_welcome': send('welcome'); return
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
    case 'copy_markdown': {
      const t = tabs.current()
      if (t && /^https?:/i.test(t.url)) {
        const title = (t.customTitle || t.title || t.url).replace(/[[\]]/g, '')
        clipboard.writeText(`[${title}](${t.url})`)
        toast({ id: 'md' + Date.now(), text: 'Markdown-Link kopiert', done: true, ok: false })
      }
      return
    }
    case 'qr_code': {
      const t = tabs.current()
      if (!t || !/^https?:/i.test(t.url)) { toast({ id: 'qr' + Date.now(), text: 'Keine Webadresse geöffnet', done: true, ok: false }); return }
      const svg = qrSvg(t.url)
      if (!svg) { toast({ id: 'qr' + Date.now(), text: 'Adresse zu lang für QR-Code', done: true, ok: false }); return }
      send('qr', { url: t.url, title: t.customTitle || t.title || hostOf(t.url), svg })
      return
    }
    case 'screenshot_full': {
      if (!wc || !host) return
      let attachedHere = false
      try {
        if (!wc.debugger.isAttached()) { wc.debugger.attach('1.3'); attachedHere = true }
        const res = await wc.debugger.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }) as { data: string }
        const buf = Buffer.from(res.data, 'base64')
        const file = uniquePath(app.getPath('downloads'), `Gusearch ${fileSafe(host)} voll ${stamp()}.png`)
        writeFileSync(file, buf)
        savedToast(file)
      } catch {
        toast({ id: 'sf' + Date.now(), text: 'Vollbild-Aufnahme fehlgeschlagen', done: true, ok: false })
      } finally {
        if (attachedHere && wc.debugger.isAttached()) wc.debugger.detach()
      }
      return
    }
    case 'group_tab': {
      const t = tabs.current()
      if (!t || t.priv || t.pinId) { toast({ id: 'grp' + Date.now(), text: 'Dieser Tab lässt sich nicht gruppieren (privat oder angepinnt)', done: true, ok: false }); return }
      if (t.groupId) { tabs.ungroupTab(t.id); return }
      const g = tabs.groupTab(t.id, null)
      if (g) send('group-rename', { id: g, name: '' })
      return
    }
    case 'rename_tab': {
      const t = tabs.current()
      if (t) send('rename', { id: t.id, title: t.customTitle || t.title || '' })
      return
    }
    case 'close_duplicates': {
      const sp = tabs.current()?.spaceId ?? ws.spaces[0]!.id
      const n = tabs.closeDuplicates(sp)
      toast({ id: 'dup' + Date.now(), text: n ? `${n} doppelte Tabs geschlossen` : 'Keine doppelten Tabs gefunden', done: true, ok: false })
      return
    }
    case 'sleep_others': {
      const n = tabs.sleepOthers(tabs.active ?? -1)
      toast({ id: 'slp' + Date.now(), text: n ? `${n} Tabs schlafen gelegt` : 'Keine weiteren Tabs wach', done: true, ok: false })
      return
    }
    case 'swap_split': {
      if (!tabs.swapSplit()) toast({ id: 'swp' + Date.now(), text: 'Keine geteilte Ansicht aktiv', done: true, ok: false })
      return
    }
    case 'notes': send('notes', buildNotesPayload()); return
    case 'site_info': {
      const info = buildSiteInfo()
      if (info) send('site-info', info)
      return
    }
    case 'save_snapshot': {
      const spId = tabs.current()?.spaceId ?? ws.spaces[0]!.id
      const spName = ws.spaces.find((s) => s.id === spId)?.name ?? 'Alltag'
      const list = tabs.list().filter((t) => t.spaceId === spId && !t.priv && /^https?:/i.test(t.url))
      const snap = createSnapshot(`${spName} · ${new Date().toLocaleDateString('de-DE')}`, list.map((t) => ({ url: t.url, title: t.customTitle || t.title })), Date.now())
      if (!snap) { toast({ id: 'snp' + Date.now(), text: 'Keine offenen Webseiten zum Speichern', done: true, ok: false }); return }
      snapshots = [snap, ...snapshots].slice(0, 100)
      saveSnapshots()
      toast({ id: 'snp' + Date.now(), text: `Sitzung gespeichert (${snap.tabs.length} Tabs)`, done: true, ok: false })
      return
    }
    case 'toggle_fast': setConfigValue('appearance', 'fast_mode', !config.appearance.fast_mode); return
    case 'toggle_vpn': {
      setConfigValue('privacy', 'vpn', !config.privacy.vpn)
      toast({ id: 'vpn', text: config.privacy.vpn ? 'VPN wird verbunden …' : 'VPN aus', done: true, ok: false })
      return
    }
    case 'toggle_liquid': setConfigValue('appearance', 'liquid', !config.appearance.liquid); return
    case 'edit_layout': setScreen('layout'); return
    case 'open_config': void shell.openPath(configPath()); return
    case 'open_profile': void shell.openPath(data.dir); return
    case 'clear_history': data.history.clear(); data.saveHistory(); return
    case 'clear_data': { // cookies and cache only: a wider wipe would also take the extensions' own storage
      const s = session.fromPartition('persist:main')
      await s.clearStorageData({ storages: ['cookies'] })
      await s.clearCache()
      send('toast', { id: 'clr' + Date.now(), text: 'Cookies und Cache gelöscht', done: true, ok: false })
      return
    }
    case 'clear_site': { // this site's cookies and storage only, then a reload that skips the cache
      const u = wc?.getURL() ?? ''
      if (!wc || !/^https?:/i.test(u)) return
      await wc.session.clearStorageData({ origin: new URL(u).origin })
      wc.reloadIgnoringCache()
      toast({ id: 'site' + Date.now(), text: `Daten von ${host} gelöscht`, done: true, ok: false })
      return
    }
    case 'dusk': {
      if (!wc || !host) return
      const r = toggleDusk(dusk, host)
      dusk = r.hosts
      data.write('dusk.json', JSON.stringify(dusk))
      if (r.on) void wc.insertCSS(DUSK_CSS).catch(() => {})
      else wc.reload() // inserted CSS cannot be taken back without the key; a reload starts clean
      return
    }
    case 'screenshot': {
      if (!wc || !host) return
      const img = await wc.capturePage()
      const file = uniquePath(app.getPath('downloads'), `Gusearch ${fileSafe(host)} ${stamp()}.png`)
      writeFileSync(file, img.toPNG())
      void clipboard.write([new ClipboardItem({ 'image/png': new Blob([new Uint8Array(img.toPNG())], { type: 'image/png' }) })]).catch(() => {}) // the file is saved either way
      savedToast(file)
      return
    }
    case 'screenshot_region': {
      if (!wc || !host) return
      const r = await wc.executeJavaScript(REGION, true).catch(() => null) as { x: number; y: number; width: number; height: number } | null
      if (!r) return
      const z = wc.getZoomFactor()
      const img = await wc.capturePage({ x: Math.round(r.x * z), y: Math.round(r.y * z), width: Math.max(1, Math.round(r.width * z)), height: Math.max(1, Math.round(r.height * z)) })
      const file = uniquePath(app.getPath('downloads'), `Gusearch ${fileSafe(host)} Ausschnitt ${stamp()}.png`)
      writeFileSync(file, img.toPNG())
      void clipboard.write([new ClipboardItem({ 'image/png': new Blob([new Uint8Array(img.toPNG())], { type: 'image/png' }) })]).catch(() => {})
      savedToast(file)
      return
    }
    case 'save_pdf': {
      if (!wc || !host) return
      const file = uniquePath(app.getPath('downloads'), `Gusearch ${fileSafe(host)} ${stamp()}.pdf`)
      writeFileSync(file, await wc.printToPDF({ printBackground: true }))
      savedToast(file)
      return
    }
    case 'export_bookmarks': await exportTo('Lesezeichen exportieren', 'lesezeichen.html', 'html', () => bookmarksToHtml(data.bookmarks.all())); return
    case 'export_history': await exportTo('Verlauf exportieren', 'verlauf.json', 'json', () => historyToJson(data.history.all())); return
    case 'duplicate_tab': if (tabs.active !== null) tabs.duplicate(tabs.active); return
    case 'close_others': if (tabs.active !== null) tabs.closeOthers(tabs.active); return
    case 'mute_tab': if (tabs.active !== null) tabs.toggleMute(tabs.active); return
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

// ───── menus: the three-dot menu and the right click on the shell ─────
// The shortcut shows beside each entry as its label only (registerAccelerator off): the real handling stays in onKey.
const accelOf = (a: ActionName): Pick<Electron.MenuItemConstructorOptions, 'accelerator' | 'registerAccelerator'> => {
  const p = parseAccel(config.keys[a])
  return p && config.appearance.shortcut_hints ? { accelerator: toElectronAccel(p), registerAccelerator: false } : {}
}
function mainMenu(): Menu {
  const cur = tabs.current()
  const web = !!cur && /^https?:/i.test(cur.url)
  const item = (label: string, a: ActionName, enabled = true): Electron.MenuItemConstructorOptions => ({ label, ...accelOf(a), enabled, click: () => run(a) })
  const cmd = (label: string, id: string, enabled = web): Electron.MenuItemConstructorOptions => ({ label, enabled, click: () => void runCommand(id) })
  return Menu.buildFromTemplate([
    item('Neuer Tab', 'new_tab'),
    item('Privater Tab', 'private_tab'),
    item('Geschlossenen Tab wiederherstellen', 'reopen_tab'),
    { type: 'separator' },
    { label: 'Lesezeichen', submenu: [
      item(cur && data.bookmarks.has(cur.url) ? 'Lesezeichen entfernen' : 'Diese Seite als Lesezeichen', 'bookmark', web),
      { label: 'Alle Lesezeichen anzeigen', click: () => { setScreen('settings'); send('library', 'bookmark') } },
      { type: 'separator' },
      cmd('Lesezeichen importieren …', 'import_bookmarks', true),
      cmd('Lesezeichen exportieren …', 'export_bookmarks', true),
    ] },
    item('Verlauf', 'library'),
    item('Downloads', 'downloads'),
    item('Notizen und Markierungen', 'notes', web),
    { type: 'separator' },
    { label: 'Zoom', submenu: [item('Vergrößern', 'zoom_in', web), item('Verkleinern', 'zoom_out', web), item('Zurücksetzen', 'zoom_reset', web), { type: 'separator' }, item('Vollbild', 'fullscreen')] },
    item('Auf der Seite suchen …', 'find', web),
    item('Drucken …', 'print', web),
    { label: 'Weitere Werkzeuge', submenu: [
      item('Seite speichern unter …', 'save_page', web),
      cmd('Bildschirmfoto', 'screenshot'),
      cmd('Als PDF speichern', 'save_pdf'),
      cmd('Leseansicht', 'reader'),
      cmd('Seite übersetzen', 'translate'),
      cmd('QR-Code dieser Seite', 'qr_code'),
      cmd('Geteilte Ansicht', 'split', true),
      { type: 'separator' },
      item('Seitenquelltext anzeigen', 'view_source', web),
      item('Entwicklerwerkzeuge', 'devtools', web),
      item('Browserdaten löschen …', 'wipe'),
    ] },
    { type: 'separator' },
    { label: 'Layout anpassen …', click: () => setScreen('layout') },
    item('Einstellungen', 'settings'),
    { type: 'separator' },
    { label: 'Gusearch beenden', click: () => app.quit() },
  ])
}

// Right click on a bar, the sidebar or the start page: the things people change most, without opening the settings.
function shellMenu(): Menu {
  const a = config.appearance
  const choose = (section: string, key: string, options: [string, string][], now: string): Electron.MenuItemConstructorOptions[] =>
    options.map(([label, value]) => ({ label, type: 'radio', checked: value === now, click: () => setConfigValue(section, key, value) }))
  return Menu.buildFromTemplate([
    { label: 'Neuer Tab', ...accelOf('new_tab'), click: () => run('new_tab') },
    { label: 'Layout anpassen …', click: () => setScreen('layout') },
    { label: 'Seitenleiste ein/aus', ...accelOf('toggle_sidebar'), click: () => send('sidebar') },
    { type: 'separator' },
    { label: 'Tab-Leiste', submenu: choose('appearance', 'layout', [['Links', 'left'], ['Rechts', 'right'], ['Schmal (nur Symbole)', 'compact'], ['Oben', 'top']], a.layout) },
    { label: 'Farbschema', submenu: choose('appearance', 'theme', [['Hell', 'light'], ['Dunkel', 'dark'], ['System', 'system']], a.theme) },
    { label: 'Stil', submenu: choose('appearance', 'style', [['Standard', 'solid'], ['Glas (durchsichtig)', 'glass']], a.style) },
    { label: 'Höhe der Leisten', submenu: choose('appearance', 'density', [['Niedrig', 'compact'], ['Normal', 'normal'], ['Hoch', 'roomy']], a.density) },
    { type: 'separator' },
    { label: 'Lesezeichen und Verlauf', click: () => { setScreen('settings'); send('library', 'bookmark') } },
    { label: 'Einstellungen', ...accelOf('settings'), click: () => run('settings') },
  ])
}

// ───── proof line: how many requests the blocker stopped, today and in total (a counter file, written at most every 20 s and on quit) ─────
let stats: Stats | null = null
let statsTimer: NodeJS.Timeout | undefined
const statsNow = (): Stats => (stats = roll(stats ?? parseStats(data.read('stats.json'), Date.now()), Date.now()))
const saveStats = (): void => { clearTimeout(statsTimer); statsTimer = undefined; if (stats) data.write('stats.json', JSON.stringify(stats)) }
function countBlocked(): void {
  stats = bump(statsNow(), Date.now())
  if (stats.total === 1) hintOnce('blocker', 'Gerade wurde der erste Tracker gestoppt. Die Zahl siehst du unten links und auf der Startseite.')
  statsTimer ??= setTimeout(saveStats, 20_000)
}

// ───── start page: quick links and a picture of the user's choice ─────
function startLinks(): StartLink[] {
  try { return parseStartLinks((JSON.parse(data.read('start.json') ?? '{}') as { links?: unknown }).links) } catch { return [] }
}
function startData(): StartData {
  let bg: string | null = null
  if (config.start.background === 'image') { try { bg = `data:image/jpeg;base64,${readFileSync(data.path('start-bg.jpg')).toString('base64')}` } catch { bg = null } }
  return { links: startLinks(), bg }
}
async function pickStartImage(): Promise<StartData> {
  const r = await dialog.showOpenDialog(win as never, { title: 'Bild für die Startseite', properties: ['openFile'], filters: [{ name: 'Bilder', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif'] }] })
  const f = r.filePaths[0]
  if (r.canceled || !f) return startData()
  let img = nativeImage.createFromPath(f)
  if (img.isEmpty()) { toast({ id: 'bg' + Date.now(), text: 'Dieses Bild lässt sich nicht lesen', done: true, ok: false }); return startData() }
  const { width } = img.getSize()
  if (width > 2200) img = img.resize({ width: 2200, quality: 'best' }) // a wallpaper does not need more, and it travels as a data URL
  writeFileSync(data.path('start-bg.jpg'), img.toJPEG(84))
  setConfigValue('start', 'background', 'image')
  return startData()
}

// ───── local API (REST and MCP) for scripts and AI tools ─────
let api: ApiServer | undefined
function apiToken(): string {
  const t = data.read('api-token')?.trim()
  if (t && /^[0-9a-f]{64}$/.test(t)) return t
  const fresh = tokenFrom(randomBytes(32))
  data.write('api-token', fresh)
  return fresh
}
function apiInfo(): ApiInfo {
  const base = `http://127.0.0.1:${config.api.port}`
  return { enabled: config.api.enabled, url: base, token: config.api.enabled ? apiToken() : '', mcp: `${base}/mcp`, debugUrl: config.api.remote_debugging ? `http://127.0.0.1:${config.api.debug_port}` : '' }
}
function applyApi(): void {
  if (!api) return
  if (config.api.enabled) void api.start().then((ok) => { if (!ok) toast({ id: 'api' + Date.now(), text: `Schnittstelle: Port ${config.api.port} ist belegt`, done: true, ok: false }) })
  else void api.stop()
}
function makeApi(): ApiServer {
  const normal = (id: number) => { const t = tabs.list().find((x) => x.id === id); return t && !t.priv ? t : undefined }
  return new ApiServer({
    version: app.getVersion(),
    port: () => config.api.port,
    token: apiToken,
    control: () => config.api.allow_control,
    tabs: () => tabs.list().filter((t) => !t.priv).map((t) => ({ id: t.id, url: t.url, title: t.customTitle || t.title, active: t.id === tabs.active, sleeping: t.sleeping, space: ws.spaces.find((s) => s.id === t.spaceId)?.name ?? '' })),
    open: (url, active) => { const id = tabs.create(url, active); if (!active) tabs.ensureView(id); if (active && screen !== 'browse') setScreen('browse'); return id },
    activate: (id) => { if (!normal(id)) return false; tabs.activate(id); if (screen !== 'browse') setScreen('browse'); return true },
    close: (id) => { if (!normal(id)) return false; tabs.close(id); return true },
    navigate: (url, id) => { const target = id ?? tabs.active; if (target !== null && target !== undefined && !normal(target)) return false; tabs.navigate(url, target ?? null); return true },
    wc: (id) => { const target = id ?? tabs.active; return target === null || target === undefined || !normal(target) ? undefined : tabs.wcOf(target) },
    bookmarks: () => data.bookmarks.all().map((b) => ({ url: b.u, title: b.t })),
    addBookmark: (url, title) => { if (!data.bookmarks.has(url)) { data.bookmarks.toggle(url, title || url, Date.now()); data.saveBookmarks(); pushTabs(); sync?.kick() } return true },
    history: (q, limit) => { const n = q.toLowerCase(); return data.history.recent(500).filter((v) => !n || `${v.t} ${v.u}`.toLowerCase().includes(n)).slice(0, limit).map((v) => ({ url: v.u, title: v.t, ts: v.ts })) },
  })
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

const COLOR_NAMES: Record<string, string> = { orange: 'Orange', blue: 'Blau', green: 'Grün', violet: 'Violett', rose: 'Rosa' }
// "Tab-Gruppe" submenu of the tab context menu.
function groupSubmenu(t: { id: number; spaceId: string; groupId?: string }): Electron.MenuItemConstructorOptions[] {
  const others = tabs.groupList().filter((g) => g.spaceId === t.spaceId && g.id !== t.groupId)
  return [
    { label: 'Neue Gruppe', click: () => { const g = tabs.groupTab(t.id, null); if (g) send('group-rename', { id: g, name: '' }) } },
    ...others.map((g) => ({ label: g.name || 'Gruppe', click: () => tabs.groupTab(t.id, g.id) })),
    ...(t.groupId ? [{ type: 'separator' as const }, { label: 'Aus Gruppe entfernen', click: () => tabs.ungroupTab(t.id) }] : []),
  ]
}

// ───── update check ─────
// Installed builds use electron-updater (background download, install on the next start). In development there is
// nothing to install, so a manual check only asks GitHub whether a newer release exists and links to it.
let updateShown = ''
async function checkReleasePage(): Promise<void> {
  const say = (text: string) => toast({ id: 'upd' + Date.now(), text, done: true, ok: false })
  try {
    const res = await electron.net.fetch(releaseApi(config.update.repo), { headers: { accept: 'application/vnd.github+json', 'user-agent': 'Gusearch' }, signal: AbortSignal.timeout(10_000) })
    if (res.status === 404) { say('Noch keine veröffentlichte Version gefunden'); return } // a project without releases
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const rel = newerRelease(await res.json(), app.getVersion(), config.update.repo)
    if (!rel) { say(`Gusearch ${app.getVersion()} ist aktuell`); return }
    if (updateShown === rel.version) return
    updateShown = rel.version
    const id = 'upd' + rel.version
    openable.set(id, rel.url)
    toast({ id, text: `Neue Version ${rel.version} ist da`, done: true, ok: false, open: 'Zur Download-Seite' })
  } catch (e) {
    say(`Update-Suche fehlgeschlagen: ${e instanceof Error ? e.message : 'keine Verbindung'}`)
  }
}
function checkForUpdate(manual: boolean): void {
  if (process.env.GUS_TEST_PORT) return // tests never touch the network
  if (app.isPackaged) { void updater.check(manual); return }
  if (manual) void checkReleasePage()
}
function scheduleUpdateChecks(): void {
  if (process.env.GUS_TEST_PORT || !app.isPackaged) return // dev runs and tests do not call out
  setTimeout(() => { if (config.update.check) void updater.check(false) }, 20_000).unref()
  setInterval(() => { if (config.update.check) void updater.check(false) }, 24 * 3600_000).unref()
}

// ───── default browser ─────
// Windows keeps the real choice in UserChoice. Reading it shows the truth; our own registration alone would only
// mean that Gusearch is on the list of options.
function defaultBrowserStatus(): DefaultBrowserState {
  const packaged = app.isPackaged
  if (process.platform !== 'win32') {
    const http = app.isDefaultProtocolClient('http')
    const https = app.isDefaultProtocolClient('https')
    return defaultState({ platform: process.platform, packaged, registered: http && https, http: http ? PROGID : null, https: https ? PROGID : null, isDefault: http && https, canSet: packaged })
  }
  const read = (proto: string): string | null => {
    try {
      const out = execFileSync('reg', ['query', `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\UrlAssociations\\${proto}\\UserChoice`, '/v', 'ProgId'], { encoding: 'utf8', windowsHide: true, timeout: 3000 })
      return parseUserChoice(out)
    } catch { return null }
  }
  let registered = false
  try {
    execFileSync('reg', ['query', 'HKCU\\Software\\Classes\\GusearchURL'], { stdio: 'ignore', windowsHide: true, timeout: 3000 })
    registered = true
  } catch { /* not installed for this user */ }
  const http = read('http')
  const https = read('https')
  return defaultState({ platform: 'win32', packaged, registered, http, https, isDefault: isGusearchDefault(http, https), canSet: packaged })
}
function openDefaultBrowserSettings(): void {
  if (app.isPackaged) {
    app.setAsDefaultProtocolClient('http')
    app.setAsDefaultProtocolClient('https')
  }
  if (process.platform === 'win32') void shell.openExternal('ms-settings:defaultapps')
  else if (process.platform === 'darwin') void shell.openExternal('x-apple.systempreferences:com.apple.preference.general')
  else void shell.openExternal('settings://')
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

const LIB_CALLS = new Set<string>(['config:state', 'block:toggle', 'block:new', 'block:open', 'drag:set', 'lib:close'])
function registerIpc(): void {
  const on = (ch: InvokeChannel, fn: (...a: unknown[]) => unknown) =>
    ipcMain.handle(ch, (e, ...a) => {
      if (e.sender !== ui.webContents && !(e.sender === libView?.webContents && LIB_CALLS.has(ch))) throw new Error('forbidden') // only our own UI view may call in, the library window only for what it needs
      return fn(...a)
    })
  on('tab:new', () => { tabs.deselect(); setScreen('command', '') })
  on('tab:new-private', () => { tabs.create('about:blank', true, '', { priv: true }); setScreen('command', '') })
  on('space:set', (id) => { if (ws.spaces.some((s) => s.id === id)) { tabs.setSpace(id as string); if (screen !== 'browse') setScreen('browse') } })
  on('space:add', (name) => { const r = addSpace(ws, str(name, 100)); if (r) { ws = r.w; saveWorkspace(); tabs.setSpace(r.id) } })
  on('space:rename', (id, name) => { ws = renameSpace(ws, str(id, 20), str(name, 100)); saveWorkspace() })
  on('space:remove', (id) => { const r = removeSpace(ws, str(id, 20)); if (r) { ws = r.w; tabs.moveSpace(id as string, r.moveTo); saveWorkspace() } })
  on('space:color', (id, color) => { ws = setSpaceColor(ws, str(id, 20), str(color, 9)); saveWorkspace() })
  on('space:isolate', (id) => { const sid = str(id, 20); ws = toggleSpaceIsolation(ws, sid); saveWorkspace(); tabs.recreateSpaceViews(sid) })
  on('tab:rename', (id, name) => tabs.renameTab(num(id), str(name, 100)))
  on('tab:split-with', (id) => { if (!tabs.splitWith(num(id))) toast({ id: 'spl' + Date.now(), text: 'Teilen nur mit einem anderen Tab im selben Space möglich', done: true, ok: false }) })
  on('split:ratio', (r) => tabs.setSplitRatio(num(r)))
  on('peek:keep', () => tabs.keepPeek())
  on('peek:close', () => tabs.closePeek())
  on('clipboard:copy', (text) => { clipboard.writeText(str(text, 20_000)); toast({ id: 'cp' + Date.now(), text: 'Kopiert', done: true, ok: false }) })
  on('ui:top', (top) => {
    if (top === true) { win.contentView.addChildView(ui); ui.webContents.focus() }
    else { tabs.syncVisibility(); if (screen === 'browse') tabs.focusPage() }
  })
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
  on('tab:mute', (id) => tabs.toggleMute(num(id)))
  on('win:min', () => win.minimize())
  on('win:max', () => { if (win.isMaximized()) win.unmaximize(); else win.maximize() })
  on('win:close', () => win.close())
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
  on('suggest', (q) => suggest(str(q, 512), { tabs: tabs.list(), history: data.history, bookmarks: data.bookmarks, engine: config.search.engine, httpsUpgrade: config.privacy.https_upgrade, keywords: config.keywords, tabText: tabs.contentMap(), readLater, memory: String(q).trim().startsWith('%') ? memoryMap() : undefined, now: Date.now() }))
  on('find:start', (text) => { find = { open: true, active: 0, total: 0 }; tabs.find(str(text, 512)) })
  on('find:next', (fwd) => { const t = tabs.currentWc(); if (t && find.total) t.findInPage('', { forward: fwd !== false, findNext: true }) })
  on('find:stop', () => { find = { open: false, active: 0, total: 0 }; tabs.stopFind(); tabs.focusPage(); send('find', find) })
  on('config:set', (s, k, v) => setConfigValue(str(s, 40), str(k, 40), v))
  on('config:open', () => shell.openPath(configPath()))
  on('config:state', () => configState())
  on('bookmark:toggle', () => toggleBookmark())
  on('toast:reveal', (id) => { const p = revealable.get(str(id, 20)); if (p) shell.showItemInFolder(p) })
  on('toast:dismiss', (id) => { const key = str(id, 20); revealable.delete(key); toastActions.delete(key) })
  on('toast:open', (id) => {
    const key = str(id, 20)
    const act = toastActions.get(key)
    if (act) { toastActions.delete(key); act(); return }
    const u = openable.get(key)
    if (u) void shell.openExternal(u)
  })
  on('toast:pause', (id) => { togglePause(str(id, 20)) })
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
    on('test:blank-tab', () => { tabs.create('about:blank', true) }) // the app starts without a tab; tests want one
    on('test:external', () => lastExternal)
    on('test:lib', () => !!libWin && !libWin.isDestroyed() && libWin.isVisible())
  }
  on('menu:tab', (id) => {
    const t = tabs.list().find((x) => x.id === num(id))
    if (!t) return
    Menu.buildFromTemplate([
      ...(t.priv ? [] : [{ label: t.pinId ? 'Pin lösen' : 'Anpinnen', click: () => togglePin(t.id) }]),
      { label: 'Tab umbenennen', click: () => send('rename', { id: t.id, title: t.customTitle || t.title || '' }) },
      { label: 'In geteilter Ansicht öffnen', enabled: tabs.active !== null && tabs.active !== t.id && tabs.list().some((x) => x.id === tabs.active && x.spaceId === t.spaceId && x.priv === t.priv), click: () => tabs.splitWith(t.id) },
      ...(t.priv || t.pinId ? [] : [{ label: 'Tab-Gruppe', submenu: groupSubmenu(t) }]),
      { label: 'In Space verschieben', enabled: !t.priv && ws.spaces.length > 1, submenu: ws.spaces.filter((s) => s.id !== t.spaceId).map((s) => ({ label: s.name, click: () => tabs.moveTab(t.id, s.id) })) },
      { label: 'Nie schlafen legen', type: 'checkbox', checked: !!t.keepAwake, click: () => tabs.setKeepAwake(t.id, !t.keepAwake) },
      { label: 'Schlafen legen', enabled: !t.sleeping && tabs.active !== t.id, click: () => tabs.sleep(t.id) },
      { label: t.muted ? 'Ton einschalten' : 'Stumm schalten', click: () => tabs.toggleMute(t.id) },
      { type: 'separator' },
      { label: 'Tab duplizieren', enabled: /^https?:/i.test(t.url), click: () => tabs.duplicate(t.id) },
      { label: 'Adresse kopieren', enabled: /^https?:/i.test(t.url), click: () => clipboard.writeText(t.url) },
      { label: 'Als Markdown-Link kopieren', enabled: /^https?:/i.test(t.url), click: () => clipboard.writeText(`[${(t.customTitle || t.title || t.url).replace(/[[\]]/g, '')}](${t.url})`) },
      { type: 'separator' },
      { label: 'Tabs darunter schließen', enabled: tabs.list().filter((x) => x.spaceId === t.spaceId && !x.pinId).pop()?.id !== t.id, click: () => tabs.closeBelow(t.id) },
      { label: 'Andere Tabs schließen', enabled: tabs.list().filter((x) => x.spaceId === t.spaceId).length > 1, click: () => tabs.closeOthers(t.id) },
      { label: 'Tab schließen', click: () => tabs.close(t.id) },
    ]).popup()
  })
  on('group:menu', (gid) => {
    const g = tabs.groupList().find((x) => x.id === gid)
    if (!g) return
    const members = tabs.membersOf(g.id)
    Menu.buildFromTemplate([
      { label: 'Gruppe umbenennen', click: () => send('group-rename', { id: g.id, name: g.name }) },
      { label: 'Farbe', submenu: Object.keys(PRESETS).map((c) => ({ label: COLOR_NAMES[c] ?? c, type: 'radio' as const, checked: g.color === c, click: () => tabs.setGroupColor(g.id, c) })) },
      { label: g.collapsed ? 'Gruppe aufklappen' : 'Gruppe einklappen', click: () => tabs.toggleGroup(g.id) },
      { label: 'Alle Tabs der Gruppe schlafen legen', enabled: members.some((id) => id !== tabs.active), click: () => tabs.sleepGroup(g.id) },
      { type: 'separator' },
      { label: 'Gruppe auflösen', click: () => tabs.ungroup(g.id) },
      { label: `Gruppe schließen (${members.length} ${members.length === 1 ? 'Tab' : 'Tabs'})`, click: () => tabs.closeGroup(g.id) },
    ]).popup()
  })
  on('menu:pin', (id) => {
    const pin = ws.pins.find((p) => p.id === id)
    if (pin) Menu.buildFromTemplate([{ label: 'Pin entfernen', click: () => { const t = tabs.tabForPin(pin.id); if (t !== undefined) tabs.setPin(t, undefined); ws = removePin(ws, pin.id); saveWorkspace() } }]).popup()
  })
  on('tab:group', (id, gid) => { if (gid === null) tabs.ungroupTab(num(id)); else tabs.groupTab(num(id), gid === 'new' ? null : str(gid, 20)) })
  on('group:toggle', (gid) => tabs.toggleGroup(str(gid, 20)))
  on('group:rename', (gid, name) => tabs.renameGroup(str(gid, 20), str(name, 80)))
  on('tab:move', (id, before) => tabs.move(num(id), before === null ? null : num(before)))
  on('lib:list', (kind, query) => {
    const q = str(query, 200).toLowerCase()
    const rows = kind === 'bookmark'
      ? data.bookmarks.all().map((b) => ({ url: b.u, title: b.t, ts: b.ts }))
      : kind === 'download'
        ? downloads.map((d) => ({ url: d.path, title: d.name, ts: d.ts }))
        : data.history.recent(500).map((v) => ({ url: v.u, title: v.t, ts: v.ts }))
    return rows.filter((r) => `${r.title} ${r.url}`.toLowerCase().includes(q)).slice(0, 100)
  })
  on('lib:remove', (kind, url) => {
    const u = str(url, 4096)
    if (kind === 'download') { downloads = downloads.filter((d) => d.path !== u); data.write('downloads.json', JSON.stringify(downloads)); return } // the file itself stays on disk
    if (kind === 'bookmark') { data.bookmarks.remove(u); data.saveBookmarks(); sync?.kick() } else { data.history.remove(u); data.saveHistory() }
    pushTabs()
  })
  on('download:reveal', (path) => { const p = str(path, 4096); if (downloads.some((d) => d.path === p)) shell.showItemInFolder(p) }) // only files this browser listed
  on('cmd:run', (id) => runCommand(str(id, 2100)))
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
    const b = blockList.find((x) => x.id === k && !x.error)
    if (!b) return
    const want = on === true
    if (!want && partById(k)?.locked) return // the address bar can move, not vanish
    if (b.type === 'part') { const h = new Set(hiddenParts()); if (want) h.delete(k); else h.add(k); saveBlocks(enabledBlocks(), [...h]) }
    else if (b.type === 'extension') { const u = new Set(unpinnedExts()); if (want) u.delete(k); else u.add(k); saveBlocks(enabledBlocks(), hiddenParts(), placement, [...u]) }
    else { const s = new Set(enabledBlocks()); if (want) s.add(k); else s.delete(k); saveBlocks([...s], hiddenParts()) }
    loadBlocks(); sendConfig(); applyShellCss()
  })
  // Dropping an item into a bar places it there; an item that was hidden or switched off comes back with the drop.
  on('block:place', (id, slot, index) => {
    const k = str(id, 40)
    const s = str(slot, 20)
    const b = blockList.find((x) => x.id === k && !x.error && x.type !== 'style')
    if (!b || !(SLOTS as readonly string[]).includes(s) || !allowedIn(k, s)) return
    const shown = visibleBlocks().map((x) => ({ id: x.id, slot: x.slot }))
    if (!b.enabled) shown.push({ id: k, slot: s as Block['slot'] })
    const place = { ...placement, ...placeBlock(shown, k, s as Block['slot'], num(index)) }
    if (b.type === 'part') saveBlocks(enabledBlocks(), hiddenParts().filter((x) => x !== k), place)
    else if (b.type === 'extension') saveBlocks(enabledBlocks(), hiddenParts(), place, unpinnedExts().filter((x) => x !== k))
    else saveBlocks([...new Set([...enabledBlocks(), k])], hiddenParts(), place)
    loadBlocks(); sendConfig(); applyShellCss()
  })
  on('layout:reset', () => { saveBlocks(enabledBlocks(), [], {}); loadBlocks(); sendConfig() })
  on('drag:set', (id, src) => send('drag', { id: id === null ? null : str(id, 40), src: src === 'lib' ? 'lib' : 'ui' }))
  on('lib:close', () => { if (screen === 'layout') setScreen('browse') })
  on('menu:layout', () => {
    Menu.buildFromTemplate([
      { label: 'Layout anpassen …', click: () => setScreen('layout') },
      { label: 'Seitenleiste ein/aus', click: () => send('sidebar') },
      { type: 'separator' },
      { label: 'Layout zurücksetzen', click: () => { saveBlocks(enabledBlocks(), [], {}); loadBlocks(); sendConfig() } },
    ]).popup()
  })
  on('block:new', (name) => {
    const n = str(name, 40).trim() || 'Neuer Baustein'
    let id = n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'baustein'
    mkdirSync(data.path('blocks'), { recursive: true })
    for (let i = 2; existsSync(data.path(`blocks/${id}.toml`)) || blockList.some((b) => b.id === id); i++) id = `${id.replace(/-\d+$/, '')}-${i}`
    writeFileSync(data.path(`blocks/${id}.toml`), TEMPLATE(n))
    saveBlocks([...enabledBlocks(), id], hiddenParts())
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
  on('ext:install', async (input) => { const r = await ext.install(str(input, 600)); loadBlocks(); sendConfig(); return r }) // the new extension shows up as an item of its own
  on('ext:remove', async (id) => { await ext.remove(str(id, 40)); loadBlocks(); sendConfig() })
  on('menu:main', () => mainMenu().popup())
  on('menu:shell', () => shellMenu().popup())
  on('start:get', () => startData())
  on('import:detect', () => browserImport.detect().map(({ id, name }) => ({ id, name })))
  on('import:run', (id) => {
    const src = browserImport.detect().find((x) => x.id === str(id, 20))
    if (!src) return { ok: false, error: 'Browser nicht gefunden' }
    try {
      const r = browserImport.read(src, Date.now())
      const m = mergeBookmarks(data.bookmarks.all(), r.bookmarks)
      data.bookmarks.load(m.list)
      data.saveBookmarks()
      const fresh = r.history.filter((v) => !data.history.get(v.u))
      data.history.load(fresh)
      data.saveHistory()
      sync?.kick()
      pushTabs()
      return { ok: true, bookmarks: m.added, history: fresh.length }
    } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Import fehlgeschlagen' } }
  })
  on('welcome:state', () => ({ show: !data.has('welcome.done') && data.history.all().length === 0 && data.bookmarks.all().length === 0 && (!process.env.GUS_TEST_PORT || !!process.env.GUS_WELCOME) })) // tests start with fresh profiles: the card stays away unless a test asks for it
  on('welcome:done', () => { data.write('welcome.done', '1') })
  on('stats:get', () => { const s = statsNow(); return { today: s.today, total: s.total, since: s.since } })
  on('start:links-set', (links) => { data.write('start.json', JSON.stringify({ links: parseStartLinks(links) })); return startData() })
  on('start:pick-image', () => pickStartImage())
  on('start:clear-image', () => { try { rmSync(data.path('start-bg.jpg'), { force: true }) } catch { /* already gone */ } if (config.start.background === 'image') setConfigValue('start', 'background', 'none'); return startData() })
  on('api:info', () => apiInfo())
  on('api:rotate', () => { data.write('api-token', tokenFrom(randomBytes(32))); return apiInfo() })
  on('history:clear', () => { data.history.clear(); data.saveHistory() })
  on('qr:get', () => {
    const t = tabs.current()
    if (!t || !/^https?:/i.test(t.url)) return null
    const svg = qrSvg(t.url)
    return svg ? { url: t.url, title: t.customTitle || t.title || hostOf(t.url), svg } : null
  })
  on('notes:get', () => buildNotesPayload())
  on('notes:save', (url, pageNote, scratchpad) => {
    const u = str(url, 4096)
    notes = { ...setPageNote(notes, u, str(pageNote, 20_000), Date.now()), scratchpad: str(scratchpad, 50_000) }
    saveNotes()
  })
  on('notes:highlight-rm', (url, id) => {
    notes = removeHighlight(notes, str(url, 4096), str(id, 60))
    saveNotes()
    tabs.reload()
    return buildNotesPayload()
  })
  on('notes:scroll', (text) => {
    const wc = tabs.currentWc()
    if (wc) void wc.executeJavaScript(scrollHighlightScript(str(text, 600)), true).catch(() => {})
  })
  on('site:info', () => buildSiteInfo())
  on('site:toggle-blocker', () => { setConfigValue('privacy', 'blocker', !config.privacy.blocker); return buildSiteInfo() })
  on('site:toggle-dusk', () => {
    const wc = tabs.currentWc()
    const host = hostOf(wc?.getURL() ?? '')
    if (!wc || !host) return buildSiteInfo()
    const r = toggleDusk(dusk, host)
    dusk = r.hosts
    data.write('dusk.json', JSON.stringify(dusk))
    if (r.on) void wc.insertCSS(DUSK_CSS).catch(() => {})
    else wc.reload()
    return buildSiteInfo()
  })
  on('site:toggle-js', () => {
    const wc = tabs.currentWc()
    const host = hostOf(wc?.getURL() ?? '')
    if (!wc || !host) return buildSiteInfo()
    const h = host.toLowerCase()
    if (jsOffHosts.includes(h)) jsOffHosts = jsOffHosts.filter((x) => x !== h)
    else jsOffHosts = [...jsOffHosts, h].slice(-500)
    data.write('jsoff.json', JSON.stringify(jsOffHosts))
    wc.reload()
    return buildSiteInfo()
  })
  on('site:set-zoom', (zoom) => {
    const wc = tabs.currentWc()
    const host = hostOf(wc?.getURL() ?? '')
    const n = num(zoom)
    if (!wc || !host || !Number.isInteger(n) || n < 50 || n > 300) return buildSiteInfo()
    if (n === 100) delete siteZoom[host]
    else siteZoom[host] = n
    data.write('sitezoom.json', JSON.stringify(siteZoom))
    wc.setZoomFactor(n / 100)
    pushTabs()
    return buildSiteInfo()
  })
  on('site:toggle-awake', () => {
    const host = hostOf(tabs.currentWc()?.getURL() ?? '')
    if (!host) return buildSiteInfo()
    if (awakeHosts.includes(host)) awakeHosts = awakeHosts.filter((h) => h !== host)
    else awakeHosts = [...awakeHosts, host].slice(-500)
    data.write('awake.json', JSON.stringify(awakeHosts))
    return buildSiteInfo()
  })
  on('site:toggle-history', () => {
    const host = hostOf(tabs.currentWc()?.getURL() ?? '')
    if (!host) return buildSiteInfo()
    if (noHistoryHosts.includes(host)) noHistoryHosts = noHistoryHosts.filter((h) => h !== host)
    else noHistoryHosts = [...noHistoryHosts, host].slice(-500)
    data.write('nohistory.json', JSON.stringify(noHistoryHosts))
    return buildSiteInfo()
  })
  on('site:clear-permissions', () => {
    const origin = originOf(tabs.currentWc()?.getURL() ?? '')
    if (origin) { perms = forgetOrigin(perms, origin); data.write('permissions.json', JSON.stringify(perms)) }
    return buildSiteInfo()
  })
  on('site:clear', () => runCommand('clear_site'))
  on('profile:state', () => profileState())
  on('profile:menu', () => profileMenu())
  on('update:state', () => updater.get())
  on('update:check', () => { checkForUpdate(true) })
  on('update:install', () => updater.install())
  on('default:status', () => defaultBrowserStatus())
  on('default:open', () => openDefaultBrowserSettings())
  on('profile:create', (name) => {
    const r = addProfile(profiles, str(name, 100))
    if (!r) return null
    profiles = r.profiles
    writeProfiles(profiles)
    pushProfiles()
    return r.id
  })
  on('profile:rename', (id, name) => {
    profiles = renameProfile(profiles, str(id, 40), str(name, 100))
    writeProfiles(profiles)
    pushProfiles()
    return profileState()
  })
  on('profile:color', (id, color) => {
    profiles = setProfileColor(profiles, str(id, 40), str(color, 9))
    writeProfiles(profiles)
    pushProfiles()
    return profileState()
  })
  on('profile:switch', (id) => switchProfile(str(id, 40)))
  on('profile:remove', async (id) => {
    const pid = str(id, 40)
    const p = profiles.list.find((x) => x.id === pid)
    if (!p || pid === DEFAULT_PROFILE_ID || pid === profiles.active) return profileState()
    const r = await dialog.showMessageBox(win as never, {
      type: 'warning', buttons: ['Abbrechen', 'Profil löschen'], defaultId: 0, cancelId: 0,
      message: `Profil „${p.name}“ löschen?`,
      detail: 'Cookies, Erweiterungen und Einstellungen dieses Profils kommen in den Papierkorb. Das lässt sich rückgängig machen.',
    })
    if (r.response !== 1) return profileState()
    const dir = profileDir(pid)
    if (existsSync(dir)) {
      try { await shell.trashItem(dir) }
      catch { toast({ id: 'prof' + Date.now(), text: 'Profilordner konnte nicht in den Papierkorb gelegt werden', done: true, ok: false }); return profileState() }
    }
    const next = removeProfile(profiles, pid)
    if (!next) return profileState()
    profiles = next
    writeProfiles(profiles)
    pushProfiles()
    return profileState()
  })
  on('snap:list', () => snapshots)
  on('snap:save', (name) => {
    const spId = tabs.current()?.spaceId ?? ws.spaces[0]!.id
    const list = tabs.list().filter((t) => t.spaceId === spId && !t.priv && /^https?:/i.test(t.url))
    const snap = createSnapshot(str(name, 60), list.map((t) => ({ url: t.url, title: t.customTitle || t.title })), Date.now())
    if (!snap) return null
    snapshots = [snap, ...snapshots].slice(0, 100)
    saveSnapshots()
    return snapshots
  })
  on('snap:open', (id) => {
    const s = snapshots.find((x) => x.id === str(id, 60))
    if (!s) return
    s.tabs.forEach((t, i) => tabs.create(t.url, i === s.tabs.length - 1, t.title))
    setScreen('browse')
  })
  on('snap:remove', (id) => {
    snapshots = snapshots.filter((x) => x.id !== str(id, 60))
    saveSnapshots()
    return snapshots
  })
}

// ───── window ─────
function createWindow(): void {
  let state: { bounds?: Electron.Rectangle; maximized?: boolean; tabs?: { url: string; title: string; customTitle?: string; spaceId?: string; pinId?: string; groupId?: string; lastActive?: number }[]; groups?: unknown; active?: number } = {}
  try { state = JSON.parse(data.read('session.json') ?? '{}') } catch { /* unreadable session: start fresh */ }

  const dark = nativeTheme.shouldUseDarkColors
  win = new BaseWindow({
    width: state.bounds?.width ?? 1280, height: state.bounds?.height ?? 800,
    x: state.bounds?.x, y: state.bounds?.y,
    minWidth: 640, minHeight: 420, show: false,
    backgroundColor: (dark ? CHROME.dark : CHROME.light).bg,
    title: 'Gusearch',
    icon: nativeImage.createFromPath(join(__dirname, 'icons', `gusearch-${iconVariant()}.png`)),
    titleBarStyle: 'hidden',
    ...(process.platform === 'darwin' ? { trafficLightPosition: { x: 16, y: 16 } } : {}),
  })
  if (state.maximized) win.maximize()

  const ses = session.fromPartition('persist:main')
  privSes = session.fromPartition('gusearch-private') // no "persist:" prefix: kept in memory only
  const configureSession = (s: Electron.Session, priv: boolean): Electron.Session => {
    if (configuredSessions.has(s)) return s
    configuredSessions.add(s)
    s.setUserAgent(app.userAgentFallback.replace(/\sElectron\/\S+/, '').replace(/\sgusearch\/\S+/i, ''))
    s.setPermissionRequestHandler((wc, p, cb, details) => (wc ? askPermission(wc, p, (details as { requestingUrl?: string }).requestingUrl ?? '', priv, cb) : cb(false)))
    s.setPermissionCheckHandler((_wc, p, origin) => decide(p, originOf(origin), perms) === 'allow')
    setupDownloads(s, (t) => { send('toast', t) }, (id, p) => revealable.set(id, p), recordDownload, { dir: () => config.downloads.dir, ask: () => config.downloads.ask, parent: () => win })
    setupHeaders(s, { gpc: () => config.privacy.send_gpc, blockThirdPartyCookies: () => config.privacy.block_third_party_cookies })
    setupScreenShare(s)
    s.setSpellCheckerEnabled(spellLangs().length > 0)
    if (wantedProxy()) void s.setProxy(proxyConfig(wantedProxy())).catch(() => {})
    blocker?.addSession(s)
    return s
  }
  configureSession(ses, false)
  configureSession(privSes, true)

  ui = new WebContentsView({
    webPreferences: { session: ses, preload: join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  })
  ui.setBackgroundColor('#00000000')
  win.contentView.addChildView(ui)
  const layoutUi = () => { const [w = 0, h = 0] = win.getContentSize(); ui.setBounds({ x: 0, y: 0, width: w, height: h }); tabs?.layout() }
  win.on('resize', layoutUi)
  win.on('app-command', (_e, cmd) => { if (cmd === 'browser-backward') tabs.back(); else if (cmd === 'browser-forward') tabs.forward() }) // mouse side buttons on Windows
  win.on('closed', () => { ui.webContents.close() })
  const pushWindow = () => send('window', windowState())
  win.on('maximize', pushWindow)
  win.on('unmaximize', pushWindow)
  win.on('enter-full-screen', pushWindow)
  win.on('leave-full-screen', pushWindow)

  const uiWc = ui.webContents
  uiWc.setWindowOpenHandler(() => ({ action: 'deny' }))
  uiWc.on('will-navigate', (e) => e.preventDefault())
  uiWc.on('before-input-event', (e, input) => { if (input.type === 'keyDown' && onKey(input)) e.preventDefault() })


  blocker = new Blocker([ses, privSes], () => { countBlocked(); pushBlockedSoon() })
  blocker.setEnabled(config.privacy.blocker)
  // Load before any tab navigates, so not even the first request skips the filter. The shipped engine deserialises in tens of ms;
  // without it (no `npm run lists` yet) the lists are parsed from text, which takes seconds on the first start.
  try {
    if (!blocker.load(join(__dirname, 'lists'), data.path('blocker.bin'))) console.warn('blocker: no lists found, run `npm run lists`')
  } catch (e) { console.error('blocker:', e) }
  T('blocker')
  ext = new Extensions(ses, win, data.dir, {
    createTab: (url, active) => tabs.ensureView(tabs.create(url, active)),
    selectTab: (wc) => tabs.activateByWc(wc),
    removeTab: (wc) => tabs.closeByWc(wc),
  })
  void ext.load().then(() => { loadBlocks(); sendConfig() }).catch((e) => console.error('extensions:', e)) // each extension with a button becomes an item of its own
  T('blocker+ext')

  tabs = new TabManager({
    win, ui,
    sessionFor: (priv, spaceId) => {
      if (priv) return privSes
      const sp = ws.spaces.find((s) => s.id === spaceId)
      if (sp?.isolated) return configureSession(session.fromPartition(`persist:space-${sp.id}`), false)
      return ses
    },
    spaceId: () => ws.spaces[0]!.id,
    onClosed: (title) => send('toast', { id: 'closed', text: title ? `Geschlossen: ${title}` : 'Tab geschlossen', done: true, ok: false, undo: true }),
    onPrivateEmpty: () => { void privSes.clearStorageData(); void privSes.clearCache() },
    blockedCount: (id) => blocker.blocked(id),
    onMainNavigation: (id) => blocker.reset(id),
    onPageReady: applySiteRules,
    onFavicon: (wc, urls, priv) => { if (!priv) { const h = hostOf(wc.getURL()); if (h) void favicons.fetchFor(h, urls, wc.session) } },
    onViewCreated: (wc) => { wc.setWebRTCIPHandlingPolicy(webRtcPolicy()); ext.api.addTab(wc, win as never) },
    onActivated: (wc) => { ext.api.selectTab(wc); denyPendingExcept(wc.id) },
    engine: () => ({ template: config.search.engine, httpsUpgrade: config.privacy.https_upgrade, keywords: config.keywords }),
    cleanLinks: () => config.privacy.clean_links,
    blockPopups: () => config.privacy.block_popups,
    mailTemplate: () => config.search.mail,
    closeAfterHours: () => config.tabs.close_after_hours,
    autoPip: () => config.tabs.auto_pip,
    mouseGestures: () => config.tabs.mouse_gestures,
    onOpenCommand: () => setScreen('command', ''),
    onContextHighlight: (wc, text) => {
      const res = addHighlight(notes, wc.getURL(), text, Date.now())
      if (!res) return
      notes = res.store
      saveNotes()
      void wc.executeJavaScript(applyHighlightsScript([res.highlight.text]), true).catch(() => {})
      toast({ id: 'hl' + Date.now(), text: 'Textstelle markiert', done: true, ok: false })
    },
    onPopupBlocked: () => toast({ id: 'popup', text: 'Pop-up blockiert', done: true, ok: false }),
    onExternal: (url) => askExternal(url),
    readLater: (url, title) => addToReadLater(url, title),
    runAction: (a) => { if (a in ACTIONS) run(a as ActionName) },
    runCommand: (id) => void runCommand(id),
    sleepAfterMinutes: () => config.tabs.sleep_after_minutes,
    keepAwakeFor: (url) => { const host = hostOf(url); return !!host && awakeHosts.some((h) => hostMatches(host, h)) },
    maxAwake: () => config.tabs.max_awake,
    onChange: pushTabs,
    onFind: (f) => { find = { ...find, ...f }; send('find', find) },
    onVisit: (url, title) => { if (noHistoryHosts.some((h) => hostMatches(hostOf(url), h))) return; const v = data.history.add(url, title, Date.now()); if (v) data.appendVisit(v) },
    onTitle: (url, title) => { if (noHistoryHosts.some((h) => hostMatches(hostOf(url), h))) return; data.history.setTitle(url, title); const v = data.history.get(url); if (v) data.appendVisit(v) },
    onKey: (input) => onKey(input),
    onFullscreen: (on) => { win.setFullScreen(on); ui.setVisible(!on); tabs.setFullscreen(on) },
    isBookmarked: (u) => data.bookmarks.has(u),
    settingsOpen: () => screen === 'settings' || screen === 'layout', // both replace the page
  })
  api = makeApi()
  applyApi()

  layoutUi()
  uiWc.loadFile(join(__dirname, 'ui', 'index.html'))
  T('ui-load-start')
  uiWc.once('did-finish-load', () => T('ui-loaded'))
  uiWc.once('did-finish-load', () => {
    uiWc.setZoomFactor(config.appearance.ui_scale / 100)
    sendConfig()
    send('window', windowState())
    pushTabs()
    pushProfiles()
    applyShellCss()
    send('sync', sync.status())
  })

  // Restore: only the active tab gets a renderer, every other tab starts asleep.
  const saved = config.tabs.restore_session ? state.tabs ?? [] : []
  if (saved.length) {
    tabs.restoreGroups(state.groups, ws.spaces.map((s) => s.id))
    const ids = saved.map((t) => {
      const space = ws.spaces.some((s) => s.id === t.spaceId) ? t.spaceId! : ws.spaces[0]!.id
      return tabs.createSleeping(t.url, t.title, space, ws.pins.some((p) => p.id === t.pinId) ? t.pinId : undefined, typeof t.lastActive === 'number' ? t.lastActive : undefined, t.customTitle, t.groupId)
    })
    tabs.reconcile(ws.spaces.map((s) => s.id), ws.pins.map((p) => p.id)) // drops groups that lost their tabs
    tabs.activate(ids[Math.min(state.active ?? 0, ids.length - 1)]!)
  } else if (config.tabs.home) {
    tabs.create(config.tabs.home, true)
  } // otherwise no tab at all: the start page shows and "Neuer Tab" is the highlighted entry
  const args = urlsFromArgv(process.argv.slice(app.isPackaged ? 1 : 2), existsSync)
  for (const a of args) tabs.create(a, true)
  T('tabs-created')
  scheduleUpdateChecks()
  tabs.currentWc()?.once('did-finish-load', () => T('page-loaded'))

  win.show()
  if (process.env.GUS_TEST_PORT) win.setAlwaysOnTop(true, 'screen-saver') // test runs: keeps other windows out of screen grabs
  // Test hook only exists when the debug port env is set: faster scan and a clock skew, so sleeping is testable without waiting 20 minutes.
  const test = !!process.env.GUS_TEST_PORT
  const skew = test ? Number(process.env.GUS_TEST_SKEW_MIN ?? 0) * 60_000 : 0
  setInterval(() => { tabs.sleepIdle(Date.now() + skew); tabs.closeIdle(Date.now() + skew) }, test ? 500 : 60_000).unref()
  nativeTheme.on('updated', () => { paintCaption(); sendConfig() })
  win.on('close', () => data.flush('session.json', saveSession))
}

app.on('second-instance', (_e, argv) => {
  if (win.isMinimized()) win.restore()
  win.focus()
  for (const a of urlsFromArgv(argv.slice(1), existsSync)) tabs.create(a, true)
})
app.on('window-all-closed', () => app.quit())
app.on('will-quit', () => { globalShortcut.unregisterAll(); saveStats(); void api?.stop(); vpn?.stop() })

// HTTP login prompts (basic auth). One window per server and realm, however many requests ask at once.
const pendingAuth = new Map<string, Promise<{ username: string; password: string } | null>>()
app.on('login', (e, _wc, details, info, cb) => {
  e.preventDefault()
  const key = `${info.isProxy ? 'proxy' : 'web'}|${info.host}:${info.port}|${info.realm}`
  let p = pendingAuth.get(key)
  if (!p) {
    p = askCredentials(win, info.isProxy ? `${info.host}:${info.port}` : info.host, info.realm, info.isProxy, /^https:/i.test(details.url)).finally(() => pendingAuth.delete(key))
    pendingAuth.set(key, p)
  }
  void p.then((r) => (r ? cb(r.username, r.password) : cb()))
})

// "Delete cookies when closing": runs once, then the quit goes on. Off unless privacy.clear_on_exit is set.
let clearedOnExit = false
app.on('before-quit', (e) => {
  if (clearedOnExit || relaunching || process.env.GUS_TEST_PORT || !config?.privacy.clear_on_exit) return
  e.preventDefault()
  clearedOnExit = true
  const sessions = [...configuredSessions].filter((s) => s !== privSes)
  void Promise.all(sessions.map((s) => s.clearStorageData({ storages: ['cookies'] }).catch(() => {}))).finally(() => app.quit())
})

// Widevine (Netflix, Spotify, Disney+): only the castlabs build of Electron has the Component Updater that installs the CDM, and only it exports `components`.
// On stock Electron there is nothing to wait for. See docs/18-weiteres.md for how to switch the engine.
type Components = { whenReady: () => Promise<void> }
const widevine = (): Components | undefined => (electron as unknown as { components?: Components }).components
app.whenReady().then(async () => {
  try { await widevine()?.whenReady() } catch (e) { console.error('widevine: not available:', e instanceof Error ? e.message : e) }
  T('ready')
  data = new Data(app.getPath('userData'))
  if (!data.has('config.toml')) data.write('config.toml', readFileSync(join(__dirname, 'defaults', 'config.toml'), 'utf8'))
  try { hidden = JSON.parse(data.read('hidden.json') ?? '{}') as HiddenRules } catch { hidden = {} }
  try {
    const l: unknown = JSON.parse(data.read('downloads.json') ?? '[]')
    downloads = Array.isArray(l) ? l.filter((x): x is Download => !!x && typeof x.name === 'string' && typeof x.path === 'string' && typeof x.ts === 'number').slice(0, 200) : []
  } catch { downloads = [] }
  try { const d: unknown = JSON.parse(data.read('dusk.json') ?? '[]'); dusk = Array.isArray(d) ? d.filter((x): x is string => typeof x === 'string') : [] } catch { dusk = [] }
  try { const j: unknown = JSON.parse(data.read('jsoff.json') ?? '[]'); jsOffHosts = Array.isArray(j) ? j.filter((x): x is string => typeof x === 'string') : [] } catch { jsOffHosts = [] }
  try {
    const z: unknown = JSON.parse(data.read('sitezoom.json') ?? '{}')
    siteZoom = z && typeof z === 'object' && !Array.isArray(z) ? Object.fromEntries(Object.entries(z as Record<string, unknown>).filter(([host, value]) => /^[a-z0-9.-]+$/i.test(host) && Number.isInteger(value) && (value as number) >= 50 && (value as number) <= 300)) as Record<string, number> : {}
  } catch { siteZoom = {} }
  try { const a: unknown = JSON.parse(data.read('awake.json') ?? '[]'); awakeHosts = Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string' && /^[a-z0-9.-]+$/i.test(x)).slice(-500) : [] } catch { awakeHosts = [] }
  try { const a: unknown = JSON.parse(data.read('nohistory.json') ?? '[]'); noHistoryHosts = Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string' && /^[a-z0-9.-]+$/i.test(x)).slice(-500) : [] } catch { noHistoryHosts = [] }
  try { notes = parseNotes(JSON.parse(data.read('annotations.json') ?? 'null')) } catch { notes = emptyNotes() }
  try { snapshots = parseSnapshots(JSON.parse(data.read('snapshots.json') ?? '[]')) } catch { snapshots = [] }
  try { readLater = parseReadLater(JSON.parse(data.read('readlater.json') ?? '[]')) } catch { readLater = [] }
  try { perms = JSON.parse(data.read('permissions.json') ?? '{}') as Remembered } catch { perms = {} }
  favicons = new Favicons(data.dir, (host) => send('favicon', host))
  try { ws = parseWorkspace(JSON.parse(data.read('workspace.json') ?? 'null')) } catch { ws = emptyWorkspace() }
  loadBlocks()
  // A process cannot start from inside the asar archive; electron-builder unpacks dist/tor next to it.
  vpn = new Vpn(join(__dirname, 'tor').replace(/app\.asar([\\/])/, 'app.asar.unpacked$1'), data.path('vpn'), () => { applyProxy(); sendConfig() })
  vpn.rebound = applyProxy
  applyConfigText(data.read('config.toml') ?? '')
  // Reload when the file changes on disk. Our own writes arrive with identical text and are skipped.
  let t: NodeJS.Timeout | undefined
  // Only the files we care about are watched. A recursive watch on the profile would wake us for every cache and cookie write Chromium makes.
  const onFile = (n: string) => {
    if (n !== 'config.toml' && n !== 'custom.css' && !n.startsWith('themes') && !n.startsWith('blocks')) return
    clearTimeout(t)
    t = setTimeout(() => {
      if (n.startsWith('blocks')) { loadBlocks(); sendConfig() }
      const text = data.read('config.toml')
      if (text !== null && text !== configText) applyConfigText(text)
      else applyShellCss()
    }, 150)
  }
  const watchedDirs = new Set<string>()
  const watchSub = (sub: string) => {
    if (watchedDirs.has(sub) || !existsSync(data.path(sub))) return
    watchedDirs.add(sub)
    try { watch(data.path(sub), (_ev, f) => onFile(`${sub}/${f ?? ''}`)).on('error', () => watchedDirs.delete(sub)) } catch { watchedDirs.delete(sub) }
  }
  watch(data.dir, (_ev, name) => { const n = String(name); if (n === 'themes' || n === 'blocks') watchSub(n); onFile(n) }).on('error', () => {})
  watchSub('themes'); watchSub('blocks')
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
  T('data')
  registerIpc()
  createWindow()
  T('window-done')
  sync.schedule()
  if (sync.status().enabled) setTimeout(() => void sync.now(), 3000).unref()
})
