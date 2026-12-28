// Gusearch main process: window, UI view, config, shortcuts, IPC. Phase 1.
import { canOpen } from '../core/openable.ts'
import { notesMenu } from './notesmenu.ts'
import * as electron from 'electron'
import { net, webFrameMain } from 'electron'
import { displayUrl, isOwnPage, NOTE_PAGE, noteIdOf, noteUrl, resolveInput, SETTINGS_URL } from '../core/address.ts'
import { makeNotePage } from './notepage.ts'
import { asPng, fileBytes, pdfAddText, pdfBlankPages, pdfPageImage, pdfPrint, pdfRenderAll, pdfSetDark, pdfTextReady, pictureActions, showImageView, showPdfView } from './pdfview.ts'
import { readPicture } from './ocr.ts'
import { addSource, parseSources, sourceOf, type Source } from '../core/sources.ts'
import type { Action } from '../imgview/view.ts'
import { app, powerMonitor, screen as displays, clipboard, ClipboardItem, BaseWindow, Menu, dialog, nativeImage, WebContentsView, globalShortcut, ipcMain, nativeTheme, session, shell, protocol, webContents, systemPreferences, type WebContents } from 'electron'
import { appendFileSync, watch, readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync, copyFileSync, rmSync, renameSync, statSync } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { tokenFrom } from '../core/apiauth.ts'
import { parseStartLinks, type StartLink } from '../core/start.ts'
import { ApiServer } from './api.ts'
import { PhoneServer } from './phone.ts'
import { pickLanHost } from '../core/phone.ts'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { hasKey, loadConfig, migrateDefaults, restoreTabsByDefault, patchToml, withLanguage, type Config, type Issue } from '../core/config.ts'
import { ACTIONS, type ActionName } from '../core/actions.ts'
import { PRESETS, isHex, nearestPreset } from '../core/color.ts'
import { msToNextMinute, scheduleDark } from '../core/schedule.ts'
import { matches, parseAccel, toElectronAccel, type Accel } from '../core/keys.ts'
import { proxyConfig, hostResolver } from '../core/proxy.ts'
import { effectiveProxy, VPN_COUNTRIES, VPN_OFF } from '../core/vpn.ts'
import { Vpn } from './vpn.ts'
import { SCROLLBAR_CSS } from '../core/scrollbar.ts'
import { paintToast, restackToast, CARD_SLOTS, type ToastPaint } from './toastview.ts'
import { HomeCard } from './homecard.ts'
import { frameCorners, fullscreenCorners, placeCorners, restackCorners } from './corners.ts'
import { translate } from '../ui/i18n.ts'
import { DUSK_CSS, PDF_VIEWER, duskOn, pdfDarkScript, toggleDusk } from '../core/dusk.ts'
import { bookmarksToHtml, historyToJson } from '../core/exporter.ts'
import { qrSvg } from '../core/qr.ts'
import { addAnchored, addQuote, anchorLabel, cleanArea, openTasks, stampPrint, tickTask, cleanNote, emptyNotes, imageLine, imagesOf, newNoteId, normalizePageKey, noteFileName, noteMarkdown, noteTitle, pageNotes, parseNotes, plainLines, putNote, setFolder, reconcile, removeNote, type NotesStore } from '../core/notes.ts'
import { createSnapshot, parseSnapshots, type Snapshot } from '../core/snapshots.ts'
import { suggest } from '../core/suggest.ts'
import { ALIASES } from '../core/actions.ts'
import { jumpTasks, launchOptions, urlsFromArgv } from '../core/launch.ts'
import { classifyScheme, schemeName } from '../core/protocols.ts'
import { archiveUrl, incrementUrl, parentUrl, rootUrl, translatedPageUrl, wrapUrl } from '../core/urltools.ts'
import { closedItems, laterItems } from '../core/shelf.ts'
import { planTidy, tidyText, tidyTotal } from '../core/tidy.ts'
import { collected, collectedMarkdown, searchCollected, type CollectedRow } from '../core/collected.ts'
import { cleanUrl } from '../core/cleanlink.ts'
import { addSnooze, dueAt, dueLabel, parseSnoozed, SNOOZE_LABELS, takeDue, type Snoozed, type SnoozeWhen } from '../core/snooze.ts'
import { addTime, dayKey, formatSpan, parseUsage, todayLine, topHosts, totalOf, type Usage } from '../core/usage.ts'
import { windowTitle } from '../core/wintitle.ts'
import { addRead, parseReadLater, removeRead, type ReadItem } from '../core/readlater.ts'
import { forecastUrl, geoUrl, parseForecast, parseGeo, type Weather, type WidgetData, type WidgetRow } from '../core/widgets.ts'
import { ALL_COMMANDS } from '../core/commands.ts'
import { askCredentials, askText, formLook, setupHeaders, setupScreenShare } from './webguard.ts'
import { shapeVars } from '../core/looks.ts'
import { Data } from './data.ts'
import { TabManager, type TabHost } from './tabs.ts'
import { askBox, askPicked, installMenus, menuPicked } from './menus.ts'
import { allowVisit, breath, digest, faded, forgetGone, forgetOld, goneList, heldList, loadCalm, offerDue, onPage, perfSnapshot, saveCalm, unused, used } from './calm.ts'
import { intentOf } from '../core/calm.ts'
import { cancelDownload, setupDownloads, targetDir, togglePause, uniquePath, type Download, runningDownloads } from './downloads.ts'
import { Extensions } from './extensions.ts'
import { storeExtension } from '../core/extid.ts'
import { fitRect, revealNext, roundRect, WINDOW_RADIUS } from '../core/geometry.ts'
import { parseSites, siteHost } from '../core/certs.ts'
import { Blocker } from './blocker.ts'
import { BraveBlocker, braveLiveName } from './brave.ts'
import { CLAUDE_ID, claudePreloads, setupClaude } from './claude.ts'
import { SyncService } from './sync.ts'
import { keepEdits } from '../core/merge.ts'
import { isSynced, readParts, writeParts, type FileHost } from './syncfiles.ts'
import { applySettings, hasSettings, readSettings, type SyncGroup } from '../core/syncsettings.ts'
import { Favicons } from './favicons.ts'
import { packLook, unpackLook } from '../core/lookpack.ts'
import { Updater } from './updater.ts'
import { runRepair, scanRepair, installedLauncher, type RepairContext } from './repair.ts'
import { ensureShortcutIcon, refreshShellIcons, shortcutsIconPath, writeShortcuts } from './shortcuts.ts'
import { isRepairId } from '../core/repair.ts'
import { buildRequest, parseReply } from '../core/summarize.ts'
import { isBlocked, parseHosts, remainingText } from '../core/focus.ts'
import { hintLabels } from '../core/hints.ts'
import { EXTRACT_TEXT, linkHintsScript, OPENSEARCH, PICKER, READER, PIP, READ_ALOUD, REGION, markAtScript, markPassagesScript, markTopsScript, scrollPassageScript, SELECTION_CONTEXT, unmarkScript, markAreasScript, seekScript, VIDEO_TIME } from './pagescripts.ts'
import { apiCommands, canRunViaApi } from '../core/apicommands.ts'
import { gestureTarget } from '../core/gestures.ts'
import { suggestKey, templateFromOpenSearch, withBuiltinKeywords } from '../core/keywords.ts'
import { findCommands } from '../core/commands.ts'
import { parseBlock, parsePlacement, placeBlock, SLOTS, TEMPLATE, validId, type Block, type Placement } from '../core/blocks.ts'
import { PARTS, allowedIn, partById } from '../core/layout.ts'
import { addHidden, cssFor, resetHidden, validSelector, type HiddenRules } from '../core/hide.ts'
import { ASKABLE, decide, forget, forgetOrigin, originOf, remember, type Remembered } from '../core/permissions.ts'
import { parseBookmarks, mergeBookmarks, type Found } from '../core/importer.ts'
import { setFolderLook, cleanFolder, folderPaths, folderPins, freeFolderName, importPins, moveFolder, placePin, removeFolder, renameFolder, type PinPlace } from '../core/pins.ts'
import { parseArcSidebar, applyArc, summarizeArcImport } from '../core/arcimport.ts'
import { findArcSidebar } from './arcfile.ts'
import { bump, parseStats, roll, type Stats } from '../core/stats.ts'
import * as browserImport from './browserimport.ts'
import { refreshLists } from './listupdate.ts'
import { parseCookies, toSetDetails, type Cookie } from '../core/cookiefile.ts'
import { openBridge, type Bridge } from './cookiebridge.ts'
import { applyStaged, readStorage, stageStorage, type StorageFiles } from './logins.ts'
import { hostMatches, rulesFor } from '../core/sites.ts'
import { addSplitPin, addPin, newPin, addSpace, emptyWorkspace, MAX_ESSENTIALS, neighbourSpace, parseWorkspace, removePin, cleanLook, removeSpace, renameSpace, setEssential, setPinUrl, setSpaceColor, setSpaceSearchEngine, setSpaceSleepAfter, toggleSpaceIsolation, type Workspace } from '../core/spaces.ts'
import { newerRelease, releaseApi } from '../core/update.ts'
import { defaultState, isGusearchDefault, parseUserChoice, PROGID, resetTrap } from '../core/defaultbrowser.ts'
import { drmService } from '../core/drm.ts'
import { signInUa } from '../core/signin.ts'
import { importPasswords, passwordMenu, setupPasswords } from './passwords.ts'
import { exemptHost, isExempt, MAX_EXEMPT, toggleExempt } from '../core/exempt.ts'
import { underPressure } from '../core/tabs.ts'
import { preconnectTarget } from '../core/preconnect.ts'
import { activeProfile, addProfile, DEFAULT_PROFILE_ID, emptyProfiles, parseProfiles, profileFromArgs, removeProfile, renameProfile, setProfileColor, validProfileId, type Profiles } from '../core/profiles.ts'
import { NOTE_INVOKE } from '../shared/types.ts'
import type { Suggestion, ApiInfo, BlockInfo, ConfigState, DefaultBrowserState, FindState, InvokeChannel, NotesPayload, PermissionPrompt, ProfileState, Screen, SiteInfoState, StartData, Toast, NoteRow, DragItem, DropTarget } from '../shared/types.ts'

// Only what the shell itself needs; the tokens live in ui/tokens.css. Duplicated here for the native caption buttons.
const CHROME = { light: { bg: '#F6F6F7', fg: '#1D1D1F' }, dark: { bg: '#1F1D1B', fg: '#EDE8E0' } }
const MIN_SIDE = 56

// Startup timing marks (ms since process start), written only when GUS_TRACE names a file. Used by the benchmark.
const T = (name: string): void => { if (process.env.GUS_TRACE) (require('node:fs') as typeof import('node:fs')).appendFileSync(process.env.GUS_TRACE, `${name} ${Math.round(performance.now())}\n`) }
T('main-eval')
app.commandLine.appendSwitch('lang', 'de') // error pages, spell check and form controls in German
app.setAppUserModelId('dev.gustaff.gusearch')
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
// Switches Chromium reads before it starts, so [api] and [tabs] are read straight from the file here. Changes apply after a restart.
let shareProcesses = true
try {
  const early = loadConfig(readFileSync(join(app.getPath('userData'), 'config.toml'), 'utf8'))
  if (!early.syntaxError) {
    shareProcesses = early.config.tabs.share_site_process
    if (!process.env.GUS_TEST_PORT && early.config.api.remote_debugging) app.commandLine.appendSwitch('remote-debugging-port', String(early.config.api.debug_port)) // off by default
    // The component updater (Widevine) starts on its own and its first check runs a few seconds later; switching it off
    // from JavaScript comes too late (measured: it fetched the 22 MB module even with `components.enabled = false`).
    // The switch is the only reliable way, but it also stops the CDM from being registered (measured: no key system),
    // so it is used exactly when DRM is switched off — i.e. when no streaming should work anyway.
    if (!early.config.privacy.drm) app.commandLine.appendSwitch('disable-component-update')
  }
} catch { /* first start: no file yet */ }
// Tabs of one website share one renderer process: about 14 MB less for each further tab of a site (measured, docs/16). The site stays isolated from other sites.
if (shareProcesses && !process.env.GUS_SEPARATE_PROCESSES) app.commandLine.appendSwitch('process-per-site')

// A second start only hands its command line to the running one (event second-instance) and ends at once: quit() would let the
// rest of this start run on, and a window showed for a moment. Tests run side by side, so only one of them asks for the lock.
const primary = (!!process.env.GUS_TEST_PORT && !process.env.GUS_TEST_LOCK) || app.requestSingleInstanceLock()
if (!primary) app.exit(0)

let win: BaseWindow
let ui: WebContentsView
let libWin: BaseWindow | undefined // the library: its own window while the layout is being arranged
let libView: WebContentsView | undefined
let peekWin: BaseWindow | undefined // flüchtiges Vorschaufenster für Links (Peek)
let tabs: TabManager
let ext: Extensions
let claude: ReturnType<typeof setupClaude>
// Off unless switched on in the settings: without a click the browser asks Google for nothing.
const autoUpdateExtensions = (): boolean => { try { return (JSON.parse(data.read('extensions.json') ?? '{}') as { autoUpdate?: unknown }).autoUpdate === true } catch { return false } }
let blocker: Blocker
let sync: SyncService
let favicons: Favicons
let hidden: HiddenRules = {}
let dusk: string[] = [] // hosts whose pages are forced dark
let jsOffHosts: string[] = [] // hosts with JS disabled via site inspector
let siteZoom: Record<string, number> = {} // exact host -> zoom percent, selected in the site inspector
let awakeHosts: string[] = [] // hosts that must not be put to sleep
const certSession = new Set<string>() // bad certificate let through until the browser closes
const certUsed = new Set<string>() // hosts that really came with a bad one: never shown as secure
let noHistoryHosts: string[] = [] // hosts whose visits are not written to the history
let blockerOffHosts: string[] = [] // sites on which the blocker stands down (site inspector)
let notes: NotesStore = emptyNotes()
let noteTyping = false // the caret is in a note: its format shortcuts win over the browser's
let snapshots: Snapshot[] = []
const configuredSessions = new Set<Electron.Session>()
let appliedProxy = ''
let appliedVpn = ''
let vpn: Vpn | undefined
let launcherKey = ''
let perms: Remembered = {}
let readLater: ReadItem[] = []
let snoozed: Snoozed[] = []
let usage: Usage = {}
let usageDirty = false
let usageTimer: ReturnType<typeof setInterval> | undefined
let lastExternal = '' // test runs only: the last link that asked to open another app
let findCase = false // the find bar's "Aa" button, for next and previous as well
const pendingPerms = new Map<number, { cb: (ok: boolean) => void; wcId: number; origin: string; perm: string; priv: boolean; shell?: Shell }>()
let permSeq = 0
let ws: Workspace = emptyWorkspace()
let privSes: Electron.Session
let data: Data
let screen: Screen = 'browse'
let capturing = false
let find: FindState = { open: false, active: 0, total: 0 }

// ───── windows ─────
// Everything below talks about "the window": win, ui, tabs, screen, find. With a second window these point at the one that
// is meant: the focused one, or the one an event, a key or a message came from.
type Shell = { win: BaseWindow; ui: WebContentsView; tabs: TabManager; home: HomeCard; screen: Screen; find: FindState; cssKey?: string; title: string; priv?: boolean }
const shells: Shell[] = []
let here: Shell | undefined // the window `win`, `ui`, `tabs` belong to right now
let focused: Shell | undefined
let depth = 0
let quitting = false

function use(s: Shell): void {
  if (s === here) return
  if (here) Object.assign(here, { screen, find, cssKey: shellCssKey, title: lastWindowTitle })
  here = s
  ;({ win, ui, tabs, screen, find } = s)
  shellCssKey = s.cssKey
  lastWindowTitle = s.title
}

// Runs `fn` for one window and comes back. After an await the focused window counts again, which is where the user is.
function within<T>(s: Shell, fn: () => T): T {
  const prev = here
  depth++
  use(s)
  try { return fn() } finally {
    depth--
    const back = depth ? prev : focused
    if (back && shells.includes(back)) use(back)
  }
}

function everyShell(fn: () => void): void {
  if (!shells.length) fn()
  else for (const s of [...shells]) within(s, fn)
}
const shellOf = (wc: Electron.WebContents): Shell | undefined => shells.find((s) => s.ui.webContents === wc || s.tabs.owns(wc))
// The callbacks of a window's tabs run for that window, whichever one is in front.
const boundTo = (s: Shell, h: TabHost): TabHost => Object.fromEntries(Object.entries(h).map(([k, v]) =>
  [k, typeof v === 'function' ? (...a: unknown[]) => within(s, () => (v as (...x: unknown[]) => unknown)(...a)) : v])) as TabHost

// ───── config ─────
let configText = ''
let config: Config
let issues: Issue[] = []
let accels: [ActionName, Accel][] = []
let configInitialized = false
const configPath = () => data.path('config.toml')

function applyConfigText(text: string): void {
  const r = loadConfig(text)
  const firstLoad = !configInitialized
  configText = text
  issues = r.issues
  if (!r.syntaxError || firstLoad) {
    config = r.config
    configInitialized = true
    config.keywords = withBuiltinKeywords(config.keywords, config.search.builtin_keywords)
    accels = (Object.keys(ACTIONS) as ActionName[]).flatMap((a) => { const p = parseAccel(config.keys[a]); return p ? [[a, p] as [ActionName, Accel]] : [] })
    syncUsageTimer()
    applyTheme()
    formLook.accent = isHex(config.appearance.accent) ? config.appearance.accent : PRESETS[config.appearance.accent] ?? PRESETS.orange!
    formLook.round = shapeVars(config.appearance.tab_radius).round
    if (app.isReady()) paintPdfs()
    syncAdblock()
    applyShield()
    applyVpn()
    applyProxy()
    if (app.isReady()) app.configureHostResolver(hostResolver(config.privacy.secure_dns))
    applyLauncher()
    applySpellcheck()
    syncShortcutIcon()
    if (app.isReady()) loadWidevine() // only now is `config` known; a switch flipped in the settings also takes effect without a restart
    applyApi()
    everyShell(() => {
      applyIcon()
      liveWc(ui)?.setZoomFactor(config.appearance.ui_scale / 100) // scales the whole shell; the UI reports the page rect back in real pixels
      tabs?.applyAutoTranslation()
      here?.home?.sync(false) // another address, or none any more
    })
  }
  everyShell(paintCaption)
  sendConfig()
  applyShellCss()
  sync?.schedule()
  sync?.configChanged()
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
// The stable launcher has no icon resource of its own, so the shortcuts carry the colour icon from the local
// folder. Written once per colour; the shortcuts keep the same path and only its content changes.
let shortcutIconVariant = ''
function syncShortcutIcon(): void {
  if (!app.isPackaged || process.platform !== 'win32' || process.env.GUS_TEST_PORT) return // tests leave the person's shortcuts alone
  const local = process.env.LOCALAPPDATA
  const variant = iconVariant()
  if (!local || shortcutIconVariant === variant) return
  const localRoot = join(local, 'Gusearch')
  const result = ensureShortcutIcon(localRoot, join(__dirname, 'icons', `gusearch-${variant}.ico`))
  if (result === 'missing') return
  shortcutIconVariant = variant
  if (result !== 'written') return
  // Updating from a build without the icon file leaves the shortcuts pointing at the launcher. Rewrite the
  // ones that exist to the file that now does; after the window stands, so the start stays quick.
  const launcher = installedLauncher()
  if (launcher) setTimeout(() => writeShortcuts(launcher, dirname(launcher), shortcutsIconPath(localRoot), true, true), 0)
  else refreshShellIcons()
}
function applyIcon(): void {
  if (!win || win.isDestroyed()) return
  const img = nativeImage.createFromPath(join(__dirname, 'icons', `gusearch-${iconVariant()}.png`))
  if (!img.isEmpty()) win.setIcon(img)
  syncShortcutIcon()
}

// What the repair panel in Settings > Über may inspect and fix: only what Gusearch itself owns on Windows.
const repairContext = (): RepairContext => ({
  localRoot: process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Gusearch') : null,
  userData: app.getPath('userData'),
  packaged: app.isPackaged,
  iconVariant,
  refreshIcon: () => everyShell(() => applyIcon()),
})

// The blocker is Brave's engine (`npm run brave`); a checkout without it falls back to the Ghostery one in blocker.ts.
const braveDir = join(__dirname, 'brave').replace('app.asar', 'app.asar.unpacked') // a native module must be a real file
let braveActive = false
const blocking = (): boolean => config.privacy.blocker || config.privacy.tracker_blocker
/** Hands the two shield switches to the blocker. Per-site exceptions are asked for with every request. */
function syncAdblock(): void {
  blocker?.setEnabled(blocking()) // no blocker yet: the config is read at start, createWindow calls this again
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
  for (const wc of webContents.getAllWebContents()) { try { wc.setWebRTCIPHandlingPolicy(webRtcPolicy()) } catch { /* destroyed */ } }
}

// Fingerprint shield: a frame preload on every session while the switch is on. Pages already open pick it up on their next load.
// The seed is new each run, so the noise a site sees changes between runs and cannot be used to recognise a returning visitor.
const shieldSeed = randomBytes(4).readUInt32BE()
const shieldIds = new Map<Electron.Session, string>()
setupPasswords({ enabled: () => config.privacy.passwords, data: () => data, win: () => win, isPrivate: (s) => s === privSes, say: (text) => toast({ id: 'pw' + Date.now(), text, done: true, ok: false }) })
ipcMain.on('signin:ua', (e) => { e.returnValue = signInUa(e.senderFrame?.url ?? '', engineUa) })
const QUERY_PERMS: Record<string, string> = { notifications: 'notifications', geolocation: 'geolocation', camera: 'media', microphone: 'media' }
ipcMain.on('perm:undecided', (e, name) => { e.returnValue = decide(QUERY_PERMS[String(name)] ?? '', originOf(e.senderFrame?.url ?? ''), perms) === 'ask' })
// window.prompt(): Electron has none. The page waits (sendSync) until the answer is set here.
const promptCancels = new Map<number, { n: number; at: number }>() // a page that asks in a loop gets silence after two cancels
ipcMain.on('page:prompt', (e, message, value) => {
  const wc = e.sender, s = shellOf(wc), last = promptCancels.get(wc.id)
  const cancels = last && Date.now() - last.at < 10_000 ? last.n : 0
  if (!s || cancels >= 2 || within(s, () => tabs.currentWc()) !== wc) { e.returnValue = null; return } // only the tab in front may ask
  const t = (text: string) => translate(config.appearance.language, text)
  void askText(s.win, `${hostOf(e.senderFrame?.url ?? '')} ${t('fragt')}`, String(message).slice(0, 4000), String(value).slice(0, 4000), t('Abbrechen')).then((v) => {
    if (v === null) promptCancels.set(wc.id, { n: cancels + 1, at: Date.now() })
    else promptCancels.delete(wc.id)
    if (!wc.isDestroyed()) e.returnValue = v
  })
})
// Not on Google's sign-in: a disguised machine there ends in a CAPTCHA.
ipcMain.on('shield:seed', (e) => { e.returnValue = config.privacy.fingerprint_shield && !signInUa(e.senderFrame?.url ?? '', engineUa) ? shieldSeed : null })
function applyShield(): void {
  for (const s of configuredSessions) {
    const has = shieldIds.has(s)
    try {
      if (config.privacy.fingerprint_shield && !has) shieldIds.set(s, s.registerPreloadScript({ type: 'frame', filePath: join(__dirname, 'shield.js') }))
      else if (!config.privacy.fingerprint_shield && has) { s.unregisterPreloadScript(shieldIds.get(s)!); shieldIds.delete(s) }
    } catch (e) { console.warn('shield:', e) }
  }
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
  absentUnpinned = unpinned.filter((x) => !(ext?.list() ?? []).some((e) => e.enabled && `ext-${e.id}` === x))
  const out: typeof blockList = []
  for (const p of PARTS) { // the shell's own controls come first, so no file can shadow them
    const q = place[p.id]
    const ok = !!q && p.slots.includes(q.slot)
    out.push({ id: p.id, name: p.name, description: p.description, slot: ok ? q.slot : p.slot, order: ok ? q.order : p.order, type: 'part', label: p.name, category: 'Oberfläche', icon: '', url: '', command: '', css: '', builtin: true, enabled: !!p.locked || (!hidden.includes(p.id) && (!p.off || !!q)) })
  }
  // Every installed extension with a toolbar button is an item of its own: pinned = shown in a bar, like a pin in Chrome.
  ;(ext?.list() ?? []).filter((e) => e.action && e.enabled).forEach((e, i) => {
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
let absentUnpinned: string[] = []
const unpinnedExts = () => [...absentUnpinned, ...blockList.filter((b) => b.type === 'extension' && !b.enabled).map((b) => b.id)]
const saveBlocks = (enabled: string[], hidden: string[], place: Placement = placement, unpinned: string[] = unpinnedExts()) => data.write('blocks.json', JSON.stringify({ enabled, hidden, unpinned, placement: place }))

type GlassStyle = 'solid' | 'aero' | 'mica' | 'acrylic'
const effectiveGlassStyle = (): GlassStyle => {
  const style = config?.appearance.style ?? 'solid'
  return style === 'glass' ? 'acrylic' : style === 'solid' ? 'solid' : style
}
// Native materials are available on Windows and macOS. Aero uses the acrylic/DWM fallback
// plus CSS highlights and blur, while Mica and Acrylic map to the matching system material.
const glassOn = (): boolean => effectiveGlassStyle() !== 'solid' && (process.platform === 'win32' || process.platform === 'darwin')
const configState = (): ConfigState => ({ config, issues, text: configText, path: configPath(), dark: nativeTheme.shouldUseDarkColors, platform: process.platform, blocks: blockList.map(({ css: _css, ...b }) => b), glass: glassOn(), glassStyle: effectiveGlassStyle(), vpn: vpn?.state ?? VPN_OFF })

function applyNativeGlass(target: Electron.BaseWindow): void {
  if (!target || target.isDestroyed()) return
  const c = nativeTheme.shouldUseDarkColors ? CHROME.dark : CHROME.light
  const style = effectiveGlassStyle()
  const glass = style !== 'solid' && (process.platform === 'win32' || process.platform === 'darwin')
  target.setBackgroundColor(glass ? '#00000000' : c.bg)
  try {
    if (process.platform === 'win32') {
      const material = style === 'mica' ? 'mica' : style === 'aero' || style === 'acrylic' ? 'acrylic' : 'none'
      target.setBackgroundMaterial(glass ? material : 'none')
    } else if (process.platform === 'darwin') {
      target.setVibrancy(glass ? (style === 'mica' ? 'sidebar' : 'under-window') : null)
    }
  } catch (e) { console.warn('native glass:', e) }
}
// A note tab's page takes the accent of its space, as the shell around it does.
function configForNote(state: ConfigState): ConfigState {
  const color = ws.spaces.find((s) => s.id === tabs.currentSpace(ws.spaces[0]!.id))?.color
  return color ? { ...state, config: { ...state.config, appearance: { ...state.config.appearance, accent: color } } } : state
}
function toNotePages(channel: 'config' | 'notes-changed'): void {
  for (const s of shells) within(s, () => {
    const payload = channel === 'config' ? configForNote(configState()) : undefined
    for (const wc of tabs.noteViews()) wc.send(channel, payload)
  })
}
function sendConfig(): void {
  const state = configState()
  send('config', state)
  toNotePages('config')
  trackNear()
}

const profileState = (): ProfileState => ({ active: activeProfile(profiles), list: profiles.list, defaultId: DEFAULT_PROFILE_ID })
const pushProfiles = (): void => { send('profile', profileState()) }

function paintCaption(): void {
  if (!win || win.isDestroyed()) return
  applyNativeGlass(win)
  // No native caption overlay on Windows and Linux: the shell draws its own window buttons from the theme tokens. macOS keeps its traffic lights.
}
// Hover is not delivered over the shell's drag areas on Windows, so "the pointer is at the top edge" is read from the system cursor.
// A hidden sidebar comes out while the pointer is at its edge. The page lies on top of our UI, so only main can see the pointer.
const hiddenSides = new WeakMap<Electron.WebContents, { side: 'left' | 'right' | 'top' | null; open: boolean }>()
let revealTimer: ReturnType<typeof setInterval> | undefined
function watchHiddenSide(wc: Electron.WebContents, side: unknown): void {
  const st = hiddenSides.get(wc) ?? { side: null, open: false }
  st.side = side === 'left' || side === 'right' || side === 'top' ? side : null
  if (!st.side) st.open = false
  hiddenSides.set(wc, st)
  const wanted = shells.some((s) => !s.win.isDestroyed() && hiddenSides.get(s.ui.webContents)?.side)
  if (!wanted) { clearInterval(revealTimer); revealTimer = undefined; return }
  revealTimer ??= setInterval(() => {
    for (const s of shells) {
      if (s.win.isDestroyed()) continue
      const state = hiddenSides.get(s.ui.webContents)
      if (!state?.side) continue
      const size = state.side === 'top' ? 96 : (config.appearance.sidebar_width * config.appearance.ui_scale) / 100
      // Only a focused window can show its edge, and the cursor of the whole desktop is a system call: ask only then.
      const now = s.win.isFocused() ? revealNext(state.open, state.side, displays.getCursorScreenPoint(), s.win.getContentBounds(), size) : false
      if (now !== state.open) { state.open = now; s.ui.webContents.send('reveal', now) }
    }
  }, 120)
  revealTimer.unref()
}

// Enter below 40 px from the top, leave beyond 64 px: no flicker at the border. Only runs while the setting is on.
let nearTimer: ReturnType<typeof setTimeout> | undefined
let near = false
function trackNear(): void {
  const on = !!config && config.appearance.hide_controls
  if (!on) { if (nearTimer) { clearTimeout(nearTimer); nearTimer = undefined } if (near) { near = false; send('near', false) } return }
  if (nearTimer) return
  // 100 ms while the pointer is anywhere near the window's top edge, 400 ms while it is far away (a wake-up less often 70 % of the time).
  const poll = (): void => {
    let wait = 400
    if (win && !win.isDestroyed() && win.isVisible() && !win.isMinimized()) {
      const p = displays.getCursorScreenPoint()
      const b = win.getContentBounds()
      const inside = p.x >= b.x && p.x < b.x + b.width && p.y >= b.y - 2
      const dy = p.y - b.y
      const now = inside && (near ? dy < 64 : dy < 40)
      if (now !== near) { near = now; send('near', now) }
      if (p.x >= b.x - 40 && p.x < b.x + b.width + 40 && dy > -140 && dy < 200) wait = 100
    }
    nearTimer = setTimeout(poll, wait)
    nearTimer.unref()
  }
  nearTimer = setTimeout(poll, 100)
  nearTimer.unref()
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
function applyShellCss(): void { everyShell(paintShellCss) }
function paintShellCss(): void {
  if (!liveWc(ui)) return
  const read = (name: string) => { const t = data.read(name); return t && t.length < 200_000 ? t : '' }
  const theme = config.appearance.theme_css
  const blocksCss = blockList.filter((b) => b.enabled && b.css).map((b) => b.css.replaceAll('[data-block=""]', '')).join('\n')
  const css = [theme ? read(`themes/${theme}.css`) : '', blocksCss, read('custom.css')].filter(Boolean).join('\n')
  const old = shellCssKey
  shellCssKey = undefined
  if (old) void ui.webContents.removeInsertedCSS(old).catch(() => {})
  const own = here // the key belongs to this window, however long the insert takes
  if (css) void ui.webContents.insertCSS(css, { cssOrigin: 'author' }).then((k) => { if (!own || own === here) shellCssKey = k; else own.cssKey = k }).catch(() => {}) // insertCSS is not subject to the page CSP
}

// Set once as the app default, so popups and workers never announce Electron either. Google's sign-in is the one exception.
const engineUa = app.userAgentFallback
app.userAgentFallback = app.userAgentFallback.replace(/\sElectron\/\S+/, '').replace(/\sgusearch\/\S+/i, '')
const defaultUa = (): string => app.userAgentFallback

// The sign-in identity is set per request (webguard) and in the page (preload), never with wc.setUserAgent: doing that
// while Google redirects away after the password crashed the whole browser.

const jsBlocked = new WeakSet<Electron.WebContents>() // tabs whose scripts applySiteRules switched off through the debugger
function applySiteRules(wc: Electron.WebContents): void {
  const url = wc.getURL()
  const r = rulesFor(url, config.sites)
  wc.setUserAgent(r.ua ?? defaultUa())
  const host = hostOf(url)
  // A config.toml rule is intentional and therefore wins over the quick site setting.
  // Reset explicitly on every navigation: WebContents otherwise keeps the previous site's zoom.
  wc.setZoomFactor((r.zoom ?? (host ? siteZoom[host] : undefined) ?? 100) / 100)
  void wc.insertCSS(SCROLLBAR_CSS, { cssOrigin: 'user' }).catch(() => {})
  if (r.css) void wc.insertCSS(r.css).catch(() => {})
  if (r.dark || (host && duskOn(dusk, host))) void wc.insertCSS(DUSK_CSS).catch(() => {})
  const hide = host ? cssFor(hidden[host] ?? []) : ''
  if (hide) void wc.insertCSS(hide).catch(() => {})
  const jsOff = r.js === false || (!!host && jsOffHosts.some((h) => hostMatches(host, h)))
  try {
    if (jsOff) {
      if (!wc.debugger.isAttached()) wc.debugger.attach('1.3')
      void wc.debugger.sendCommand('Emulation.setScriptExecutionDisabled', { value: true }).catch(() => {})
      jsBlocked.add(wc)
    } else if (jsBlocked.delete(wc) && wc.debugger.isAttached()) { // any other debugger here is Claude's and stays
      void wc.debugger.sendCommand('Emulation.setScriptExecutionDisabled', { value: false }).catch(() => {})
      if (claude?.mark(wc.id) !== 'working') wc.debugger.detach()
    }
  } catch { /* debugger may already be attached (e.g. DevTools) */ }
  const jump = () => {
    if (!passageWanted || passageWanted.url !== normalizePageKey(url) || wc.isDestroyed()) return
    void goToNote(wc, passageWanted.id).then((found) => { if (found) passageWanted = null })
  }
  void markPage(wc, url).then(jump)
  setTimeout(() => { if (!wc.isDestroyed() && wc.getURL() === url) void markPage(wc, url).then(jump) }, 1500) // text that a script brings in later
}
// PDFs and pictures get our own view. true: the shell puts the notebook and the margin notes beside it right away.
async function showDocument(wc: Electron.WebContents): Promise<boolean> {
  const en = config.appearance.language === 'en'
  const url = wc.getURL()
  if (await showPdfView(wc, pdfDark(), en)) {
    void afterPdf(wc, url)
    return true
  }
  const picture = await showImageView(wc, nativeTheme.shouldUseDarkColors, en, process.platform === 'win32')
  if (!picture) return false
  setPrint(wc, url, picture.print)
  void pictureActions(wc, (a) => pictureAction(wc, a))
  void documentReady(wc, url)
  return false // the picture alone at first; the notebook comes when its menu is unfolded
}
async function afterPdf(wc: Electron.WebContents, url: string): Promise<void> {
  await pdfTextReady(wc)
  if (wc.isDestroyed() || wc.getURL() !== url) return
  const print = await pdfPrint(wc)
  if (typeof print === 'string') setPrint(wc, url, print)
  await documentReady(wc, url)
  // Scanned pages get the text that Windows reads in them, so passages can be marked there too.
  const blank = await pdfBlankPages(wc)
  let added = false
  for (const n of Array.isArray(blank) && process.platform === 'win32' ? blank.filter((x): x is number => Number.isInteger(x)).slice(0, 40) : []) {
    const image = await pdfPageImage(wc, n)
    if (wc.isDestroyed() || wc.getURL() !== url) return
    const read = typeof image === 'string' && image.startsWith('data:image/png;base64,') ? await readPicture(Buffer.from(image.slice(22), 'base64')) : null
    if (!read || wc.isDestroyed() || wc.getURL() !== url) continue
    await pdfAddText(wc, n, read.lines)
    added = true
  }
  if (added) await documentReady(wc, url)
}
async function documentReady(wc: Electron.WebContents, url: string): Promise<void> {
  if (wc.isDestroyed() || wc.getURL() !== url) return
  const print = printOf(wc, url)
  if (print) {
    const stamped = stampPrint(notes, url, print)
    if (stamped !== notes) { notes = stamped; saveNotes() }
    if (pageNotes(notes, url, print).length) { send('notes-changed'); pushTabs() }
  }
  await markPage(wc, url)
  if (passageWanted && passageWanted.url === normalizePageKey(url) && await goToNote(wc, passageWanted.id)) passageWanted = null
}
// The fingerprint of the document a tab shows: notes of another copy of it belong here too.
const prints = new WeakMap<Electron.WebContents, { url: string; print: string }>()
const setPrint = (wc: Electron.WebContents, url: string, print: string): void => { if (/^[a-z0-9]{16,64}$/i.test(print)) prints.set(wc, { url: normalizePageKey(url), print }) }
function printOf(wc: Electron.WebContents | null | undefined, url: string): string | undefined {
  const p = wc ? prints.get(wc) : undefined
  return p && p.url === normalizePageKey(url) ? p.print : undefined
}
const notesHere = (url: string, wc = tabs.currentWc()) => pageNotes(notes, url, printOf(wc, url))

let sources: Source[] = []
const rememberSource = (path: string, url: string, title: string): void => {
  if (noHistoryHosts.some((h) => hostMatches(hostOf(url), h))) return // a site without history leaves no trace here either
  const next = addSource(sources, path, url, title)
  if (next !== sources) { sources = next; data.write('sources.json', JSON.stringify(sources)) }
}
// Origins are addresses of visited pages: whatever clears history clears them too.
const forgetSources = (gone: (s: Source) => boolean): void => {
  const next = sources.filter((s) => !gone(s))
  if (next.length !== sources.length) { sources = next; data.write('sources.json', JSON.stringify(sources)) }
}
/** The page a local file came from, when it was downloaded or captured here. */
function sourceOfUrl(url: string): Source | undefined {
  if (!url.startsWith('file:')) return undefined
  try { return sourceOf(sources, fileURLToPath(url.split('#')[0]!)) } catch { return undefined }
}
function openSource(): void {
  const from = sourceOfUrl(tabs.current()?.url ?? '')
  if (from) tabs.create(from.url, true); else tell('Zu dieser Datei ist keine Herkunftsseite bekannt')
}

const pngOf = (dataUrl: string): Buffer | null => (dataUrl.startsWith('data:image/png;base64,') && dataUrl.length < 90_000_000 ? Buffer.from(dataUrl.slice(22), 'base64') : null)
const copyPicture = (png: Buffer): Promise<void> => clipboard.write([new ClipboardItem({ 'image/png': new Blob([new Uint8Array(png)], { type: 'image/png' }) })])

// What was asked for in the picture view.
async function pictureAction(wc: Electron.WebContents, a: Action): Promise<void> {
  if (a.type === 'menu') { tabs.setBeside(wc, a.open === true); return }
  const url = wc.getURL()
  const tab = tabs.current()
  const priv = !!tab?.priv
  const title = wc.getTitle()
  if (a.type === 'area') {
    const res = addAnchored(notes, url, title, { area: cleanArea(a.area), print: printOf(wc, url) }, Date.now(), priv)
    if (!res?.note.area) return
    notes = res.store
    saveNotes()
    await markPage(wc, url)
    send('notes', buildNotesPayload(res.note.id))
    return
  }
  const png = pngOf(String(a.data))
  if (!png) return
  if (a.type === 'copy') { await copyPicture(png).then(() => tell('Bild kopiert'), () => tell('Kopieren fehlgeschlagen')) }
  else if (a.type === 'save') {
    const stem = fileSafe(title.replace(/\.[a-z0-9]+$/i, '') || 'Bild')
    const file = uniquePath(targetDir(config.downloads.dir), `${stem} bearbeitet.png`)
    try { writeFileSync(file, png) } catch { tell('Bild nicht gespeichert: Der Download-Ordner ist nicht beschreibbar'); return }
    const from = sourceOfUrl(url) ?? { url, title }
    if (!priv) rememberSource(file, from.url, from.title)
    savedToast(file)
  } else if (a.type === 'ocr') await copyText(png)
  else if (a.type === 'note') notePicture(nativeImage.createFromBuffer(png), sourceOfUrl(url) ?? { url, title }, priv)
}
/** A picture becomes part of the plain note of the page it belongs to. */
function notePicture(img: Electron.NativeImage, from: { url: string; title: string }, priv: boolean): void {
  const name = storeImage(img)
  if (!name) { tell('Dieses Bild lässt sich nicht in eine Notiz legen'); return }
  appendToPageNote(from, imageLine(name), priv)
  tell('Bild liegt in der Notiz zur Seite')
}
function appendToPageNote(from: { url: string; title: string }, line: string, priv: boolean): void {
  const url = normalizePageKey(from.url)
  const prev = url ? notes.notes.find((n) => n.url === url && !n.quote && !n.area && n.time === undefined) : undefined
  const r = putNote(notes, { id: prev?.id ?? newNoteId(Date.now()), text: prev?.text ? `${prev.text}\n${line}` : line, ...(url ? { url, title: prev?.title ?? from.title } : {}), local: priv || undefined }, Date.now())
  notes = r.store
  saveNotes()
  send('notes-changed')
}
async function copyText(png: Buffer): Promise<void> {
  tell('Lese den Text im Bild …')
  const read = await readPicture(png)
  if (read?.text) copied(read.text, 'Text aus dem Bild kopiert')
  else tell(read ? 'Im Bild steht kein lesbarer Text' : 'Texterkennung von Windows ist nicht verfügbar')
}
// Right click on a picture in a page.
async function imageCommand(wc: Electron.WebContents, what: 'note' | 'ocr', src: string): Promise<void> {
  const url = wc.getURL()
  const tab = tabs.current()
  // only a page from this disk may point at a file on it: a web page must not get one read into a note or the clipboard
  const got = src.startsWith('file:') && !url.startsWith('file:') ? null : await fileBytes(wc, src)
  const png = got ? await asPng(wc, got) : null
  if (!png) { tell('Dieses Bild lässt sich nicht lesen'); return }
  if (what === 'ocr') await copyText(png)
  else notePicture(nativeImage.createFromBuffer(png), sourceOfUrl(url) ?? { url, title: tab?.title ?? '' }, !!tab?.priv)
}
function taskFromSelection(wc: Electron.WebContents, text: string): void {
  const cur = tabs.current()
  const line = text.replace(/\s+/g, ' ').trim().slice(0, 300)
  if (!line) return
  appendToPageNote({ url: wc.getURL(), title: cur?.title ?? '' }, `- [ ] ${line}`, !!cur?.priv)
  tell('Als Aufgabe gemerkt')
}
// The moment of a video becomes a note.
async function videoNote(wc: Electron.WebContents): Promise<void> {
  const cur = tabs.current()
  const url = wc.getURL()
  let time = -1
  for (const frame of wc.mainFrame.framesInSubtree) {
    time = Number(await frame.executeJavaScript(VIDEO_TIME).catch(() => -1))
    if (time >= 0) break
  }
  const res = time >= 0 ? addAnchored(notes, url, cur?.title ?? '', { time }, Date.now(), !!cur?.priv) : null
  if (!res) { tell('Hier läuft kein Video'); return }
  notes = res.store
  saveNotes()
  send('notes', buildNotesPayload(res.note.id))
}
/** To the passage, box or moment of a note. false: not there (yet). */
async function goToNote(wc: Electron.WebContents, id: string): Promise<boolean> {
  const n = notes.notes.find((x) => x.id === id)
  if (!n || wc.isDestroyed()) return false
  if (n.time === undefined) return !!await wc.executeJavaScript(scrollPassageScript(id), true).catch(() => false)
  for (const frame of wc.mainFrame.framesInSubtree) if (await frame.executeJavaScript(seekScript(n.time), true).catch(() => false)) return true
  return false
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
    secure: url.startsWith('https:') && !certUsed.has(siteHost(url)),
    local: host === 'localhost' || host === '127.0.0.1' || url.startsWith('file:'),
    blocked: wc ? blocker.blocked(wc.id) : 0,
    blockedHosts: wc ? blocker.top(wc.id) : [],
    hiddenElements: host ? hidden[host]?.length ?? 0 : 0,
    zoom: Math.round((wc?.getZoomFactor() ?? 1) * 100),
    dusk: r.dark || (!!host && duskOn(dusk, host)),
    blockerOff: !blocking(),
    blockerSiteOff: isExempt(url, blockerOffHosts),
    jsOff: r.js === false || (!!host && jsOffHosts.some((h) => hostMatches(host, h))),
    keepAwake: !!host && awakeHosts.some((h) => hostMatches(host, h)),
    noHistory: !!host && noHistoryHosts.some((h) => hostMatches(host, h)),
    permissions: Object.entries(grants).map(([perm, decision]) => ({ label: ASKABLE[perm] ?? perm, decision })),
  }
}

function buildNotesPayload(focus?: string): NotesPayload {
  const cur = tabs.current()
  const url = cur?.url ?? ''
  return {
    url: normalizePageKey(url),
    title: cur?.customTitle || cur?.title || hostOf(url) || 'Notizen',
    notes: notesHere(url),
    ...(focus ? { focus } : {}),
  }
}
let passageWanted: { id: string; url: string } | null = null // where to scroll once that page is there
const marksOf = (url: string, wc?: Electron.WebContents) => notesHere(url, wc).flatMap((n) => (n.quote ? [{ id: n.id, quote: n.quote, prefix: n.prefix, suffix: n.suffix }] : []))
const areasOf = (url: string, wc?: Electron.WebContents) => notesHere(url, wc).flatMap((n) => (n.area ? [{ id: n.id, area: n.area }] : []))
async function markPage(wc: Electron.WebContents, url = wc.getURL()): Promise<void> {
  if (wc.isDestroyed()) return
  const marks = marksOf(url, wc)
  const areas = areasOf(url, wc)
  if (!marks.length && !areas.length) return
  if (areas.length) await wc.executeJavaScript(markAreasScript(areas), true).catch(() => {})
  if (marks.length) await wc.executeJavaScript(markPassagesScript(marks), true).catch(() => {})
  send('notes-changed') // margin notes beside the page find their passages again
}
// The selection in a page becomes a note tied to that passage.
function highlightSelection(wc: Electron.WebContents, text: string, write: boolean): void {
  const url = wc.getURL()
  const cur = tabs.current()
  void wc.executeJavaScript(SELECTION_CONTEXT, true).catch(() => null).then(async (around: { prefix?: string; suffix?: string } | null) => {
    const res = addQuote(notes, url, cur?.title ?? '', { ...around, quote: text }, Date.now(), !!cur?.priv)
    if (!res) return
    notes = res.store
    saveNotes()
    await markPage(wc, url)
    void wc.executeJavaScript('getSelection().removeAllRanges()').catch(() => {}) // the mark shows now, not the selection over it
    if (write) send('notes', buildNotesPayload(res.note.id))
    else toast({ id: 'hl' + Date.now(), text: 'Textstelle markiert', done: true, ok: false })
  })
}
// A picture file goes away with the last note that shows it.
function dropImages(text: string): void {
  for (const name of imagesOf(text)) if (!notes.notes.some((n) => n.text.includes(name))) for (const f of [name, `${name}.txt`]) rmSync(data.path(`shots/${f}`), { force: true })
}
// What the recognition reads in a note's picture is kept beside it, for the search only.
const pictureTexts = new Map<string, string>()
function pictureText(name: string): string {
  let text = pictureTexts.get(name)
  if (text === undefined) {
    try { text = readFileSync(data.path(`shots/${name}.txt`), 'utf8') } catch { return '' }
    pictureTexts.set(name, text)
  }
  return text
}
// Pictures taken out of a note while editing stay until the next start, so undo can bring them back.
function sweepImages(): void {
  const used = new Set(notes.notes.flatMap((n) => imagesOf(n.text)))
  let files: string[] = []
  try { files = readdirSync(data.path('shots')) } catch { return }
  for (const f of files) if (!used.has(f.replace(/\.txt$/, ''))) rmSync(data.path(`shots/${f}`), { force: true })
}
// Stores a picture as PNG; the name goes into the note's Markdown.
function storeImage(img: Electron.NativeImage): string {
  if (img.isEmpty()) return ''
  const name = `${newNoteId(Date.now())}.png`
  mkdirSync(data.path('shots'), { recursive: true })
  const png = (img.getSize().width > 1600 ? img.resize({ width: 1600 }) : img).toPNG()
  writeFileSync(data.path(`shots/${name}`), png)
  void readPicture(png).then((read) => {
    if (!read?.text || !existsSync(data.path(`shots/${name}`))) return
    writeFileSync(data.path(`shots/${name}.txt`), read.text)
  })
  return name
}
function openNoteTab(id: string, here = false): void {
  const n = notes.notes.find((x) => x.id === id)
  const title = (n && noteTitle(n)) || 'Neue Notiz'
  if (!(here && tabs.showNote(id, title))) tabs.openNote(id, title)
  setScreen('notes')
  void sync?.now() // what another device wrote should be here while the notebook is open
}
// A blank note tab in front is used again instead of piling up empty ones.
function newNote(): void {
  const cur = noteIdOf(tabs.current()?.url ?? '')
  openNoteTab(cur && !notes.notes.some((n) => n.id === cur) ? cur : newNoteId(Date.now()), true) // a note tab in front shows it itself: nothing reloads
}
const collectedRows = (): CollectedRow[] => collected(notes, readLater, (u) => data.bookmarks.all().find((b) => b.u === u)?.t ?? '')
const keptRows = (): CollectedRow[] => collected(notes, readLater, (u) => data.bookmarks.all().find((b) => b.u === u)?.t ?? '', data.bookmarks.all(), snoozed)
const writeNotes = () => data.write('notes.json', JSON.stringify(notes))
// Notes made on a PDF or picture that is open carry its fingerprint.
function stampCurrent(): void {
  const wc = tabs?.currentWc()
  const url = wc && !wc.isDestroyed() ? wc.getURL() : ''
  const print = printOf(wc, url)
  if (print) notes = stampPrint(notes, url, print)
}
const saveNotes = () => { stampCurrent(); writeNotes(); sync?.kick(); toNotePages('notes-changed'); pushTabs() } // the address bar counts the page's notes
const saveSnapshots = () => data.write('snapshots.json', JSON.stringify(snapshots))

function hostOf(url: string): string {
  try { return new URL(url).hostname } catch { return '' }
}

// ───── messaging ─────
const NOTE_CALLS = new Set<string>(NOTE_INVOKE)
const LIB_EVENTS = new Set(['config', 'drag']) // what the library window needs to hear
const EVERY_WINDOW = new Set(['config', 'drag', 'profile', 'sync', 'update']) // the same in all windows
// A view of a closed window has no webContents any more (undefined, not just destroyed): the window closing and Netflix still ending its tabs raced here.
const liveWc = (v?: { webContents?: Electron.WebContents } | null): Electron.WebContents | undefined => {
  const wc = v?.webContents
  return wc && !wc.isDestroyed() ? wc : undefined
}
function send(channel: string, payload?: unknown): void {
  const to = EVERY_WINDOW.has(channel) && shells.length ? shells.map((s) => s.ui) : [ui]
  for (const v of to) liveWc(v)?.send(channel, payload)
  if (LIB_EVENTS.has(channel)) liveWc(libView)?.send(channel, payload)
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
let lastWindowTitle = ''
const pushTabs = (): void => everyShell(pushWindowTabs) // spaces, pins and bookmarks show in every window
const pushWindowTabs = () => {
  const st = tabs.state()
  const title = windowTitle(st.tabs.find((t) => t.id === st.active))
  if (title !== lastWindowTitle && win && !win.isDestroyed()) { lastWindowTitle = title; win.setTitle(title) }
  const priv = !!here?.priv // a private window has no pins
  send('tabs', { ...st, priv, spaces: ws.spaces, pins: priv ? [] : ws.pins, space: tabs.currentSpace(ws.spaces[0]!.id) })
  if (st.tabs.some((t) => t.sleeping)) hintOnce('sleep', 'Ein Tab schläft jetzt und braucht keinen Speicher. Ein Klick weckt ihn.')
  saveSessionSoon()
}
const saveWorkspace = () => { data.write('workspace.json', JSON.stringify(ws, null, 1)); pushTabs(); sync?.kick(); updateJumpList() }
/** Imported bookmarks as pinned tabs of the space in front, folders kept. */
function pinImported(list: Found[]): number {
  const r = importPins(ws, tabs.currentSpace(ws.spaces[0]!.id), list)
  ws = r.w
  saveWorkspace()
  return r.added
}
let blockedTimer: NodeJS.Timeout | undefined
// Blocked requests arrive in bursts; one UI update per half second is enough.
const pushBlockedSoon = () => { blockedTimer ??= setTimeout(() => { blockedTimer = undefined; pushTabs() }, 500) }

const revealable = new Map<string, string>()
const openable = new Map<string, string>() // toast id -> https page that its button opens
const toastActions = new Map<string, () => void>() // toast id -> action its button runs (update restart)
// Without Widevine, Netflix and friends show a black screen with a cryptic error. Say why, once per service and run.
let widevineOk = false
let widevineChecked = false // before the check has run, "no Widevine" would be a guess
const drmHinted = new Set<string>()
function hintDrm(url: string): void {
  if (!widevineChecked || widevineOk) return
  const name = drmService(url)
  if (!name || drmHinted.has(name)) return
  drmHinted.add(name)
  const off = !config.privacy.drm
  toast({ id: 'drm' + drmHinted.size, text: off ? `${name} braucht Widevine (DRM). Eingeschaltet wird es unter Einstellungen, Datenschutz` : `${name} braucht Widevine (DRM), das diese Gusearch-Version nicht enthält`, done: true, ok: false })
}
const toast = (t: Toast) => send('toast', t)
const reveal = (p: string) => { if (existsSync(p)) shell.showItemInFolder(p); else tell('Die Datei liegt nicht mehr an diesem Ort') }
const tell = (text: string) => toast({ id: 'say' + Date.now(), text, done: true, ok: false })
// Work that usually is quick but can take seconds on a long page: a message only appears once it does.
async function pending<T>(text: string, work: Promise<T>): Promise<T> {
  const id = 'busy' + Date.now(), shell = ui.webContents // the window that asked, even if another one is in front later
  const say = (t: Toast) => { if (!shell.isDestroyed()) shell.send('toast', t) }
  let shown = false
  const timer = setTimeout(() => { shown = true; say({ id, text, done: true, ok: false }) }, 400)
  try { return await work } finally { clearTimeout(timer); if (shown) say({ id, text: '', gone: true }) }
}
const copied = (text: string, done = 'Adresse kopiert') => { clipboard.writeText(text); tell(done) }
// The palette runs with one Enter: what cannot be taken back asks first.
const sure = async (message: string, detail: string, yes: string): Promise<boolean> =>
  (await askBox({ buttons: [yes, 'Abbrechen'], defaultId: 1, cancelId: 1, message, detail })).response === 0

// Auto-update: electron-updater downloads the next installer in the background and runs it silently on exit.
const updater = new Updater({
  enabled: () => config?.update.check !== false,
  allowPrerelease: () => config?.update.nightly === true,
  onState: (s) => send('update', s),
  onReady: (version) => {
    toast({ id: 'upd' + version, text: `Version ${version} wird beim Beenden installiert`, done: true, ok: false })
  },
  onManual: (text) => toast({ id: 'upd' + Date.now(), text, done: true, ok: false }),
})

// ───── profiles: each one is a process of its own. Switching starts the other one and closes this one once that window stands ─────
// Where the window was. The process that takes over deletes it, which is the sign to leave.
const HANDOFF = join(BASE_DIR, 'handoff.json')
function takeHandoff(): { bounds?: Electron.Rectangle; maximized?: boolean } | undefined {
  try { return JSON.parse(readFileSync(HANDOFF, 'utf8')) as { bounds?: Electron.Rectangle; maximized?: boolean } } catch { return undefined }
}
let relaunching = false
let switching = false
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

function switchProfile(id: string): void {
  const target = profiles.list.find((p) => p.id === id)
  if (switching || !validProfileId(id) || !target || id === profiles.active) return
  switching = true
  void handOver(id)
}

async function handOver(id: string): Promise<void> {
  const before = profiles.active
  let timer: NodeJS.Timeout | undefined
  const stay = (e: unknown): void => {
    clearInterval(timer)
    console.warn('profile switch:', e)
    rmSync(HANDOFF, { force: true })
    profiles = { ...profiles, active: before }
    writeProfiles(profiles)
    switching = false
    applyLauncher()
    applyApi()
    toast({ id: 'prof' + Date.now(), text: 'Das Profil ließ sich nicht öffnen', done: true, ok: false })
  }
  try {
    profiles = { ...profiles, active: id }
    writeProfiles(profiles)
    // what only one process can hold
    globalShortcut.unregisterAll()
    launcherKey = ''
    phone?.stop()
    await api?.stop()
    writeFileSync(HANDOFF, JSON.stringify({ bounds: win.getNormalBounds(), maximized: win.isMaximized() }))
    // no addresses from the first start: they belong to this profile
    const keep = process.argv.slice(app.isPackaged ? 1 : 2).filter((a) => a.startsWith('--') && !a.startsWith('--profile'))
    const child = spawn(process.execPath, [...(app.isPackaged ? [] : [process.argv[1]!]), ...keep, `--profile=${id}`], { detached: true, stdio: 'ignore' })
    child.on('error', stay)
    child.unref()
    const until = Date.now() + 20_000
    timer = setInterval(() => {
      if (!existsSync(HANDOFF)) { clearInterval(timer); void leave() }
      else if (Date.now() > until) stay('no window after 20 s')
    }, 100)
  } catch (e) { stay(e) }
}

function saveForExit(): void {
  relaunching = true
  try { if (data) data.flushVisits() } catch { /* the history is a convenience, not a must */ }
  try { if (data && tabs && win && !win.isDestroyed()) data.flush('session.json', saveSession) } catch { /* the session is a convenience, not a must */ }
  try { saveStats() } catch { /* stats may not exist yet */ }
  try { globalShortcut.unregisterAll() } catch { /* none registered */ }
}

// app.exit skips will-quit, so what that would save and stop happens here.
async function leave(): Promise<void> {
  saveForExit()
  try { saveUsage(); saveCalm() } catch { /* usage may not exist yet */ }
  vpn?.stop()
  updater.holdInstall() // an installer started now would close the window that just opened
  await session.fromPartition('persist:main').cookies.flushStore().catch(() => {})
  app.exit(0)
}

function restart(profileId: string): void {
  saveForExit()
  app.relaunch({ args: relaunchArgs(profileId) })
  app.exit(0)
}

function profileMenu(): void {
  Menu.buildFromTemplate([
    ...profiles.list.map((p) => ({
      label: p.name, type: 'radio' as const, checked: p.id === profiles.active,
      click: () => switchProfile(p.id),
    })),
    { type: 'separator' },
    { label: 'Profile verwalten …', click: () => { setScreen('settings'); send('settings-page', 'profil') } },
  ]).popup()
}

// ───── workspaces: the sidebar chip switches Spaces at once, without restart or confirmation ─────
function showSpace(id: string): void {
  tabs.setSpace(id)
  if (screen !== 'browse') setScreen('browse')
}

function spaceMenu(): void {
  const t = (s: string) => translate(config.appearance.language, s)
  const current = tabs.currentSpace(ws.spaces[0]!.id)
  Menu.buildFromTemplate([
    ...ws.spaces.map((s) => ({ label: s.name, type: 'radio' as const, checked: s.id === current, click: () => showSpace(s.id) })),
    { type: 'separator' },
    { label: t('Neuer Space'), click: () => {
      let n = ws.spaces.length + 1
      while (ws.spaces.some((s) => s.name === `Space ${n}`)) n++
      const r = addSpace(ws, `Space ${n}`)
      if (r) { ws = r.w; saveWorkspace(); showSpace(r.id) }
    } },
    { label: t('Spaces verwalten …'), click: () => { setScreen('settings'); send('settings-page', 'tabs') } },
    // profiles are separate browsers (own cookies and history): the window is handed over to the other one
    ...(profiles.list.length > 1 ? [{ label: t('Profile'), submenu: profiles.list.map((p) => ({
      label: p.name, type: 'radio' as const, checked: p.id === profiles.active, click: () => switchProfile(p.id),
    })) }] : []),
  ]).popup()
}

// ───── library window: a real window of its own, so it can be moved beside the shell while arranging ─────
function openLib(): void {
  if (!libWin || libWin.isDestroyed()) {
    const b = win.getBounds()
    const w = 400
    const h = Math.max(360, Math.min(640, b.height - 80))
    libWin = new BaseWindow({
      parent: win, width: w, height: h, x: Math.max(0, b.x + b.width - w - 24), y: b.y + 72, minWidth: 360, minHeight: 320,
      frame: false, resizable: true, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, show: false,
      backgroundColor: (nativeTheme.shouldUseDarkColors ? CHROME.dark : CHROME.light).bg, title: 'Bibliothek',
    })
    applyNativeGlass(libWin)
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

// Shell views that a dialog or menu has put above the page.
const uiHeld = new WeakSet<WebContentsView>()

// ───── screens ─────
let floatFor = 0 // the shell whose command bar floats over a page: what is entered there opens a new tab
function setScreen(s: Screen, prefill?: string): void {
  if (s === 'browse') s = ownScreen() // what shows follows the tab in front
  screen = s
  if (s !== 'command') floatFor = 0
  if (s === 'settings') tabs.openSettings()
  if (s === 'layout') openLib()
  else if (libWin && !libWin.isDestroyed() && libWin.isVisible()) libWin.hide()
  if (s !== 'browse') tabs.closePeek()
  if (s === 'command') {
    win.contentView.addChildView(ui) // moving a view to the end puts it on top
    ui.webContents.focus()
    warmEngine()
  } else {
    tabs.syncVisibility()
    if (s === 'browse' && tabs.currentWc()) tabs.focusPage()
    else ui.webContents.focus()
  }
  send('screen', { screen: s, prefill })
  pushTabs()
}

// Switching, closing or opening tabs also switches between the settings and the pages.
function followTab(): void {
  if (!win || win.isDestroyed()) return // a tab update can arrive a frame after its window closed
  const want = ownScreen()
  if ((screen === 'browse' || screen === 'settings' || screen === 'notes') && screen !== want) setScreen(want)
  else pushTabs()
}
function ownScreen(): 'browse' | 'settings' | 'notes' {
  const url = tabs.current()?.url ?? ''
  return url === SETTINGS_URL ? 'settings' : noteIdOf(url) !== null ? 'notes' : 'browse'
}

// ───── actions & shortcuts ─────
function toggleBookmark(): void {
  const t = tabs.current()
  if (!t || t.url === 'about:blank' || isOwnPage(t.url)) return
  const had = data.bookmarks.has(t.url)
  data.bookmarks.toggle(t.url, t.title, Date.now())
  data.saveBookmarks()
  pushTabs()
  sync?.kick()
  if (had || t.priv || !/^https?:/i.test(t.url)) return
  const id = 'kept' + Date.now()
  toastActions.set(id, () => keepLater(t.id))
  toast({ id, text: 'Behalten', done: true, ok: false, open: 'Später zeigen …' })
}

// One key keeps a page; the second, optional step is when it should come back.
function keepLater(tabId: number): void {
  Menu.buildFromTemplate((Object.keys(SNOOZE_LABELS) as SnoozeWhen[]).map((when) => ({
    label: `Tab schließen, wiederkommen ${SNOOZE_LABELS[when]}`,
    click: () => { if (tabs.current()?.id !== tabId) tabs.activate(tabId); if (tabs.current()?.id === tabId) snoozeTab(when) },
  }))).popup()
}

// ───── Vorhaben: one line "wozu", its tabs sit together, "fertig" puts them away as one ─────
type Intent = { name: string; spaceId: string; groupId?: string }
const intents = new WeakMap<TabManager, Intent>() // one per window
function startIntent(name: string): void {
  const cur = tabs.current()
  if (cur?.priv) { tell('In privaten Fenstern gibt es keine Vorhaben'); return }
  const intent: Intent = { name, spaceId: tabs.currentSpace(ws.spaces[0]!.id) }
  intents.set(tabs, intent)
  if (cur && !cur.pinId && /^https?:/i.test(cur.url)) joinIntent(cur.id, cur.spaceId)
  toast({ id: 'intent' + Date.now(), text: `Vorhaben „${name}“: neue Tabs sammeln sich darunter`, done: true, ok: false })
}
function joinIntent(id: number, spaceId: string): void {
  const intent = intents.get(tabs)
  if (!intent || intent.spaceId !== spaceId) return
  if (intent.groupId && tabs.groupTab(id, intent.groupId)) return
  intent.groupId = tabs.groupTab(id, null) // the first tab, or the group was closed in between
  if (intent.groupId) tabs.renameGroup(intent.groupId, intent.name)
}
function finishIntent(): void {
  const intent = intents.get(tabs)
  if (!intent) { tell('Gerade läuft kein Vorhaben. Beginnen: „wozu: …“ in die Adressleiste'); return }
  intents.delete(tabs)
  const ids = intent.groupId ? tabs.membersOf(intent.groupId) : []
  const members = tabs.list().filter((t) => ids.includes(t.id))
  const snap = createSnapshot(intent.name, members.map((t) => ({ url: t.url, title: t.customTitle || t.title })), Date.now())
  if (!snap) { tell(`Vorhaben „${intent.name}“ beendet`); return }
  snapshots = [snap, ...snapshots].slice(0, 100)
  saveSnapshots()
  sync?.kick()
  for (const id of ids) tabs.close(id, true)
  undoBatch = snap.tabs.length
  send('toast', { id: 'closed', text: `„${snap.name}“ abgelegt (${snap.tabs.length} Tabs, unter Sitzungen)`, done: true, ok: false, undo: true })
}

// ───── Herweg ─────
function showTrail(): void {
  const cur = tabs.current()
  const steps = cur ? tabs.trail(cur.id) : []
  if (!cur || !steps.length) { tell('Hier beginnt der Weg: davor war keine andere Seite'); return }
  Menu.buildFromTemplate([...steps].reverse().map((s) => ({
    label: (s.title || s.url).slice(0, 60).replace(/&/g, '&&'),
    click: () => { tabs.create(s.url, true, s.title, { afterTabId: cur.id }) },
  }))).popup()
}

const closeByWc = (wc: WebContents): void => {
  for (const s of shells) { const t = s.tabs.list().find((x) => s.tabs.wcOf(x.id) === wc); if (t) { within(s, () => tabs.close(t.id)); return } }
}

// ───── Vergessen ─────
function applyForget(): void {
  const days = config.privacy.forget_days
  if (!days) return
  sync?.setGroup('history', false) // what is forgotten here must not be deleted on other devices
  if (forgetOld(data.history, days, (url) => data.bookmarks.has(url))) data.saveHistory()
}

function setBlock(k: string, want: boolean): void {
  const b = blockList.find((x) => x.id === k && !x.error)
  if (!b) return
  if (!want && partById(k)?.locked) return // the address bar can move, not vanish
  if (b.type === 'part') {
    const h = new Set(hiddenParts()); if (want) h.delete(k); else h.add(k)
    // a part that is off by default counts as switched on once it has a place of its own
    saveBlocks(enabledBlocks(), [...h], want && partById(k)?.off ? { ...placement, [k]: { slot: b.slot as Block['slot'], order: b.order } } : placement)
  }
  else if (b.type === 'extension') { const u = new Set(unpinnedExts()); if (want) u.delete(k); else u.add(k); saveBlocks(enabledBlocks(), hiddenParts(), placement, [...u]) }
  else { const s = new Set(enabledBlocks()); if (want) s.add(k); else s.delete(k); saveBlocks([...s], hiddenParts()) }
  loadBlocks(); sendConfig(); applyShellCss()
}
// ───── Heute ─────
function todayView() {
  const start = new Date().setHours(0, 0, 0, 0)
  const day = dayKey(new Date())
  return {
    total: totalOf(usage[day]),
    time: topHosts(usage, day, 5),
    kept: keptRows().filter((r) => r.kind !== 'later' && r.ts >= start).slice(0, 30).map((r) => ({ url: r.url, title: r.title })),
    gone: goneList().filter((g) => g.ts >= start).slice(0, 30).map((g) => ({ url: g.url, title: g.title || g.url })),
    held: heldList().filter((h) => h.ts >= start).slice(0, 30).map((h) => ({ url: `https://${h.host}/`, title: `${h.host}: ${h.title}` })),
  }
}

// ───── unused buttons, held-back notifications ─────
const SHRINKABLE = new Set(['ui-back', 'ui-forward', 'ui-reload', 'ui-notes', 'ui-bookmark', 'ui-new-note'])
const unusedBlocks = () => {
  const ids = unused(visibleBlocks().filter((b) => (b.type === 'part' ? SHRINKABLE.has(b.id) : b.type === 'command' || b.type === 'link')).map((b) => b.id))
  return visibleBlocks().filter((b) => ids.includes(b.id))
}
async function shrink(): Promise<void> {
  const list = unusedBlocks()
  if (!list.length) { tell('Nichts auszublenden: jeder sichtbare Knopf wurde in den letzten 30 Tagen benutzt, oder ich zähle noch keine 30 Tage'); return }
  const names = list.map((b) => b.name || b.label).join(', ')
  if (!await sure(`${list.length} ${list.length === 1 ? 'Knopf hast du' : 'Knöpfe hast du'} seit 30 Tagen nicht angeklickt. Ausblenden?`, `${names}\n\nZurück holst du sie jederzeit unter „Layout anpassen“. Tastenkürzel gehen weiter.`, 'Ausblenden')) return
  for (const b of list) setBlock(b.id, false)
}
function calmTick(): void {
  const text = digest(config)
  if (text) {
    const id = 'digest' + Date.now()
    toastActions.set(id, () => { setScreen('settings'); send('library', 'today') })
    toast({ id, text, done: true, ok: false, open: 'Ansehen', stay: true })
  }
  if (config.focus.suggest_unused && unusedBlocks().length && offerDue()) {
    const id = 'shrink' + Date.now()
    toastActions.set(id, () => void shrink())
    toast({ id, text: 'Manche Knöpfe nutzt du nie', done: true, ok: false, open: 'Ansehen' })
  }
}

// One way to print, so a failure is reported from the shortcut and from the page menu alike.
function printPage(wc: WebContents): void {
  void pending('Druck wird vorbereitet …', pdfRenderAll(wc)).then(() => wc.print({}, (ok, reason) => { if (!ok && !/cancel/i.test(reason)) tell(`Drucken fehlgeschlagen: ${reason}`) }))
}

// The website that stands on the start page below everything else: the address from the settings, never in a private window.
const homeCardAddress = (): string => config.tabs.new_tab === 'home' && !here?.priv ? config.tabs.home : ''
// With such a card a new tab stays on the start page instead of opening the search over it.
function showStartPage(): void {
  setScreen('browse')
  ui.webContents.focus()
  send('arm-bar') // typing goes to the address bar
}
function homeMenu(wc: WebContents, p: Electron.ContextMenuParams): void {
  const link = /^https?:/i.test(p.linkURL) ? p.linkURL : ''
  const sep: Electron.MenuItemConstructorOptions = { type: 'separator' }
  Menu.buildFromTemplate([
    ...(link ? [
      { label: 'Link in neuem Tab öffnen', click: () => { tabs.create(link, true, '', { link: true }); setScreen('browse') } },
      { label: 'Link kopieren', click: () => { clipboard.writeText(link); tell('Link kopiert') } }, sep] : []),
    ...(p.isEditable ? [{ role: 'cut', label: 'Ausschneiden' }, { role: 'copy', label: 'Kopieren' }, { role: 'paste', label: 'Einfügen' }, sep] satisfies Electron.MenuItemConstructorOptions[]
      : p.selectionText.trim() ? [{ role: 'copy', label: 'Kopieren' }, sep] satisfies Electron.MenuItemConstructorOptions[] : []),
    { label: 'Zurück', enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
    { label: 'Neu laden', click: () => wc.reload() },
    { label: 'Als Tab öffnen', click: () => openHomeAsTab() },
  ]).popup()
}
function openHomeAsTab(): void {
  const url = here?.home.currentUrl() || homeCardAddress()
  if (!url) return
  tabs.navigate(url)
  setScreen('browse')
}

function run(a: ActionName): void {
  const cur = tabs.current()
  switch (a) {
    case 'new_window': openSecondWindow(); break
    case 'new_tab': { // "Neuer Tab" lights up; the tab itself is made when an address is entered
      if (homeCardAddress()) { tabs.deselect(); showStartPage(); break }
      const over = config.tabs.new_tab === 'float' && !!cur && cur.url !== 'about:blank' && !isOwnPage(cur.url)
      if (!over) tabs.deselect()
      setScreen('command', '')
      if (over) floatFor = ui.webContents.id
      break
    }
    case 'close_tab': if (tabs.active !== null) tabs.close(tabs.active); break
    case 'focus_bar': floatFor = 0; setScreen('command', cur && cur.url !== 'about:blank' && !isOwnPage(cur.url) ? cur.url : ''); break
    case 'next_tab': tabs.cycle(1); break
    case 'prev_tab': tabs.cycle(-1); break
    case 'reload': tabs.reload(); break
    case 'back': if (screen === 'settings') send('settings-back'); else tabs.back(); break
    case 'forward': tabs.forward(); break
    case 'find': if (tabs.currentWc()) { find = { open: true, active: 0, total: 0 }; send('find', { ...find, focus: true }); ui.webContents.focus() } break
    case 'zoom_in': tabs.zoom(1); break
    case 'zoom_out': tabs.zoom(-1); break
    case 'zoom_reset': tabs.zoom(0); break
    case 'bookmark': toggleBookmark(); break
    case 'settings': if (screen === 'settings') tabs.closeSettings(); else setScreen('settings'); break
    case 'toggle_sidebar': send('sidebar'); break
    case 'focus_mode': send('focus'); break
    case 'link_hints': { const wc = tabs.currentWc(); if (wc && /^https?:/i.test(wc.getURL())) { wc.focus(); void wc.executeJavaScript(linkHintsScript(hintLabels(120)), true).then((r) => { if (r === 'none') tell('Keine Links auf dieser Seite') }).catch(() => null) } break }
    case 'reopen_tab': tabs.reopen(); break
    case 'private_tab': openPrivate(); break
    case 'print': {
      const wc = tabs.currentWc()
      if (!wc || screen !== 'browse' || tabs.current()?.error) tell('Hier gibt es nichts zu drucken. Drucken geht auf Webseiten')
      else printPage(wc)
      break
    }
    case 'reload_hard': tabs.currentWc()?.reloadIgnoringCache(); break
    case 'library': setScreen('settings'); send('library', 'history'); break
    case 'fullscreen': win.setFullScreen(!win.isFullScreen()); break // the shell stays; html fullscreen (video) is separate
    case 'devtools': { const wc = tabs.currentWc(); if (wc) { if (wc.isDevToolsOpened()) wc.closeDevTools(); else wc.openDevTools({ mode: 'detach' }) } break }
    case 'pin_tab': if (cur) togglePin(cur.id); break
    case 'copy_url': if (cur && /^https?:/i.test(cur.url)) copied(cur.url); else tell('Das geht nur auf einer Webseite'); break
    case 'next_space': tabs.setSpace(neighbourSpace(ws, cur?.spaceId ?? ws.spaces[0]!.id, 1)); break
    case 'prev_space': tabs.setSpace(neighbourSpace(ws, cur?.spaceId ?? ws.spaces[0]!.id, -1)); break
    case 'search_tabs': setScreen('command', '? '); break
    case 'notes': if (ownScreen() === 'browse') send('notes', buildNotesPayload()); break
    case 'new_note': newNote(); break
    case 'open_file': void openFileDialog(); break
    case 'save_page': void savePageDialog(); break
    case 'view_source': if (cur && /^https?:/i.test(cur.url)) tabs.create('view-source:' + cur.url, true, '', { afterTabId: cur.id }); break
    case 'find_next':
    case 'find_prev': {
      const w = tabs.currentWc()
      if (w && find.open && find.total) w.findInPage('', { forward: a === 'find_next', findNext: true, matchCase: findCase })
      else run('find')
      break
    }
    case 'home': if (config.tabs.home) tabs.navigate(config.tabs.home); else setScreen('command', ''); break
    case 'up_level': { const p = cur && parentUrl(cur.url); if (p) tabs.navigate(p); break }
    case 'downloads': setScreen('settings'); send('library', 'download'); break
    case 'wipe': setScreen('command', '> löschen'); break
    case 'trail': showTrail(); break
  }
}

// ───── focus timer ─────
let focusUntil = 0
let focusTimer: NodeJS.Timeout | undefined
function endFocus(text: string): void {
  focusUntil = 0
  clearTimeout(focusTimer)
  send('focus-set', false)
  toast({ id: 'focusend' + Date.now(), text, done: true, ok: false })
}
const focusBlock = (url: string): string | null => focusUntil > Date.now() && isBlocked(url, parseHosts(config.focus.block)) ? `${remainingText(focusUntil, Date.now())}. Beenden: Strg+L, dann > Fokus` : null

function openPin(id: unknown): void {
  const pin = ws.pins.find((p) => p.id === id)
  if (!pin) return
  const spaceId = pin.essential ? tabs.currentSpace(ws.spaces[0]!.id) : pin.spaceId
  const existing = tabs.tabForPin(pin.id)
  if (existing !== undefined) { tabs.follow(existing, spaceId); tabs.activate(existing) }
  else {
    const first = tabs.create(pin.url, true, pin.title, { spaceId, pinId: pin.id })
    if (pin.url2) { // a pin of two pages: the second opens beside the first
      const second = tabs.create(pin.url2, false, '', { spaceId, afterTabId: first })
      tabs.activate(first)
      tabs.splitWith(second)
    }
  }
  if (screen !== 'browse') setScreen('browse')
}

function togglePin(tabId: number): void {
  const t = tabs.list().find((x) => x.id === tabId)
  if (!t || t.priv || isOwnPage(t.url)) return
  if (t.pinId) { const pid = t.pinId; ws = removePin(ws, pid); unpinEverywhere(pid) }
  else {
    let r = addPin(ws, t.spaceId, t.url, t.title)
    if (r && tabs.tabForPin(r.pin.id) !== undefined) r = newPin(r.w, t.spaceId, t.url, t.title) // that pin has its tab already: a second one would hide this one
    if (!r) return
    ws = r.w
    tabs.setPin(tabId, r.pin.id)
  }
  saveWorkspace()
}

function unpinEverywhere(pinId: string): void {
  everyShell(() => { const t = tabs.tabForPin(pinId); if (t !== undefined) tabs.setPin(t, undefined) })
}

function toggleEssential(pinId: string, on: boolean): void {
  if (movePinTo(pinId, { essential: on, spaceId: tabs.currentSpace(ws.spaces[0]!.id) })) saveWorkspace()
}

// ───── moving between essentials, pinned tabs, folders, groups and tabs ─────
const spaceInFront = (): string => tabs.currentSpace(ws.spaces[0]!.id)
const essentialsFull = (): void => toast({ id: 'ess' + Date.now(), text: `Essentials sind voll (höchstens ${MAX_ESSENTIALS})`, done: true, ok: false })

/** A pin changes its place; its open tab follows. */
function movePinTo(pinId: string, to: PinPlace): boolean {
  const pin = ws.pins.find((p) => p.id === pinId)
  if (!pin) return false
  const next = placePin(ws, pinId, to)
  if (!next) { if (to.essential) essentialsFull(); return false }
  ws = next
  const tid = tabs.tabForPin(pinId)
  if (tid !== undefined && (!!pin.essential !== !!to.essential || pin.spaceId !== to.spaceId)) {
    if (!to.essential) tabs.follow(tid, to.spaceId) // the pin lands in this space, its tab too
    if (ws.spaces.find((s) => s.id === (to.essential ? to.spaceId : pin.spaceId))?.isolated) tabs.recreateView(tid)
  }
  return true
}

/** An open tab becomes a pin at the given place. */
function pinTab(tabId: number, to: PinPlace): boolean {
  const t = tabs.list().find((x) => x.id === tabId)
  if (!t || t.priv || !/^https?:/i.test(t.url)) { toast({ id: 'pin' + Date.now(), text: 'Dieser Tab lässt sich nicht anpinnen', done: true, ok: false }); return false }
  const made = newPin(ws, t.spaceId, t.url, t.customTitle || t.title)
  const next = made && placePin(made.w, made.pin.id, to)
  if (!made || !next) { if (to.essential) essentialsFull(); return false }
  ws = next
  tabs.setPin(tabId, made.pin.id)
  if (to.essential && ws.spaces.find((s) => s.id === t.spaceId)?.isolated) tabs.recreateView(tabId)
  return true
}

/** A pin becomes a normal tab of the space in front: its open tab, or a sleeping one. */
function unpinToTab(pinId: string): number | undefined {
  const pin = ws.pins.find((p) => p.id === pinId)
  if (!pin) return undefined
  const spaceId = spaceInFront()
  let tid = tabs.tabForPin(pinId)
  if (tid === undefined) tid = tabs.createSleeping(pin.url, pin.title, pin.essential ? spaceId : pin.spaceId)
  else if (pin.essential) tabs.follow(tid, spaceId)
  unpinEverywhere(pinId)
  ws = removePin(ws, pinId)
  if (pin.essential && ws.spaces.find((s) => s.id === spaceId)?.isolated) tabs.recreateView(tid)
  return tid
}

// Tabs land in front of `before`, or in a group.
function placeTabs(ids: number[], to: { before?: number; group?: string }): void {
  for (const id of ids) {
    tabs.move(id, to.before ?? null)
    if (to.group) tabs.groupTab(id, to.group)
  }
}

function moveItem(item: DragItem, to: DropTarget): void {
  if (here?.priv) { // no pins in a private window: tabs and groups only
    if (to.zone !== 'tabs') return
  }
  const spaceId = spaceInFront()
  if (item.kind === 'tab') {
    if (to.zone === 'tabs') placeTabs([item.id], to)
    else pinTab(item.id, to.zone === 'essential' ? { essential: true, spaceId, before: to.before } : { spaceId, folder: to.folder, before: to.before })
  } else if (item.kind === 'pin') {
    if (to.zone === 'tabs') { const tid = unpinToTab(item.id); if (tid !== undefined) placeTabs([tid], to) }
    else movePinTo(item.id, to.zone === 'essential' ? { essential: true, spaceId, before: to.before } : { spaceId, folder: to.folder, before: to.before })
  } else if (item.kind === 'group') {
    const g = tabs.groupList().find((x) => x.id === item.id)
    if (!g) return
    if (to.zone === 'tabs') { if (!to.group) tabs.moveGroupBefore(g.id, to.before ?? null); return }
    if (to.zone !== 'pinned') return // a folder cannot be an essential
    const folder = [...to.folder, freeFolderName(ws, g.spaceId, to.folder, g.name || 'Ordner')]
    for (const id of tabs.membersOf(g.id)) pinTab(id, { spaceId: g.spaceId, folder, before: to.before })
  } else {
    if (to.zone === 'pinned') ws = moveFolder(ws, spaceId, item.path, to.folder, to.before)
    else if (to.zone === 'tabs') {
      const ids = folderPins(ws, spaceId, item.path).flatMap((p) => unpinToTab(p.id) ?? [])
      if (!ids.length) return
      placeTabs(ids, to)
      if (!to.group) { // the folder stays together: as the group it landed in, or as one of its own
        const gid = tabs.groupOf(ids[0]!)?.id ?? tabs.groupTab(ids[0]!, null)
        if (!gid) return
        const fresh = tabs.membersOf(gid).length === 1
        for (const id of ids) tabs.groupTab(id, gid)
        if (fresh) tabs.renameGroup(gid, item.path[item.path.length - 1]!)
      }
    } else return
  }
  saveWorkspace()
}

// What the sidebar sends is checked before it is believed.
function dragItemOf(v: unknown): DragItem {
  const o = v as { kind?: unknown; id?: unknown; path?: unknown }
  if (o?.kind === 'tab') return { kind: 'tab', id: num(o.id) }
  if (o?.kind === 'pin' || o?.kind === 'group') return { kind: o.kind, id: str(o.id, 20) }
  if (o?.kind === 'folder') return { kind: 'folder', path: cleanFolder(o.path) }
  throw new Error('bad argument')
}
function dropTargetOf(v: unknown): DropTarget {
  const o = v as { zone?: unknown; before?: unknown; folder?: unknown; group?: unknown }
  const before = o?.before === undefined ? undefined : o.before
  if (o?.zone === 'essential') return { zone: 'essential', ...(before === undefined ? {} : { before: str(before, 20) }) }
  if (o?.zone === 'pinned') return { zone: 'pinned', folder: cleanFolder(o.folder), ...(before === undefined ? {} : { before: str(before, 20) }) }
  if (o?.zone === 'tabs') return { zone: 'tabs', ...(before === undefined ? {} : { before: num(before) }), ...(o.group === undefined ? {} : { group: str(o.group, 20) }) }
  throw new Error('bad argument')
}

// A name field in the shell: a menu has just handed the keyboard back to the page, and typing would go there.
function typeInShell(channel: string, payload: unknown): void { ui.webContents.focus(); send(channel, payload) }

/** "In Ordner": a new one, none, or an existing one of this space. */
function folderSubmenu(spaceId: string, current: string[] | undefined, go: (folder: string[]) => void): Electron.MenuItemConstructorOptions[] {
  const here_ = JSON.stringify(current ?? [])
  return [
    { label: 'Neuer Ordner', click: () => { const path = [freeFolderName(ws, spaceId, [])]; go(path); typeInShell('folder-rename', { path }) } },
    ...(current?.length ? [{ label: 'Aus Ordner entfernen', click: () => go([]) }] : []),
    ...folderPaths(ws, spaceId).filter((p) => JSON.stringify(p) !== here_).map((p) => ({ label: p.join(' / '), click: () => go(p) })),
  ]
}

/** "In Tab-Gruppe" for a pin: it becomes a tab of that group. */
function pinToGroupSubmenu(pinId: string): Electron.MenuItemConstructorOptions[] {
  const spaceId = spaceInFront()
  return [
    { label: 'Neue Gruppe', click: () => { const tid = unpinToTab(pinId); if (tid === undefined) return; const g = tabs.groupTab(tid, null); saveWorkspace(); if (g) typeInShell('group-rename', { id: g, name: '' }) } },
    ...tabs.groupList().filter((g) => g.spaceId === spaceId).map((g) => ({ label: g.name || 'Gruppe', click: () => moveItem({ kind: 'pin', id: pinId }, { zone: 'tabs', group: g.id }) })),
  ]
}

const aliasAccels: [ActionName, Accel][] = ALIASES.flatMap(([k, a]) => { const p = parseAccel(k); return p ? [[a, p] as [ActionName, Accel]] : [] })

// Returns true when the key was a shortcut (the page must not see it).
function onKey(input: Electron.Input): boolean {
  if (capturing) return false // the shortcut editor is listening: let the key through untouched
  if (input.key === 'Escape' && !input.control && !input.alt && !input.shift && screen === 'browse' && tabs.current()?.loading) tabs.stop() // Esc stops loading, as everywhere; the page still gets the key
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
  const { from, ...entry } = d
  if (from) rememberSource(entry.path, from.url, from.title)
  downloads = [entry, ...downloads.filter((x) => x.path !== entry.path)].slice(0, 200)
  data.write('downloads.json', JSON.stringify(downloads))
}

const fileSafe = (s: string) => s.replace(/[^\w.-]/g, '_')
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')
// A file the user asked for (picture, PDF): the toast can reveal it in the folder.
function savedToast(file: string, open?: { label: string; run: () => void }): void {
  const id = 'saved' + Date.now()
  revealable.set(id, file)
  if (open) toastActions.set(id, open.run)
  toast({ id, text: basename(file), done: true, ok: true, saved: true, ...(open ? { open: open.label } : {}) })
}
// A screenshot keeps its page as its origin, and the button under it opens the editor.
function capturedToast(file: string, wc: Electron.WebContents): void {
  if (!tabs.current()?.priv) rememberSource(file, wc.getURL(), wc.getTitle())
  savedToast(file, { label: 'Bearbeiten', run: () => { tabs.create(pathToFileURL(file).href, true) } })
}
async function exportTo(title: string, name: string, ext: string, produce: (file: string) => string): Promise<void> {
  const r = await dialog.showSaveDialog(win as never, { title, defaultPath: join(app.getPath('downloads'), name), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] })
  if (r.canceled || !r.filePath) return
  try { writeFileSync(r.filePath, produce(r.filePath)); toast({ id: 'exp' + Date.now(), text: `Gespeichert: ${basename(r.filePath)}`, done: true, ok: false }) }
  catch (e) { toast({ id: 'exp' + Date.now(), text: `Export fehlgeschlagen: ${e instanceof Error ? e.message : 'Datei nicht schreibbar'}`, done: true, ok: false }) }
}

const saveReadLater = () => data.write('readlater.json', JSON.stringify(readLater))
const saveSnoozed = () => data.write('snoozed.json', JSON.stringify(snoozed))
// Snooze: the page leaves now (closed, not forgotten) and opens again, in the background, when its time has come.
function snoozeTab(when: SnoozeWhen): void {
  const t = tabs.current()
  if (!t || t.priv || !/^https?:/i.test(t.url)) { toast({ id: 'snz' + Date.now(), text: 'Nur normale Webseiten lassen sich zurückstellen', done: true, ok: false }); return }
  const due = dueAt(when, new Date())
  snoozed = addSnooze(snoozed, { id: `${due}-${randomBytes(3).toString('hex')}`, url: t.url, title: t.customTitle || t.title, due, spaceId: t.spaceId })
  saveSnoozed()
  tabs.close(t.id, true)
  toast({ id: 'snz' + Date.now(), text: `Zurückgestellt bis ${dueLabel(due, new Date())}. Liste: „!“ in der Adressleiste`, done: true, ok: false })
}
// The address bar offers a page: open the connection to it now, so Enter finds it ready. Never for private tabs, never through the VPN, and the page's own session does the asking.
const preconnected = new Map<string, number>()
function warmUp(query: string, rows: Suggestion[]): Suggestion[] {
  try {
    if (!config.privacy.preconnect || config.privacy.vpn) return rows
    const cur = tabs.current()
    if (cur?.priv) return rows
    const origin = preconnectTarget(rows, query, Date.now(), preconnected)
    if (origin) connectTo(origin, cur?.spaceId)
  } catch { /* a speed-up only: never let it break the suggestions */ }
  return rows
}
// The command bar opens: most of the time a search follows, so the connection to the search engine is made now (no query is sent, Chrome does the same). Same rules as above.
function warmEngine(): void {
  try {
    const cur = tabs.current()
    if (cur?.priv) return
    const tpl = config.privacy.preconnect ? tabs.engineTemplate(cur?.spaceId) : ''
    if (tpl) preconnectOrigin(new URL(tpl.replace('%s', 'x')).href, cur?.spaceId)
  } catch { /* a speed-up only */ }
}
// Also used when the pointer rests on a sleeping tab or on a link. https only, once a minute per origin, with the session the tab will use.
function preconnectOrigin(url: string, spaceId?: string, own?: Electron.Session): void {
  try {
    if (!config.privacy.preconnect || config.privacy.vpn) return
    const origin = preconnectTarget([{ kind: 'history', title: '', url }], 'xxx', Date.now(), preconnected)
    if (origin) connectTo(origin, spaceId, own)
  } catch { /* a speed-up only */ }
}
function connectTo(origin: string, spaceId?: string, own?: Electron.Session): void {
  const sp = ws.spaces.find((s) => s.id === spaceId)
  const ses = own ?? (sp?.isolated ? session.fromPartition(`persist:space-${sp.id}`) : ui.webContents.session)
  ses.preconnect({ url: origin, numSockets: 1 })
}
// Cookies go to and come from the profile of the space in view, never the private one.
function cookieSession(): Electron.Session {
  const sp = ws.spaces.find((s) => s.id === tabs.currentSpace(ws.spaces[0]!.id))
  return session.fromPartition(sp?.isolated ? `persist:space-${sp.id}` : 'persist:main')
}
// Cookies marked with a space go to the space of that name if it keeps its own; they must never overwrite the shared logins.
const isolatedSpace = (name: string) => ws.spaces.find((s) => s.isolated && s.name === name)
async function setCookies(cookies: Cookie[], shared: () => Electron.Session): Promise<{ ok: number; refused: number; homeless: Set<string> }> {
  const homeless = new Set<string>()
  const jobs: { ses: Electron.Session; d: Electron.CookiesSetDetails }[] = []
  for (const c of cookies) {
    const sp = c.space ? isolatedSpace(c.space) : undefined
    if (c.space && !sp) { homeless.add(c.space); continue }
    const d = toSetDetails(c, Date.now())
    if (d) jobs.push({ ses: sp ? session.fromPartition(`persist:space-${sp.id}`) : shared(), d })
  }
  const done = await Promise.allSettled(jobs.map((j) => j.ses.cookies.set(j.d)))
  await Promise.all([...new Set(jobs.map((j) => j.ses))].map((s) => s.cookies.flushStore()))
  const ok = done.filter((r) => r.status === 'fulfilled').length
  return { ok, refused: jobs.length - ok, homeless }
}
const homelessText = (names: Set<string>): string => names.size ? ` Ausgelassen: ${[...names].join(', ')}. Space so nennen, „Eigene Cookies“ einschalten, neu importieren.` : ''
async function importCookies(load: () => Cookie[], from?: string): Promise<void> {
  try {
    const r = await setCookies(load(), cookieSession)
    toast({ id: 'ck' + Date.now(), text: `${r.ok} Cookies ${from ? `aus ${from} ` : ''}importiert${r.refused ? `, ${r.refused} abgelehnt` : ''}. Seite neu laden.${homelessText(r.homeless)}`, done: true, ok: false })
  } catch (e) {
    toast({ id: 'ck' + Date.now(), text: `Cookie-Import fehlgeschlagen: ${e instanceof Error ? e.message : 'Datei nicht lesbar'}`, done: true, ok: false })
  }
}
// Logins of the shared session and of every space with its own cookies. Never the private one.
function loginSessions(): { space?: string; ses: Electron.Session }[] {
  return [{ ses: session.fromPartition('persist:main') }, ...ws.spaces.filter((s) => s.isolated).map((s) => ({ space: s.name, ses: session.fromPartition(`persist:space-${s.id}`) }))]
}
async function exportLogins(): Promise<void> {
  const r = await askBox({ type: 'warning', buttons: ['Abbrechen', 'Alles', 'Nur Cookies'], defaultId: 0, cancelId: 0, message: 'Anmeldungen unverschlüsselt speichern?', detail: 'Wer die Datei hat, ist auf deinen Websites als du angemeldet. Gib sie nicht weiter und lösche sie nach dem Import.\n\n„Alles“: Cookies und Website-Speicher, für ein anderes Gusearch.\n„Nur Cookies“: Format der Cookie-Editoren.' })
  if (r.response === 0) return
  const all = r.response === 1
  const cookies: object[] = []
  const storage: { space?: string; files: StorageFiles }[] = []
  let skipped = 0
  for (const { space, ses } of loginSessions()) {
    cookies.push(...(await ses.cookies.get({})).map((c) => ({ ...c, ...(space && { space }) })))
    if (!all || !ses.storagePath) continue
    ses.flushStorageData()
    await new Promise((done) => setTimeout(done, 500)) // flushStorageData does not say when it is done
    const read = readStorage(ses.storagePath)
    skipped += read.skipped
    storage.push({ ...(space && { space }), files: read.files })
  }
  if (skipped) toast({ id: 'lgs' + Date.now(), text: `${skipped} große Website-Speicher bleiben außen vor`, done: true, ok: false })
  await exportTo('Anmeldungen exportieren', all ? 'logins.json' : 'cookies.json', 'json', () => JSON.stringify(all ? { gusearch: 'logins', version: 1, cookies, storage } : cookies))
}
async function importLogins(file: string): Promise<void> {
  let text: string
  let storage: { space?: unknown; files?: unknown }[]
  try {
    if (statSync(file).size > 450_000_000) throw new Error('Datei zu groß')
    text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
    const json: unknown = text.trimStart().startsWith('{') ? JSON.parse(text) : null
    const s = (json as { storage?: unknown } | null)?.storage
    storage = Array.isArray(s) ? s.filter((x) => !!x && typeof x === 'object') : []
  } catch (e) {
    toast({ id: 'ck' + Date.now(), text: `Import fehlgeschlagen: ${e instanceof Error ? e.message : 'Datei nicht lesbar'}`, done: true, ok: false })
    return
  }
  if (!storage.length) return importCookies(() => parseCookies(text))
  const ask = await askBox({ type: 'warning', buttons: ['Abbrechen', 'Importieren und neu starten'], defaultId: 0, cancelId: 0, message: 'Anmeldungen übernehmen?', detail: 'Der Website-Speicher dieses Profils wird durch den aus der Datei ersetzt. Gusearch startet danach neu. Nimm nur Dateien, die du selbst exportiert hast.' })
  if (ask.response !== 1) return
  try {
    const r = await setCookies(parseCookies(text), () => session.fromPartition('persist:main'))
    const parts = storage.flatMap(({ space, files }) => {
      const sp = typeof space === 'string' ? isolatedSpace(space) : undefined
      if ((space && !sp) || !files || typeof files !== 'object') { if (typeof space === 'string') r.homeless.add(space); return [] }
      return [{ partition: sp ? `space-${sp.id}` : 'main', files: files as StorageFiles }]
    })
    stageStorage(app.getPath('userData'), parts)
    if (r.homeless.size) await askBox({ type: 'info', message: 'Nicht alles übernommen', detail: homelessText(r.homeless).trim() })
    restart(profiles.active)
  } catch (e) {
    toast({ id: 'ck' + Date.now(), text: `Import fehlgeschlagen: ${e instanceof Error ? e.message : 'Datei nicht lesbar'}`, done: true, ok: false })
  }
}
// Chrome, Edge and Brave keep their cookies to themselves, but they hand them to an extension the user installs there.
// The folder to drag over there carries the one-time key, so there is nothing to type.
let cookieBridge: Bridge | undefined
const extensionDir = () => join(app.getPath('userData'), 'umzug', 'Gusearch Umzug') // alone in its folder, so it cannot be missed
async function startCookieBridge(): Promise<{ ok: boolean; error?: string }> {
  try {
    const target = cookieSession()
    const source = join(__dirname, 'chrome-export')
    const dir = extensionDir()
    mkdirSync(dir, { recursive: true })
    for (const f of readdirSync(source)) writeFileSync(join(dir, f), readFileSync(join(source, f))) // file by file: cpSync cannot read out of app.asar
    cookieBridge?.close()
    const bridge = await openBridge(async (json) => {
      const r = await setCookies(parseCookies(json), () => target)
      toast({ id: 'ck' + Date.now(), text: `${r.ok} Cookies übernommen${r.refused ? `, ${r.refused} abgelehnt` : ''}`, done: true, ok: false })
      return r.ok
    })
    cookieBridge = bridge
    writeFileSync(join(dir, 'ziel.json'), JSON.stringify({ code: bridge.code }))
    void bridge.done.then(() => { if (cookieBridge === bridge) rmSync(join(dir, 'ziel.json'), { force: true }) })
    return { ok: true }
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Geht gerade nicht' } }
}
function wakeSnoozed(): void {
  const { due, rest } = takeDue(snoozed, Date.now())
  if (!due.length) return
  snoozed = rest
  saveSnoozed()
  inNormalWindow(() => { for (const s of due) tabs.create(s.url, false, s.title, s.spaceId ? { spaceId: s.spaceId } : undefined) })
  toast({ id: 'snzback' + Date.now(), text: due.length === 1 ? `Zurück: ${due[0]!.title || due[0]!.url}` : `${due.length} zurückgestellte Tabs sind wieder da`, done: true, ok: false })
}
// Screen time: every 10 s the active page of a focused window earns 10 s, unless the computer has been idle for two minutes. Never private tabs, never a host without history.
function tickUsage(): void {
  if (!config.privacy.screen_time || !win || win.isDestroyed() || !win.isFocused() || win.isMinimized()) return
  if (powerMonitor.getSystemIdleTime() > 120) return
  const t = tabs.current()
  const host = t && !t.priv ? hostOf(t.url).replace(/^www\./, '') : ''
  if (!host || !/^https?:/i.test(t!.url) || noHistoryHosts.some((h) => hostMatches(host, h))) return
  usage = addTime(usage, host, 10, new Date())
  usageDirty = true
}
function syncUsageTimer(): void {
  const shouldTrack = config.privacy.screen_time && !!win && !win.isDestroyed() && win.isFocused() && !win.isMinimized()
  if (shouldTrack && !usageTimer) {
    usageTimer = setInterval(tickUsage, 10_000)
    usageTimer.unref()
  } else if (!shouldTrack && usageTimer) {
    clearInterval(usageTimer)
    usageTimer = undefined
  }
}
const saveUsage = (): void => { if (usageDirty) { usageDirty = false; data.write('usage.json', JSON.stringify(usage)) } }
function showScreenTime(): void {
  const day = dayKey(new Date())
  const top = topHosts(usage, day, 3)
  const text = !config.privacy.screen_time ? 'Bildschirmzeit ist aus (privacy.screen_time in config.toml)'
    : totalOf(usage[day]) < 60 ? 'Heute noch keine Bildschirmzeit gezählt'
      : `Heute ${formatSpan(totalOf(usage[day]))} · ${top.map((x) => `${x.host} ${formatSpan(x.seconds)}`).join(' · ')}`
  toast({ id: 'st' + Date.now(), text, done: true, ok: false })
}
let undoBatch = 0 // how many tabs the undo button of the toast brings back (a tidy-up closes several at once)
function addToReadLater(url: string, title: string, quiet = false): void {
  if (!/^https?:/i.test(url)) return
  readLater = addRead(readLater, url, title, Date.now())
  saveReadLater()
  if (!quiet) toast({ id: 'rl' + Date.now(), text: 'Auf der Leseliste. Anzeigen: „+“ in der Adressleiste', done: true, ok: false })
}
// Tasks, countdown, weather place and note blocks live in the shell's storage; this copy is what travels.
const widgetValues = (v: unknown): Record<string, string> => (v && typeof v === 'object'
  ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter((e): e is [string, string] => /^(widget|note):/.test(e[0]) && typeof e[1] === 'string' && e[1].length < 100_000).sort())
  : {})
function storedWidgets(): Record<string, string> | null {
  try { const t = data.read('widgets.json'); return t ? widgetValues(JSON.parse(t)) : null } catch { return null }
}
function forgetHistory(n: number, what: string): void {
  data.saveHistory()
  if (n) sync?.allowDelete('history')
  toast({ id: 'fh' + Date.now(), text: n ? `${n} Einträge ${what} gelöscht` : `Nichts ${what} gefunden`, done: true, ok: false })
}

// Memory per tab in MB, for the "%" list. Tabs of one site can share a process: then they show the same number.
// Small pictures of tabs that were left, for the card when the pointer rests on a tab. In memory only, a few KB each, gone with the tab.
const thumbs = new Map<number, string>()
const PAGE_ONLY = new Set(['copy_markdown','screenshot', 'screenshot_region', 'save_pdf', 'dusk', 'hide_element', 'reset_hidden', 'reader', 'pip', 'translate', 'archive', 'read_later', 'site_root'])
function takeThumb(id: number, wc: Electron.WebContents): void {
  if (!wc || wc.isDestroyed()) return // a page that closed itself leaves its view without one
  if (config.appearance.fast_mode) return // no tab card there, so no picture to make
  void wc.capturePage(undefined, { stayHidden: true }).then((img) => {
    if (img.isEmpty()) return
    // Shrinking and encoding costs a few ms in the main process: after the switch, not inside it.
    setImmediate(() => {
      thumbs.set(id, `data:image/jpeg;base64,${img.resize({ width: 280, quality: 'good' }).toJPEG(60).toString('base64')}`)
      if (thumbs.size > 60) thumbs.delete(thumbs.keys().next().value as number)
    })
  }).catch(() => {})
}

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
  void askBox({ type: 'question', buttons: ['Öffnen', 'Abbrechen'], defaultId: 1, cancelId: 1, noLink: true, title: 'Andere App öffnen?', message: `Diese Seite möchte „${schemeName(url)}“ öffnen.`, detail: shown })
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
// Opening an extension in the Web Store asks once per session, in the shell's own prompt bar, whether to install it;
// the menu entry asks again. Leaving the page or the tab takes the question away.
const offered = new Set<string>()
function offerExtension(url: string, wc: Electron.WebContents | null, again = false): void {
  if (!wc || wc !== tabs.currentWc()) return
  const found = storeExtension(url)
  const perm = `install:${found}`
  for (const [id, p] of pendingPerms) if (p.shell === here && p.perm.startsWith('install:') && (p.perm !== perm || again)) { pendingPerms.delete(id); send('permission', { id, origin: '', text: '' }) }
  if (!found || (!again && offered.has(found)) || ext.list().some((e) => e.id === found)) return
  offered.add(found)
  const id = ++permSeq
  // priv: the answer is not a site permission and is never written down
  pendingPerms.set(id, { cb: (ok) => { if (ok) void installOffered(found) }, wcId: wc.id, origin: url, perm, priv: true, shell: here })
  send('permission', { id, origin: url, text: 'Diese Erweiterung installieren?', install: true } satisfies PermissionPrompt)
}
async function installOffered(extId: string): Promise<void> {
  const id = 'extins' + Date.now()
  toast({ id, text: 'Erweiterung' })
  const done = await ext.install(extId)
  loadBlocks(); sendConfig()
  const name = ext.list().find((e) => e.id === extId)?.name ?? 'Erweiterung'
  toast({ id, text: done.ok ? `${name} installiert` : done.error ?? 'Installation fehlgeschlagen', done: true, ok: false })
}

// Extensions of another browser on this PC are installed again from the Chrome Web Store, after one question.
async function importExtensions(): Promise<void> {
  const say = (text: string) => toast({ id: 'extimp' + Date.now(), text, done: true, ok: false })
  const have = new Set(ext.list().map((e) => e.id))
  const found = browserImport.detect().map((src) => ({ src, list: browserImport.extensionsOf(src).filter((e) => !have.has(e.id)) })).filter((x) => x.list.length)
  if (!found.length) return say('Keine weiteren passenden Erweiterungen in anderen Browsern gefunden')
  const pick = found.length === 1 ? 0 : (await askBox({
    type: 'question', message: 'Erweiterungen aus welchem Browser?', buttons: ['Abbrechen', ...found.map((x) => `${x.src.name} (${x.list.length})`)], cancelId: 0, noLink: true,
  })).response - 1
  const from = found[pick]
  if (!from) return
  const ok = await askBox({
    type: 'question', buttons: ['Abbrechen', 'Installieren'], defaultId: 0, cancelId: 0, noLink: true,
    message: `${from.list.length} Erweiterungen aus ${from.src.name} installieren?`,
    detail: `${from.list.map((e) => e.name).join('\n')}\n\nSie werden neu aus dem Chrome Web Store geladen. Ihre Einstellungen und Anmeldungen kommen nicht mit.`,
  })
  if (ok.response !== 1) return
  let done = 0
  for (const e of from.list) if ((await ext.install(e.id)).ok) done++
  loadBlocks(); sendConfig(); applyShellCss()
  say(`${done} von ${from.list.length} Erweiterungen installiert`)
}

async function runCommand(id: string): Promise<void> {
  const wc = tabs.currentWc()
  const host = hostOf(wc?.getURL() ?? '')
  const intent = intentOf(id)
  if (intent) { setScreen('browse'); startIntent(intent); return }
  if (ALL_COMMANDS.some((c) => c.id === id && c.action)) { setScreen('browse'); run(id as ActionName); return }
  setScreen('browse')
  if (PAGE_ONLY.has(id) && !/^(https?|file):/i.test(tabs.current()?.url ?? '')) { tell('Das geht nur auf einer Webseite'); return }
  if (id.startsWith('read:')) { // a row of the reading list: open it and take it off
    const u = id.slice(5)
    readLater = removeRead(readLater, u)
    saveReadLater()
    tabs.create(u, true)
    return
  }
  if (id.startsWith('snz:')) { // a row of the snoozed list: bring it back now
    const s = snoozed.find((x) => x.id === id.slice(4))
    if (s) { snoozed = snoozed.filter((x) => x !== s); saveSnoozed(); tabs.create(s.url, true, s.title, s.spaceId ? { spaceId: s.spaceId } : undefined) }
    return
  }
  if (id.startsWith('sleep:')) { // a row of the memory list
    const n = Number(id.slice(6))
    toast({ id: 'slp' + Date.now(), text: tabs.sleep(n) ? 'Tab schläft jetzt' : 'Der Tab vorne bleibt wach', done: true, ok: false })
    return
  }
  if (id.startsWith('memory:')) return
  if (id.startsWith('dl:')) { // a downloaded file from the command bar: only files that are on the download list
    const p = id.slice(3)
    if (downloads.some((d) => d.path === p)) shell.showItemInFolder(p)
    return
  }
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
      if (t && /^https?:/i.test(t.url)) tabs.create(translatedPageUrl(config.search.translate, t.url, config.appearance.language), true, '', { afterTabId: t.id })
      return
    }
    case 'archive': { const t = tabs.current(); const u = t && archiveUrl(t.url); if (u) tabs.create(u, true, '', { afterTabId: t!.id }); return }
    case 'read_later': { const t = tabs.current(); if (t) addToReadLater(t.url, t.title); return }
    case 'read_list': setScreen('command', '+ '); return
    case 'snooze_hour': case 'snooze_evening': case 'snooze_tomorrow': case 'snooze_weekend': case 'snooze_week': snoozeTab(id.slice(7) as SnoozeWhen); return
    case 'snooze_list': setScreen('command', '! '); return
    case 'performance': setScreen('settings'); send('settings-page', 'performance'); return
    case 'today': setScreen('settings'); send('library', 'today'); return
    case 'intent_start': setScreen('command', 'wozu: '); return
    case 'intent_done': finishIntent(); return
    case 'shrink': await shrink(); return
    case 'screen_time': showScreenTime(); return
    case 'memory': setScreen('command', '% '); return
    case 'tabs_loud': setScreen('command', '@laut '); return
    case 'tabs_asleep': setScreen('command', '@schlaf '); return
    case 'tabs_dupes': setScreen('command', '@doppelt '); return
    case 'history_hour': forgetGone(); forgetSources((s) => (s.ts ?? 0) >= Date.now() - 3_600_000); forgetHistory(data.history.removeSince(Date.now() - 3_600_000), 'der letzten Stunde'); return
    case 'history_today': forgetGone(); forgetSources((s) => (s.ts ?? 0) >= new Date().setHours(0, 0, 0, 0)); forgetHistory(data.history.removeSince(new Date().setHours(0, 0, 0, 0)), 'von heute'); return
    case 'history_site': if (host) { forgetGone(); forgetSources((s) => hostOf(s.url) === host); forgetHistory(data.history.removeHost(host), `von ${host}`) } return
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
    case 'mute_all': {
      const loud = tabs.list().filter((t) => !t.muted)
      for (const t of loud) tabs.toggleMute(t.id)
      tell(loud.length ? `${loud.length} ${loud.length === 1 ? 'Tab' : 'Tabs'} stumm` : 'Alle Tabs sind schon stumm')
      return
    }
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
        const pinned = pinImported(parseBookmarks(text, Date.now()))
        send('toast', { id: 'imp' + Date.now(), text: `${m.added} Lesezeichen importiert, ${pinned} angepinnt`, done: true, ok: false })
      } catch (e) {
        send('toast', { id: 'imp' + Date.now(), text: `Import fehlgeschlagen: ${e instanceof Error ? e.message : 'Datei nicht lesbar'}`, done: true, ok: false })
      }
      return
    }
    case 'import_cookies_firefox': {
      const src = browserImport.detect().find((x) => x.kind === 'firefox')
      await importCookies(() => { if (!src) throw new Error('Kein Firefox oder Zen auf diesem PC gefunden'); return browserImport.readCookies(src) }, src?.name)
      return
    }
    case 'import_cookies_extension': setScreen('settings'); send('cookie-guide'); return
    case 'import_cookies': {
      const r = await dialog.showOpenDialog(win as never, { title: 'Anmeldungen oder Cookies importieren', properties: ['openFile'], filters: [{ name: 'JSON oder cookies.txt', extensions: ['json', 'txt', '*'] }] })
      const file = r.filePaths[0]
      if (r.canceled || !file) return
      await importLogins(file)
      return
    }
    case 'export_cookies': await exportLogins(); return
    case 'import_passwords': void importPasswords(); return
    case 'import_extensions': void importExtensions(); return
    case 'import_arc': {
      let file = findArcSidebar()
      if (!file) {
        const r = await dialog.showOpenDialog(win as never, { title: 'Arc-Datei StorableSidebar.json wählen', properties: ['openFile'], filters: [{ name: 'StorableSidebar.json', extensions: ['json'] }] })
        if (r.canceled || !r.filePaths[0]) return
        file = r.filePaths[0]
      }
      try {
        const text = readFileSync(file, 'utf8')
        if (text.length > 50_000_000) throw new Error('Datei zu groß')
        const arc = parseArcSidebar(text)
        if (!arc.length) throw new Error('Keine Spaces oder Tabs in der Datei gefunden')
        const preview = summarizeArcImport(arc)
        const choice = await askBox({
          type: 'info',
          title: 'Arc-Import prüfen',
          message: `${preview.spaces} Spaces, ${preview.pins} Pins und ${preview.openTabs} offene Tabs gefunden.`,
          detail: 'Spaces und Pins werden übernommen. Offene Tabs werden als Lesezeichen gespeichert, aber nicht geöffnet. Vorhandene Lesezeichen bleiben erhalten.',
          buttons: ['Übernehmen', 'Abbrechen'],
          defaultId: 0,
          cancelId: 1,
          noLink: true,
        })
        if (choice.response !== 0) return
        const r = applyArc(ws, arc)
        ws = r.w
        saveWorkspace()
        const m = mergeBookmarks(data.bookmarks.all(), r.open.map((p) => ({ u: p.url, t: p.title, ts: Date.now() })))
        data.bookmarks.load(m.list)
        data.saveBookmarks()
        pushTabs()
        toast({ id: 'arc' + Date.now(), text: `Arc übernommen: ${r.spaces} neue Spaces, ${r.pins} Pins, ${m.added} offene Tabs als Lesezeichen`, done: true, ok: false })
      } catch (e) {
        toast({ id: 'arc' + Date.now(), text: `Arc-Import fehlgeschlagen: ${e instanceof Error ? e.message : 'Datei nicht lesbar'}`, done: true, ok: false })
      }
      return
    }
    case 'export_tabs': await exportTo('Offene Tabs exportieren', 'tabs.html', 'html', () => bookmarksToHtml(tabs.list().filter((t) => !t.priv && /^https?:/i.test(t.url)).map((t) => ({ u: t.url, t: t.customTitle || t.title, ts: Date.now() })))); return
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
    case 'phone': return connectPhone()
    case 'screenshot_full': {
      if (!wc || !host) return
      let attachedHere = false
      try {
        if (!wc.debugger.isAttached()) { wc.debugger.attach('1.3'); attachedHere = true }
        const res = await wc.debugger.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }) as { data: string }
        const buf = Buffer.from(res.data, 'base64')
        const file = uniquePath(app.getPath('downloads'), `Gusearch ${fileSafe(host)} voll ${stamp()}.png`)
        writeFileSync(file, buf)
        capturedToast(file, wc)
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
      if (g) typeInShell('group-rename', { id: g, name: '' })
      return
    }
    case 'rename_tab': {
      const t = tabs.current()
      if (t) send('rename', { id: t.id, title: t.customTitle || t.title || '' })
      return
    }
    case 'tidy': {
      const sp = tabs.current()?.spaceId ?? ws.spaces[0]!.id
      const plan = planTidy(tabs.tidyView(sp), Date.now(), config.tabs.tidy_after_hours)
      if (!tidyTotal(plan)) { toast({ id: 'tidy' + Date.now(), text: tidyText(plan), done: true, ok: false }); return }
      for (const id of plan.stale) { const t = tabs.list().find((x) => x.id === id); if (t) addToReadLater(t.url, t.customTitle || t.title, true) }
      const all = [...plan.duplicates, ...plan.blanks, ...plan.stale]
      const closable = all.filter((id) => { const t = tabs.list().find((x) => x.id === id); return t && t.url !== 'about:blank' }).length // blank tabs leave nothing to undo
      for (const id of all) tabs.close(id, true)
      undoBatch = closable
      send('toast', { id: 'closed', text: tidyText(plan), done: true, ok: false, undo: closable > 0 })
      return
    }
    case 'export_look': {
      const themeName = config.appearance.theme_css
      const files = (() => { try { return readdirSync(data.path('blocks')).filter((f) => f.endsWith('.toml')).slice(0, 40) } catch { return [] as string[] } })()
      const pack = packLook({
        name: 'Mein Design', styles: blockList.filter((b) => b.enabled && b.type === 'style').map((b) => b.id), appearance: config.appearance as unknown as Record<string, unknown>, startBackground: config.start.background,
        theme: themeName ? { name: themeName, css: data.read(`themes/${themeName}.css`) ?? '' } : undefined,
        customCss: data.read('custom.css') ?? '',
        blocks: files.flatMap((f) => { const t = data.read(`blocks/${f}`); return t ? [{ id: f.slice(0, -5), toml: t }] : [] }),
      })
      await exportTo('Design exportieren', 'mein-design.gusearch-look.json', 'json', () => JSON.stringify(pack, null, 1))
      return
    }
    case 'import_look': {
      const r = await dialog.showOpenDialog(win as never, { title: 'Design importieren', properties: ['openFile'], filters: [{ name: 'Gusearch-Design', extensions: ['json'] }] })
      const f = r.filePaths[0]
      if (r.canceled || !f) return
      let text = ''
      try { text = readFileSync(f, 'utf8').slice(0, 2_000_000) } catch { toast({ id: 'lk' + Date.now(), text: 'Datei nicht lesbar', done: true, ok: false }); return }
      const u = unpackLook(text)
      if (!u.ok) { toast({ id: 'lk' + Date.now(), text: u.error, done: true, ok: false }); return }
      const ask = await askBox({ type: 'question', buttons: ['Übernehmen', 'Abbrechen'], defaultId: 1, cancelId: 1, title: 'Design importieren', message: `Design „${u.pack.name}“ übernehmen?`, detail: `Enthält: ${u.summary}. Deine jetzigen Einstellungen für Aussehen werden überschrieben. Eigenes CSS wird vorher als custom.css.bak-… gesichert. Die Datei kann nur Aussehen enthalten, keine Skripte.` })
      if (ask.response !== 0) return
      let next = configText
      const pack = u.pack
      for (const [k, v] of Object.entries(pack.appearance)) next = patchToml(next, 'appearance', k, v)
      if (pack.startBackground) next = patchToml(next, 'start', 'background', pack.startBackground)
      next = patchToml(next, 'appearance', 'theme_css', pack.theme?.name ?? '') // a design without a theme must not keep yours
      const check = loadConfig(next)
      if (check.syntaxError || check.issues.some((i) => i.level === 'error')) { toast({ id: 'lk' + Date.now(), text: `Die Datei enthält ungültige Werte: ${check.issues.find((i) => i.level === 'error')?.message ?? 'Syntax'}`, done: true, ok: false }); return }
      try {
        if (pack.theme) { mkdirSync(data.path('themes'), { recursive: true }); writeFileSync(data.path(`themes/${pack.theme.name}.css`), pack.theme.css) }
        const mine = data.read('custom.css') ?? ''
        if (mine.replace(/\/\*[\s\S]*?\*\//g, '').trim() && mine !== pack.customCss) writeFileSync(data.path(`custom.css.bak-${Date.now()}`), mine)
        if (pack.customCss || mine) writeFileSync(data.path('custom.css'), pack.customCss ?? '')
        if (pack.blocks.length) { mkdirSync(data.path('blocks'), { recursive: true }); for (const b of pack.blocks) writeFileSync(data.path(`blocks/${b.id}.toml`), b.toml) }
      } catch (e) { toast({ id: 'lk' + Date.now(), text: `Schreiben fehlgeschlagen: ${e instanceof Error ? e.message : 'Datei'}`, done: true, ok: false }); return }
      data.write('config.toml', next)
      applyConfigText(next)
      loadBlocks()
      // The sender's style blocks replace yours; other blocks stay, and the ones in the file are added.
      const styles = pack.styles
      const keep = styles ? enabledBlocks().filter((id) => blockList.find((b) => b.id === id)?.type !== 'style') : enabledBlocks()
      const add = pack.blocks.map((b) => b.id).filter((id) => !styles || blockList.find((b) => b.id === id)?.type !== 'style')
      if (pack.blocks.length || styles) saveBlocks([...new Set([...keep, ...add, ...(styles ?? [])])], hiddenParts())
      loadBlocks(); sendConfig(); applyShellCss()
      toast({ id: 'lk' + Date.now(), text: `Design „${pack.name}“ übernommen`, done: true, ok: false })
      return
    }
    case 'summarize': {
      const cur = tabs.current()
      if (!config.ai.enabled || !config.ai.key) { toast({ id: 'ai' + Date.now(), text: 'Zusammenfassen ist aus. In config.toml unter [ai] einschalten und einen Schlüssel eintragen', done: true, ok: false }); return }
      if (!wc || !cur || cur.priv || !/^https?:/i.test(cur.url)) { toast({ id: 'ai' + Date.now(), text: 'Nur normale Webseiten lassen sich zusammenfassen (nicht private Tabs)', done: true, ok: false }); return }
      const txt = await wc.executeJavaScript(EXTRACT_TEXT, true).catch(() => '') as string
      if (!txt || txt.length < 200) { toast({ id: 'ai' + Date.now(), text: 'Zu wenig Text auf dieser Seite', done: true, ok: false }); return }
      toast({ id: 'aiw', text: 'Fasse zusammen …', done: true, ok: false })
      try {
        const req = buildRequest(config.ai, cur.title, cur.url, txt)
        const res = await net.fetch(req.url, { ...req.init, signal: AbortSignal.timeout(45_000) })
        const out = parseReply(res.status, await res.json().catch(() => null))
        if (!out.ok) { toast({ id: 'ai' + Date.now(), text: `Zusammenfassen fehlgeschlagen: ${out.error}`, done: true, ok: false }); return }
        const prev = pageNotes(notes, cur.url).find((n) => !n.quote)
        const put = putNote(notes, { id: prev?.id ?? newNoteId(Date.now()), text: `${prev?.text ? `${prev.text}\n\n` : ''}Zusammenfassung:\n${out.text}`, url: normalizePageKey(cur.url), title: cur.title, local: cur.priv || undefined }, Date.now())
        notes = put.store
        saveNotes()
        send('notes', buildNotesPayload())
      } catch (e) { toast({ id: 'ai' + Date.now(), text: `Zusammenfassen fehlgeschlagen: ${e instanceof Error ? e.message.split('\n')[0] : 'Netzwerkfehler'}`, done: true, ok: false }) }
      return
    }
    case 'focus_timer': {
      if (focusUntil > Date.now()) { endFocus('Fokus beendet'); return }
      focusUntil = Date.now() + config.focus.minutes * 60_000
      focusTimer = setTimeout(() => endFocus('Fokus vorbei. Gut gemacht.'), config.focus.minutes * 60_000)
      send('focus-set', true)
      toast({ id: 'focus' + Date.now(), text: `Fokus: ${config.focus.minutes} Minuten. Gesperrt: ${parseHosts(config.focus.block).slice(0, 3).join(', ')} …`, done: true, ok: false })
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
    case 'pin_split': {
      const pair = tabs.splitPair()
      const [a, b] = pair ? pair.map((i) => tabs.list().find((t) => t.id === i)) : []
      if (!a || !b || a.priv || a.pinId || !/^https?:/i.test(b.url)) { toast({ id: 'psp' + Date.now(), text: a?.pinId ? 'Der erste Tab ist schon ein Pin' : 'Erst eine geteilte Ansicht mit zwei Webseiten öffnen', done: true, ok: false }); return }
      const r = addSplitPin(ws, a.spaceId, a.url, a.title, b.url)
      if (!r) return
      ws = r.w
      tabs.setPin(a.id, r.pin.id)
      saveWorkspace()
      toast({ id: 'psp' + Date.now(), text: 'Beide Seiten sind jetzt ein Pin. Ein Klick öffnet sie nebeneinander', done: true, ok: false })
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
    case 'clear_history': {
      if (!await sure('Verlauf löschen?', 'Alle Einträge dieses Profils. Das lässt sich nicht rückgängig machen.', 'Löschen')) return
      data.history.clear(); data.saveHistory(); sync?.allowDelete('history'); usage = {}; usageDirty = true; saveUsage(); forgetGone(); forgetSources(() => true); tell('Verlauf gelöscht')
      return
    }
    case 'clear_data': { // cookies and cache only: a wider wipe would also take the extensions' own storage
      if (!await sure('Cookies und Cache löschen?', 'Du wirst auf allen Websites abgemeldet.', 'Löschen')) return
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
    case 'view_phone':
    case 'view_tablet': {
      if (!wc) return
      const size = { width: id === 'view_phone' ? 390 : 820, height: id === 'view_phone' ? 844 : 1180 }
      const scale = Math.min(1, (win.getContentBounds().height - 80) / size.height)
      wc.enableDeviceEmulation({ screenPosition: 'desktop', screenSize: size, viewPosition: { x: 0, y: 0 }, viewSize: size, deviceScaleFactor: 0, scale })
      return
    }
    case 'view_reset': wc?.disableDeviceEmulation(); return
    case 'screenshot': {
      if (!wc) return
      const img = await wc.capturePage()
      const file = uniquePath(app.getPath('downloads'), `Gusearch ${fileSafe(host || 'Datei')} ${stamp()}.png`)
      try { writeFileSync(file, img.toPNG()) } catch { tell('Bild nicht gespeichert: Der Download-Ordner ist nicht beschreibbar'); return }
      void clipboard.write([new ClipboardItem({ 'image/png': new Blob([new Uint8Array(img.toPNG())], { type: 'image/png' }) })]).catch(() => {}) // the file is saved either way
      capturedToast(file, wc)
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
      capturedToast(file, wc)
      return
    }
    case 'video_note': { if (wc) await videoNote(wc); return }
    case 'open_source': openSource(); return
    case 'save_pdf': {
      if (!wc) return
      const file = uniquePath(app.getPath('downloads'), `Gusearch ${fileSafe(host || 'Datei')} ${stamp()}.pdf`)
      try {
        await pending('PDF wird erstellt …', pdfRenderAll(wc).then(async () => writeFileSync(file, await wc.printToPDF({ printBackground: true }))))
        savedToast(file)
      } catch { tell('PDF nicht gespeichert') }
      return
    }
    case 'export_bookmarks': await exportTo('Lesezeichen exportieren', 'lesezeichen.html', 'html', () => bookmarksToHtml(data.bookmarks.all())); return
    case 'add_keyword': {
      const url = tabs.current()?.url ?? ''
      let found: { template: string; name: string } | null = null
      try { found = await wc?.executeJavaScript(OPENSEARCH, true) as { template: string; name: string } | null } catch { found = null }
      const tpl = found ? templateFromOpenSearch(found.template) : null
      if (!tpl || !/^https:/i.test(url)) { toast({ id: 'kw' + Date.now(), text: 'Diese Website bietet keine Suche an, die sich übernehmen lässt. Eigene Kürzel stehen in config.toml unter [[keywords]]', done: true, ok: false }); return }
      const key = suggestKey(hostOf(url), config.keywords)
      if (config.keywords.some((k) => k.url === tpl)) { toast({ id: 'kw' + Date.now(), text: `Dafür gibt es schon ein Kürzel: ${config.keywords.find((k) => k.url === tpl)!.key}`, done: true, ok: false }); return }
      const next = `${configText.replace(/\s*$/, '')}\n\n[[keywords]]\nkey = "${key}"\nurl = "${tpl.replace(/["\\]/g, '')}"\n`
      const r = loadConfig(next)
      if (r.syntaxError) { toast({ id: 'kw' + Date.now(), text: 'config.toml hat einen Fehler, Kürzel nicht gespeichert', done: true, ok: false }); return }
      data.write('config.toml', next)
      applyConfigText(next)
      toast({ id: 'kw' + Date.now(), text: `Kürzel „${key}“ angelegt: in der Adressleiste „${key} Suchbegriff“ tippen`, done: true, ok: false })
      return
    }
    case 'export_collected': await exportTo('Gesammelt exportieren', 'gesammelt.md', 'md', () => collectedMarkdown(keptRows())); return
    case 'export_history': await exportTo('Verlauf exportieren', 'verlauf.json', 'json', () => historyToJson(data.history.all())); return
    case 'duplicate_tab': if (tabs.active !== null) tabs.duplicate(tabs.active); return
    case 'close_others': if (tabs.active !== null) tabs.closeOthers(tabs.active); return
    case 'mute_tab': if (tabs.active !== null) tabs.toggleMute(tabs.active); return
    case 'reader': void wc?.executeJavaScript(READER, true).then((r) => { if (r === 'none') tell('Hier gibt es keinen Artikel für die Leseansicht') }).catch(() => {}); return
    case 'split': if (!tabs.toggleSplit()) send('toast', { id: 'spl' + Date.now(), text: 'Für die geteilte Ansicht braucht es einen zweiten Tab im selben Space', done: true, ok: false }); return
    case 'pip': void wc?.executeJavaScript(PIP, true).then((r) => { if (r === 'none') tell('Auf dieser Seite läuft kein Video') }).catch(() => {}); return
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
  // `id: 'tile:<icon>'` makes the shell draw the entry as a large button (main/menus.ts). Both leave the address bar in their normal state.
  const tile = (icon: string, label: string, key: 'vpn' | 'blocker'): Electron.MenuItemConstructorOptions => {
    const on = config.privacy[key]
    return { id: `tile:${icon}`, label, sublabel: on ? 'An' : 'Aus', type: 'checkbox', checked: on, click: () => void setConfigValue('privacy', key, !on) }
  }
  return Menu.buildFromTemplate([
    tile('vpn', 'VPN', 'vpn'),
    tile('shield', 'Werbeblocker', 'blocker'),
    { type: 'separator' },
    item('Neuer Tab', 'new_tab'),
    item('Privates Fenster', 'private_tab'),
    item('Geschlossenen Tab wiederherstellen', 'reopen_tab'),
    { type: 'separator' },
    { label: 'Ablage', submenu: [
      item(cur && data.bookmarks.has(cur.url) ? 'Lesezeichen entfernen' : 'Diese Seite als Lesezeichen', 'bookmark', web),
      { label: 'Alle Lesezeichen anzeigen', click: () => { setScreen('settings'); send('library', 'bookmark') } },
      { label: 'Behalten', click: () => { setScreen('settings'); send('library', 'collected') } },
      { label: 'Heute', click: () => { setScreen('settings'); send('library', 'today') } },
      { label: 'Sitzungen', click: () => { setScreen('settings'); send('library', 'snapshot') } },
      { type: 'separator' },
      cmd('Lesezeichen importieren …', 'import_bookmarks', true),
      cmd('Lesezeichen exportieren …', 'export_bookmarks', true),
      cmd('Offene Tabs exportieren …', 'export_tabs', true),
      cmd('Aus Arc importieren …', 'import_arc', true),
      cmd('Passwörter aus CSV importieren …', 'import_passwords', true),
    ] },
    passwordMenu(),
    { label: 'Erweiterungen', submenu: [
      { label: 'Erweiterungen verwalten …', click: () => { setScreen('settings'); send('settings-page', 'erweiterungen') } },
      { label: 'Chrome Web Store öffnen', click: () => { setScreen('browse'); tabs.ensureView(tabs.create('https://chromewebstore.google.com/', true)) } },
      { label: 'Diese Erweiterung installieren …', enabled: !!storeExtension(cur?.url ?? ''), click: () => offerExtension(cur?.url ?? '', tabs.currentWc() ?? null, true) },
      { type: 'separator' },
      cmd('Erweiterungen aus anderem Browser …', 'import_extensions', true),
    ] },
    item('Verlauf', 'library'),
    item('Downloads', 'downloads'),
    item('Neue Notiz', 'new_note'),
    item('Notizen und Markierungen', 'notes', web),
    { type: 'separator' },
    { label: 'Zoom', submenu: [item('Vergrößern', 'zoom_in', web), item('Verkleinern', 'zoom_out', web), item('Zurücksetzen', 'zoom_reset', web), { type: 'separator' }, item('Vollbild', 'fullscreen')] },
    item('Auf der Seite suchen …', 'find', web),
    item('Drucken …', 'print', web),
    { label: 'Mehr', submenu: [
      item('Seite speichern unter …', 'save_page', web),
      cmd('Bildschirmfoto', 'screenshot'),
      cmd('Als PDF speichern', 'save_pdf'),
      cmd('Leseansicht', 'reader'),
      cmd('Seite übersetzen', 'translate'),
      cmd('QR-Code dieser Seite', 'qr_code'),
      cmd('Handy verbinden …', 'phone', true),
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
  const cur = tabs.current()
  const choose = (section: string, key: string, options: [string, string][], now: string): Electron.MenuItemConstructorOptions[] =>
    options.map(([label, value]) => ({ label, type: 'radio', checked: value === now, click: () => setConfigValue(section, key, value) }))
  return Menu.buildFromTemplate([
    { label: 'Neuer Tab', ...accelOf('new_tab'), click: () => run('new_tab') },
    { label: 'Neues privates Fenster', ...accelOf('private_tab'), click: () => run('private_tab') },
    { label: 'Neue Notiz', ...accelOf('new_note'), click: () => run('new_note') },
    { label: 'Neue Tab-Gruppe', enabled: !!cur && !cur.priv && !cur.pinId && !cur.groupId, click: () => void runCommand('group_tab') },
    { type: 'separator' },
    { label: 'Geschlossenen Tab wiederherstellen', ...accelOf('reopen_tab'), enabled: tabs.recentlyClosed(1).length > 0, click: () => run('reopen_tab') },
    { label: 'Alle Tabs als Lesezeichen speichern', click: () => void runCommand('bookmark_all') },
    { type: 'separator' },
    { label: 'Layout anpassen …', click: () => setScreen('layout') },
    { label: 'Seitenleiste ein/aus', ...accelOf('toggle_sidebar'), click: () => send('sidebar') },
    { type: 'separator' },
    { label: 'Tab-Leiste', submenu: choose('appearance', 'layout', [['Links', 'left'], ['Rechts', 'right'], ['Schmal (nur Symbole)', 'compact'], ['Oben', 'top']], a.layout) },
    { label: 'Farbschema', submenu: choose('appearance', 'theme', [['Hell', 'light'], ['Dunkel', 'dark'], ['System', 'system']], a.theme) },
    { label: 'Fenstermaterial', submenu: choose('appearance', 'style', [['Fest', 'solid'], ['Aero', 'aero'], ['Mica', 'mica'], ['Acrylic', 'acrylic']], a.style) },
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
  statsTimer ??= setTimeout(saveStats, 20_000)
}

// ───── start page: quick links and a picture of the user's choice ─────
function startLinks(): StartLink[] {
  try { return parseStartLinks((JSON.parse(data.read('start.json') ?? '{}') as { links?: unknown }).links) } catch { return [] }
}
// The wallpaper travels to the UI as a data URL. Reading and encoding it on every call is megabytes of work in the main
// process; the file only changes when the user picks a picture, so the encoded copy stays until then.
let bgCache: { key: string; data: string } | null = null
function startBackground(): string | null {
  if (config.start.background !== 'image') return null
  try {
    const p = data.path('start-bg.jpg')
    const st = statSync(p)
    const key = `${st.mtimeMs}:${st.size}`
    if (bgCache?.key === key) return bgCache.data
    const encoded = `data:image/jpeg;base64,${readFileSync(p).toString('base64')}`
    bgCache = { key, data: encoded }
    return encoded
  } catch { bgCache = null; return null }
}
function startData(): StartData {
  return { links: startLinks(), bg: startBackground() }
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

// ───── connect a phone: a page in the home network, opened by QR code ─────
let phone: PhoneServer | undefined
const makePhone = (): PhoneServer => new PhoneServer({
  data: () => ({
    tabs: shells.filter((s) => !s.priv).flatMap((s) => s.tabs.list()).filter((t) => !t.priv).map((t) => ({ url: t.url, title: t.customTitle || t.title })),
    pins: ws.pins.map((p) => ({ url: p.url, title: p.title })),
    later: readLater.map((r) => ({ url: r.u, title: r.t })),
    bookmarks: data.bookmarks.all().map((b) => ({ url: b.u, title: b.t })),
  }),
  receive: (url) => { // not loaded until the user clicks it
    inNormalWindow(() => tabs.create(url, false))
    toast({ id: 'phone' + Date.now(), text: `Vom Handy empfangen: ${hostOf(url)}`, done: true, ok: false })
  },
})
async function connectPhone(): Promise<void> {
  const fail = (text: string): void => toast({ id: 'phone' + Date.now(), text, done: true, ok: false })
  const address = (process.env.GUS_TEST_PORT && process.env.GUS_PHONE_HOST) || pickLanHost(networkInterfaces())
  if (!address) return fail('Kein WLAN oder LAN gefunden')
  phone ??= makePhone()
  const url = await phone.start(address)
  const svg = url && qrSvg(url)
  if (!url || !svg) return fail('Verbindung fürs Handy konnte nicht starten')
  send('qr', { url, title: 'Handy verbinden', svg, phone: true })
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
    // never the notes of private tabs or of files on this disk (both are "local")
    notes: () => (config.api.notes ? notes.notes.filter((n) => !n.local).sort((a, b) => b.updated - a.updated).map(({ id, text, url, title, quote, updated }) => ({ id, text, url, title, quote, updated })) : null),
    tabs: () => readNormal(() => tabs.list().filter((t) => !t.priv).map((t) => ({ id: t.id, url: t.url, title: t.customTitle || t.title, active: t.id === tabs.active, sleeping: t.sleeping, space: ws.spaces.find((s) => s.id === t.spaceId)?.name ?? '' }))),
    open: (url, active) => inNormalWindow(() => { const id = tabs.create(url, active); if (!active) tabs.ensureView(id); if (active && screen !== 'browse') setScreen('browse'); return id }),
    activate: (id) => readNormal(() => { if (!normal(id)) return false; tabs.activate(id); if (screen !== 'browse') setScreen('browse'); return true }),
    close: (id) => readNormal(() => { if (!normal(id)) return false; tabs.close(id); return true }),
    navigate: (url, id) => readNormal(() => { const target = id ?? tabs.active; if (target !== null && target !== undefined && !normal(target)) return false; tabs.navigate(url, target ?? null); return true }),
    wc: (id) => readNormal(() => { const target = id ?? tabs.active; return target === null || target === undefined || !normal(target) ? undefined : tabs.wcOf(target) }),
    bookmarks: () => data.bookmarks.all().map((b) => ({ url: b.u, title: b.t })),
    addBookmark: (url, title) => { if (!data.bookmarks.has(url)) { data.bookmarks.toggle(url, title || url, Date.now()); data.saveBookmarks(); pushTabs(); sync?.kick() } return true },
    commands: () => apiCommands(ALL_COMMANDS),
    runCommand: (id) => { if (!canRunViaApi(id, ALL_COMMANDS)) return false; if (id in ACTIONS) run(id as ActionName); else void runCommand(id); return true },
    groupTabs: (ids, name) => readNormal(() => {
      const ok = ids.filter((i) => normal(i))
      if (!ok.length) return 0
      const gid = tabs.groupTab(ok[0]!, null)
      if (!gid) return 0
      let n = 1
      for (const i of ok.slice(1)) if (tabs.groupTab(i, gid)) n++
      if (name) tabs.renameGroup(gid, name)
      return n
    }),
    history: (q, limit) => { const n = q.toLowerCase(); return data.history.recent(500).filter((v) => !n || `${v.t} ${v.u}`.toLowerCase().includes(n)).slice(0, limit).map((v) => ({ url: v.u, title: v.t, ts: v.ts })) },
  })
}

// ───── site permissions ─────
function askPermission(wc: Electron.WebContents, perm: string, requestingUrl: string, priv: boolean, cb: (ok: boolean) => void): void {
  const owner = shellOf(wc)
  if (owner && owner !== here) return within(owner, () => askPermission(wc, perm, requestingUrl, priv, cb))
  const origin = originOf(requestingUrl || wc.getURL())
  const d = decide(perm, origin, perms)
  if (d !== 'ask') return cb(d === 'allow')
  if (!origin || wc !== tabs.currentWc()) return cb(false) // only the tab in front may ask
  const id = ++permSeq
  pendingPerms.set(id, { cb, wcId: wc.id, origin, perm, priv, shell: here })
  send('permission', { id, origin, text: ASKABLE[perm] ?? perm, perm } satisfies PermissionPrompt)
}
function answerPermission(id: number, allow: boolean): void {
  const p = pendingPerms.get(id)
  if (!p) return
  pendingPerms.delete(id)
  p.cb(allow)
  if (!p.priv) { perms = remember(perms, p.origin, p.perm, allow ? 'allow' : 'deny'); data.write('permissions.json', JSON.stringify(perms)) }
}
// Web apps saving into files the person picked or dropped. The engine only asks "allowed?" and cannot wait for an answer,
// so the page asks first (preload/compat.ts). Per website, kept until quit, never written down.
const fileWriters = new Set<string>() // origins
function askFileWrite(wc: Electron.WebContents, url: string): Promise<boolean> {
  const owner = shellOf(wc)
  if (owner && owner !== here) return within(owner, () => askFileWrite(wc, url))
  const origin = originOf(url)
  if (origin && fileWriters.has(origin)) return Promise.resolve(true)
  if (!origin || !owner || wc !== tabs.currentWc()) return Promise.resolve(false) // only the tab in front may ask
  return new Promise((resolve) => {
    const id = ++permSeq
    pendingPerms.set(id, { cb: (ok) => { if (ok) fileWriters.add(origin); resolve(ok) }, wcId: wc.id, origin, perm: 'fileSystem', priv: true, shell: here })
    send('permission', { id, origin, text: 'Dateien auf deinem Computer ändern' } satisfies PermissionPrompt)
  })
}
ipcMain.handle('files:ask', (e) => askFileWrite(e.sender, e.senderFrame?.url ?? ''))
function denyPendingExcept(wcId: number | undefined): void {
  for (const [id, p] of pendingPerms) if (p.wcId !== wcId && p.shell === here) { pendingPerms.delete(id); p.cb(false); send('permission', { id, origin: '', text: '' }) }
}

const COLOR_NAMES: Record<string, string> = { orange: 'Orange', blue: 'Blau', green: 'Grün', violet: 'Violett', rose: 'Rosa' }
// "Tab-Gruppe" submenu of the tab context menu.
function groupSubmenu(t: { id: number; spaceId: string; groupId?: string }): Electron.MenuItemConstructorOptions[] {
  const others = tabs.groupList().filter((g) => g.spaceId === t.spaceId && g.id !== t.groupId)
  return [
    { label: 'Neue Gruppe', click: () => { const g = tabs.groupTab(t.id, null); if (g) typeInShell('group-rename', { id: g, name: '' }) } },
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
    const res = await net.fetch(releaseApi(config.update.repo), { headers: { accept: 'application/vnd.github+json', 'user-agent': 'Gusearch' }, signal: AbortSignal.timeout(10_000) })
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
// Windows can quietly put Edge back after an update. Remember when Gusearch was the default and say so once when it no longer is.
// The registry read blocks for a few ms, so it runs shortly after start and then at most every 30 minutes, on window focus.
let lastDefaultCheck = 0
function checkDefaultReset(): void {
  if (process.platform !== 'win32' || !app.isPackaged || process.env.GUS_TEST_PORT) return
  if (Date.now() - lastDefaultCheck < 30 * 60_000) return
  lastDefaultCheck = Date.now()
  let wasDefault = false
  try { wasDefault = (JSON.parse(data.read('defaultbrowser.json') ?? '{}') as { wasDefault?: unknown }).wasDefault === true } catch { /* first run */ }
  const r = resetTrap(wasDefault, defaultBrowserStatus().isDefault)
  if (r.remember !== wasDefault) data.write('defaultbrowser.json', JSON.stringify({ wasDefault: r.remember }))
  if (!r.warn) return
  toastActions.set('defreset', openDefaultBrowserSettings)
  toast({ id: 'defreset', text: 'Windows hat Gusearch als Standardbrowser zurückgesetzt', open: 'Wieder festlegen', done: true, ok: false })
}
function watchDefaultBrowser(): void {
  setTimeout(checkDefaultReset, 8_000).unref()
  win.on('focus', checkDefaultReset)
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
const windowSession = () => ({ ...tabs.snapshot(), bounds: win.getNormalBounds(), maximized: win.isMaximized() })
// The first window's tabs at the top level, as before; further windows in `windows`.
function saveSession(): string {
  const [first, ...rest] = shells.filter((s) => !s.priv && !s.win.isDestroyed()).map((s) => within(s, windowSession))
  return first ? JSON.stringify({ ...first, windows: rest }) : data.read('session.json') ?? '{}'
}
function saveSessionSoon(): void {
  if (data && tabs && !quitting) data.debounced('session.json', saveSession)
}

// ───── IPC ─────
const URL_MAX = 100_000 // sign-in and shop links get long
const str = (v: unknown, max = 4096): string => { if (typeof v !== 'string' || v.length > max) throw new Error('bad argument'); return v }
const num = (v: unknown): number => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('bad argument'); return v }

const LIB_CALLS = new Set<string>(['config:state', 'block:toggle', 'block:new', 'block:open', 'drag:set', 'lib:close'])
function registerIpc(): void {
  const on = (ch: InvokeChannel, fn: (...a: unknown[]) => unknown) =>
    ipcMain.handle(ch, (e, ...a) => {
      let from = shells.find((s) => s.ui.webContents === e.sender)
      // A note tab's page: Claude can run scripts there, so only the notebook's channels, and no address but the web's.
      if (!from && NOTE_CALLS.has(ch) && e.senderFrame?.url.startsWith(NOTE_PAGE)) {
        from = shells.find((s) => s.tabs.owns(e.sender))
        if (ch === 'nav:go' && !/^https?:\/\//i.test(String(a[0]))) throw new Error('forbidden')
      }
      if (!from && !(e.sender === libView?.webContents && LIB_CALLS.has(ch))) throw new Error('forbidden') // only our own UI views may call in, the library window only for what it needs
      return from ? within(from, () => fn(...a)) : fn(...a)
    })
  installMenus(() => win && ui && !win.isDestroyed() ? {
    win, ui,
    raise: () => { uiHeld.add(ui); win.contentView.addChildView(ui); ui.webContents.focus() },
    lower: () => { uiHeld.delete(ui); tabs.syncVisibility(); if (screen === 'browse') tabs.focusPage() },
  } : null)
  on('menu:pick', (id) => menuPicked(id === null ? null : num(id)))
  on('ask:pick', (id, response) => askPicked(num(id), num(response)))
  on('tab:new', () => { tabs.deselect(); if (homeCardAddress()) showStartPage(); else setScreen('command', '') })
  on('tab:new-private', () => openPrivate())
  on('space:set', (id) => { if (ws.spaces.some((s) => s.id === id)) showSpace(id as string) })
  on('space:menu', () => spaceMenu())
  on('space:add', (name) => { const r = addSpace(ws, str(name, 100)); if (r) { ws = r.w; saveWorkspace(); tabs.setSpace(r.id) } })
  on('space:rename', (id, name) => { ws = renameSpace(ws, str(id, 20), str(name, 100)); saveWorkspace() })
  on('space:remove', (id) => { const r = removeSpace(ws, str(id, 20)); if (r) { ws = r.w; everyShell(() => tabs.moveSpace(id as string, r.moveTo)); saveWorkspace() } })
  on('space:color', (id, color) => { ws = setSpaceColor(ws, str(id, 20), str(color, 9)); saveWorkspace() })
  on('space:search-engine', (id, engine) => { ws = setSpaceSearchEngine(ws, str(id, 20), str(engine, 512)); saveWorkspace() })
  on('space:sleep-after', (id, minutes) => {
    const value = minutes === null ? null : num(minutes)
    ws = setSpaceSleepAfter(ws, str(id, 20), value)
    saveWorkspace()
    everyShell(() => tabs.sleepIdle())
  })
  on('space:isolate', (id) => { const sid = str(id, 20); ws = toggleSpaceIsolation(ws, sid); saveWorkspace(); everyShell(() => tabs.recreateSpaceViews(sid)) })
  on('tab:rename', (id, name) => tabs.renameTab(num(id), str(name, 100)))
  on('tab:split-with', (id) => { if (!tabs.splitWith(num(id))) toast({ id: 'spl' + Date.now(), text: 'Teilen nur mit einem anderen Tab im selben Space möglich', done: true, ok: false }) })
  on('split:ratio', (r) => tabs.setSplitRatio(num(r)))
  on('peek:keep', () => tabs.keepPeek())
  on('peek:close', () => tabs.closePeek())
  on('clipboard:copy', (text) => {
    try {
      clipboard.writeText(str(text, 20_000))
      toast({ id: 'cp' + Date.now(), text: 'Kopiert', done: true, ok: false })
      return true
    } catch {
      toast({ id: 'cp' + Date.now(), text: 'Kopieren fehlgeschlagen', done: true, ok: false })
      return false
    }
  })
  on('ui:top', (top) => {
    if (top === true) { uiHeld.add(ui); win.contentView.addChildView(ui); ui.webContents.focus() }
    else { uiHeld.delete(ui); tabs.syncVisibility(); if (screen === 'browse') tabs.focusPage() }
  })
  // Tooltips and tab cards: on top without taking the keyboard, and never while a dialog, menu or the command bar holds the top.
  on('ui:float', (up) => {
    if (uiHeld.has(ui) || screen === 'command') return
    if (up === true) { win.contentView.addChildView(ui); restackToast(win) }
    else tabs.syncVisibility()
  })
  on('toast:paint', (slot, m) => { const s = CARD_SLOTS.find((x) => x === slot); if (s) paintToast(win, ui.webContents, s, m as ToastPaint | null) })
  on('shield:menu', (kind) => shieldMenu(kind === 'vpn' ? 'vpn' : 'blocker'))
  on('pin:toggle', (id) => togglePin(num(id)))
  on('pin:open', (id) => openPin(id))
  on('pin:remove', (id) => { const pid = str(id, 20); unpinEverywhere(pid); ws = removePin(ws, pid); saveWorkspace() })
  on('tab:warm', (id) => { const m = process.getSystemMemoryInfo(); if (!underPressure(m.free, m.total)) tabs.warm(num(id)) }) // not on a machine that is short of memory
  on('tab:hint', (id) => { const t = tabs.list().find((x) => x.id === num(id)); if (t?.sleeping && !t.priv) preconnectOrigin(t.url, t.spaceId) })
  on('tab:activate', (id) => { tabs.activate(num(id)); if (screen !== 'browse') setScreen('browse') })
  on('tab:close', (id) => { thumbs.delete(num(id)); tabs.close(num(id)) })
  on('tab:reopen', () => { const n = Math.max(1, undoBatch); undoBatch = 0; for (let i = 0; i < n; i++) tabs.reopen() }) // after a tidy-up one click brings all of them back
  on('tab:mute', (id) => tabs.toggleMute(num(id)))
  on('media:toggle', () => void tabs.toggleMedia())
  on('win:min', () => win.minimize())
  on('win:max', () => { if (win.isMaximized()) win.unmaximize(); else win.maximize() })
  on('win:close', () => win.close())
  on('win:new', () => openSecondWindow())
  on('nav:go', (input, newTab) => {
    const text = str(input, URL_MAX)
    const note = noteIdOf(text) // a note found by the search opens as a note tab
    if (note !== null) { if (cleanNote({ id: note, text: '' })) openNoteTab(note); return }
    const intent = intentOf(text) // Enter can beat the suggestions: the line must not reach the search engine
    if (intent) { setScreen('browse'); startIntent(intent); return }
    if (newTab === true || floatFor === ui.webContents.id) tabs.create(text, true, '', { typed: true })
    else tabs.navigate(text, undefined, true)
    setScreen('browse')
  })
  on('nav:back', () => tabs.back())
  on('nav:forward', () => tabs.forward())
  on('nav:reload', () => tabs.reload())
  on('nav:stop', () => tabs.stop())
  // "Erweitert" on the error page. The address comes from the tab's own error, never from the caller.
  on('cert:open', (always) => {
    const t = tabs.list().find((x) => x.id === tabs.current()?.id)
    const host = t?.error?.bypass ? siteHost(t.url) : ''
    if (!t || !host) return
    if (t.error!.bypass === 'http') { tabs.navigate(t.url.replace(/^https:/i, 'http:'), t.id); return }
    certSession.add(host)
    if (always === true && !t.priv) { // a private tab leaves nothing on disk
      const list = parseSites(config.privacy.cert_exceptions)
      if (!list.includes(host)) setConfigValue('privacy', 'cert_exceptions', [...list, host].join(', '))
    }
    tabs.reload()
  })
  on('screen:set', (s, prefill) => { if (s === 'browse' || s === 'command' || s === 'settings' || s === 'layout') {
    if (s === 'browse' && screen === 'settings') tabs.closeSettings() // the shell asks to leave the settings
    else setScreen(s, typeof prefill === 'string' ? str(prefill) : undefined)
  } })
  on('page:rect', (r) => {
    const o = r as Record<string, unknown>
    const rect = roundRect({ x: num(o.x), y: num(o.y), width: num(o.width), height: num(o.height) })
    frameCorners(win, str(o.edges, 30), str(o.color, 60), Math.max(0, Math.min(32, Math.round(num(o.radius)))))
    tabs.setRect(rect) // lays the page out, which paints the corners (onPageArea)
    restackToast(win)
  })
  on('home:rect', (r) => {
    const o = r as Record<string, unknown> | null
    here?.home.place(o ? roundRect({ x: num(o.x), y: num(o.y), width: num(o.width), height: num(o.height) }) : null, o ? Math.max(0, Math.min(48, Math.round(num(o.radius)))) : 0)
    restackToast(win)
  })
  on('home:reload', () => here?.home.reload())
  on('home:open', () => openHomeAsTab())
  on('tab:card', (id) => {
    const t = tabs.list().find((x) => x.id === num(id))
    if (!t || t.priv) return null
    const w = tabs.wcOf(t.id)
    const kb = w && !w.isDestroyed() ? app.getAppMetrics().find((m) => m.pid === w.getOSProcessId())?.memory.workingSetSize : undefined
    if (w && !thumbs.has(t.id)) takeThumb(t.id, w) // left while fast mode was on: the picture is there the next time
    return { thumb: thumbs.get(t.id) ?? null, mb: kb ? Math.round(kb / 1024) : null, sleeping: t.sleeping }
  })
  on('suggest', (q) => str(q, URL_MAX).length > 4096 ? [] : warmUp(str(q, URL_MAX), suggest(str(q, URL_MAX), { tabs: tabs.list().filter((t) => !isOwnPage(t.url)), history: data.history, bookmarks: data.bookmarks, engine: config.search.engine, httpsUpgrade: config.privacy.https_upgrade, recent: config.start.recent, keywords: config.keywords, tabText: tabs.contentMap(), readLater, snoozed, collected: collectedRows(), pins: tabs.current()?.priv ? [] : ws.pins, downloads, memory: String(q).trim().startsWith('%') ? memoryMap() : undefined, now: Date.now() })))
  on('find:start', (text, matchCase) => { find = { open: true, active: 0, total: 0 }; findCase = matchCase === true; tabs.stopFind(); tabs.find(str(text, 512), true, false, findCase) }) // a new search: Chromium keeps the case rule of a running one
  on('find:next', (fwd) => { const t = tabs.currentWc(); if (t && find.total) t.findInPage('', { forward: fwd !== false, findNext: true, matchCase: findCase }) })
  on('sidebar:hidden', (side) => watchHiddenSide(ui.webContents, side))
  on('find:stop', () => { find = { open: false, active: 0, total: 0 }; tabs.stopFind(); tabs.focusPage(); send('find', find) })
  on('config:set', async (s, k, v) => {
    const section = str(s, 40), key = str(k, 40)
    const forgets = section === 'privacy' && key === 'forget_days'
    if (forgets && typeof v === 'number' && v > 0 && (!config.privacy.forget_days || v < config.privacy.forget_days)) {
      if (!await sure(`Verlauf älter als ${v} Tage für immer löschen?`, 'Lesezeichen bleiben. Ab jetzt wird laufend gelöscht, ohne weitere Frage. Der Verlauf wird auf diesem Gerät nicht mehr synchronisiert, damit auf deinen anderen Geräten nichts verschwindet.', 'Vergessen')) return { ok: false, error: 'abgebrochen' }
    }
    const r = setConfigValue(section, key, v)
    if (forgets && r.ok) applyForget()
    return r
  })
  on('config:open', () => shell.openPath(configPath()))
  on('config:state', () => configState())
  on('bookmark:toggle', () => toggleBookmark())
  on('toast:reveal', (id) => { const p = revealable.get(str(id, 20)); if (p) reveal(p) })
  on('toast:open-file', (id) => {
    const p = revealable.get(str(id, 20))
    if (!p) return
    if (!canOpen(p)) { reveal(p); return } // checked here as well: the shell's word is not enough to start a file
    void shell.openPath(p).then((err) => { if (err) tell(`Öffnen fehlgeschlagen: ${err}`) })
  })
  on('toast:cancel', (id) => cancelDownload(str(id, 20)))
  on('toast:dismiss', (id) => { const key = str(id, 20); if (/^dl\d+$/.test(key)) return; revealable.delete(key); toastActions.delete(key) }) // a download stays reachable in its list
  on('toast:open', (id) => {
    const key = str(id, 20)
    const act = toastActions.get(key)
    if (act) { toastActions.delete(key); act(); return }
    const u = openable.get(key)
    if (u) void shell.openExternal(u)
  })
  on('toast:pause', (id) => { togglePause(str(id, 20)) })
  on('ui:focus', () => ui.webContents.focus())
  if (process.env.GUS_TEST_PORT) {
    // CDP key events skip before-input-event; sendInputEvent goes through the same path as a real key press.
    // Chromium reports no hung page while a debugger is attached, and the tests are one: they raise the event themselves.
    on('test:hung', () => { tabs.currentWc()?.emit('unresponsive') })
    on('test:key', (accel) => {
      const a = parseAccel(str(accel, 40))
      if (!a) return
      const keyCode = a.key === 'escape' ? 'Escape' : a.key === 'tab' ? 'Tab' : a.key.toUpperCase()
      const modifiers = [a.ctrl && 'control', a.shift && 'shift', a.alt && 'alt'].filter(Boolean) as ('control' | 'shift' | 'alt')[]
      ui.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers })
      ui.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
    })
    on('test:blank-tab', () => { tabs.create('about:blank', true) }) // the app starts without a tab; tests want one
    on('test:image', async (what, src) => { const wc = tabs.currentWc(); if (wc) await imageCommand(wc, what === 'ocr' ? 'ocr' : 'note', str(src, 30_000_000)) })
    on('test:task', (text) => { const wc = tabs.currentWc(); if (wc) taskFromSelection(wc, str(text, 20_000)) })
    on('test:highlight', (text) => { const wc = tabs.currentWc(); if (wc) highlightSelection(wc, str(text, 20_000), false) }) // the context menu is native
    on('test:page-click', (x, y, button) => { // CDP clicks skip before-mouse-event, sendInputEvent goes the way of a real one
      const wc = tabs.currentWc()
      for (const type of ['mouseDown', 'mouseUp'] as const) wc?.sendInputEvent({ type, button: button === 'middle' ? 'middle' : 'left', x: num(x), y: num(y), clickCount: 1 })
    })
    on('test:essential', (id, v) => toggleEssential(str(id, 20), v === true)) // the pin menu is native, tests cannot click it
    on('test:external', () => lastExternal)
    on('test:lib', () => !!libWin && !libWin.isDestroyed() && libWin.isVisible())
  }
  on('menu:tab', (id) => {
    const t = tabs.list().find((x) => x.id === num(id))
    if (!t) return
    const web = /^https?:/i.test(t.url)
    const sep: Electron.MenuItemConstructorOptions = { type: 'separator' }
    const inSpace = tabs.list().filter((x) => x.spaceId === t.spaceId)
    const pin = t.pinId ? ws.pins.find((p) => p.id === t.pinId) : undefined
    const groups: Electron.MenuItemConstructorOptions[][] = [
      // what is true of this tab right now comes first: a sleeping tab wakes, a noisy one is muted, a pin goes home
      [
        ...(t.sleeping ? [{ label: 'Aufwecken', click: () => tabs.activate(t.id) }] : []),
        ...(t.audible || t.muted ? [{ label: t.muted ? 'Ton einschalten' : 'Stumm schalten', click: () => tabs.toggleMute(t.id) }] : []),
        ...(pin && web && t.url !== pin.url ? [{ label: 'Zurück zur Pin-Seite', click: () => { tabs.navigate(pin.url, t.id); tabs.activate(t.id) } }, { label: 'Pin auf diese Seite setzen', click: () => { ws = setPinUrl(ws, pin.id, t.url, t.title); saveWorkspace() } }] : []),
      ],
      [
        ...(t.priv || isOwnPage(t.url) ? [] : [{ label: t.pinId ? 'Pin lösen' : 'Anpinnen', click: () => togglePin(t.id) }]),
        ...(t.priv || t.pinId || !/^https?:/i.test(t.url) ? [] : [{ label: 'Zu Essentials hinzufügen', click: () => { togglePin(t.id); const pinId = tabs.list().find((x) => x.id === t.id)?.pinId; if (pinId) toggleEssential(pinId, true) } }]),
        ...(t.priv || t.pinId || !web ? [] : [{ label: 'In Pin-Ordner anpinnen', submenu: folderSubmenu(t.spaceId, undefined, (folder) => moveItem({ kind: 'tab', id: t.id }, { zone: 'pinned', folder })) }]),
        { label: 'Tab umbenennen', click: () => send('rename', { id: t.id, title: t.customTitle || t.title || '' }) },
        ...(splitItems(t.id).length ? splitItems(t.id) : [{ label: 'In geteilter Ansicht öffnen', enabled: tabs.active !== null && tabs.active !== t.id && tabs.list().some((x) => x.id === tabs.active && x.spaceId === t.spaceId && x.priv === t.priv), click: () => tabs.splitWith(t.id) }]),
        ...(t.priv || t.pinId ? [] : [{ label: 'Tab-Gruppe', submenu: groupSubmenu(t) }]),
        ...(t.priv || ws.spaces.length < 2 ? [] : [{ label: 'In Space verschieben', submenu: ws.spaces.filter((s) => s.id !== t.spaceId).map((s) => ({ label: s.name, click: () => tabs.moveTab(t.id, s.id) })) }]),
      ],
      [
        { label: 'Nie schlafen legen', type: 'checkbox', checked: !!t.keepAwake, click: () => tabs.setKeepAwake(t.id, !t.keepAwake) },
        ...(t.sleeping || tabs.active === t.id || !web ? [] : [{ label: 'Schlafen legen', click: () => tabs.sleep(t.id) }]),
        ...(!t.audible && !t.muted && !t.sleeping && web ? [{ label: 'Stumm schalten', click: () => tabs.toggleMute(t.id) }] : []),
      ],
      web ? [
        { label: 'Tab duplizieren', click: () => tabs.duplicate(t.id) },
        { label: 'Adresse kopieren', click: () => copied(t.url) },
        { label: 'Als Markdown-Link kopieren', click: () => copied(`[${(t.customTitle || t.title || t.url).replace(/[[\]]/g, '')}](${t.url})`, 'Markdown-Link kopiert') },
        { label: 'Zur Leseliste und schließen', click: () => { addToReadLater(t.url, t.customTitle || t.title); tabs.close(t.id) } },
      ] : [],
      [
        ...(!t.pinId && tabs.list().filter((x) => x.spaceId === t.spaceId && !x.pinId).pop()?.id !== t.id ? [{ label: 'Tabs darunter schließen', click: () => tabs.closeBelow(t.id) }] : []),
        ...(inSpace.length > 1 ? [{ label: 'Andere Tabs schließen', click: () => tabs.closeOthers(t.id) }] : []),
        { label: t.pinId ? 'Pin-Tab schließen' : 'Tab schließen', click: () => tabs.close(t.id) },
      ],
    ]
    const items: Electron.MenuItemConstructorOptions[] = []
    for (const g of groups) if (g.length) { if (items.length) items.push(sep); items.push(...g) }
    Menu.buildFromTemplate(items).popup()
  })
  on('menu:tab-list', () => {
    Menu.buildFromTemplate([
      { label: 'Neuer Tab', ...accelOf('new_tab'), click: () => run('new_tab') },
      { label: 'Neues privates Fenster', ...accelOf('private_tab'), click: () => run('private_tab') },
      { label: 'Geschlossenen Tab wiederherstellen', ...accelOf('reopen_tab'), enabled: tabs.recentlyClosed(1).length > 0, click: () => run('reopen_tab') },
      { type: 'separator' },
      { label: 'Neue Tab-Gruppe', enabled: !!tabs.current() && !tabs.current()!.priv && !tabs.current()!.pinId && !tabs.current()!.groupId, click: () => void runCommand('group_tab') },
      { label: 'Layout anpassen …', click: () => setScreen('layout') },
    ]).popup()
  })
  on('group:menu', (gid) => {
    const g = tabs.groupList().find((x) => x.id === gid)
    if (!g) return
    const members = tabs.membersOf(g.id)
    Menu.buildFromTemplate([
      { label: 'Neuer Tab in Gruppe', click: () => { const last = members[members.length - 1]; tabs.create('about:blank', true, '', { afterTabId: last, spaceId: g.spaceId }); if (g.collapsed) tabs.toggleGroup(g.id) } },
      { label: 'Gruppe umbenennen', click: () => typeInShell('group-rename', { id: g.id, name: g.name }) },
      { label: 'Als Ordner anpinnen', click: () => moveItem({ kind: 'group', id: g.id }, { zone: 'pinned', folder: [] }) },
      { label: 'Farbe', submenu: Object.keys(PRESETS).map((c) => ({ label: COLOR_NAMES[c] ?? c, type: 'radio' as const, checked: g.color === c, click: () => tabs.setGroupColor(g.id, c) })) },
      { label: 'Gruppe nach oben', click: () => tabs.moveGroup(g.id, -1) },
      { label: 'Gruppe nach unten', click: () => tabs.moveGroup(g.id, 1) },
      { label: g.collapsed ? 'Gruppe aufklappen' : 'Gruppe einklappen', click: () => tabs.toggleGroup(g.id) },
      { label: 'Gruppe als Sitzung speichern', click: () => {
        const list = tabs.list().filter((x) => members.includes(x.id) && /^https?:/i.test(x.url))
        const snap = createSnapshot(g.name || 'Gruppe', list.map((x) => ({ url: x.url, title: x.customTitle || x.title })), Date.now())
        if (!snap) { toast({ id: 'gs' + Date.now(), text: 'Keine Webseiten in dieser Gruppe', done: true, ok: false }); return }
        snapshots = [snap, ...snapshots].slice(0, 100)
        saveSnapshots()
        toast({ id: 'gs' + Date.now(), text: `Gruppe „${snap.name}“ als Sitzung gespeichert (${snap.tabs.length} Tabs). Öffnen: Ablage > Sitzungen`, done: true, ok: false })
      } },
      { label: 'Alle Tabs der Gruppe schlafen legen', enabled: members.some((id) => id !== tabs.active), click: () => tabs.sleepGroup(g.id) },
      { type: 'separator' },
      { label: 'Gruppe auflösen', click: () => tabs.ungroup(g.id) },
      { label: `Gruppe schließen (${members.length} ${members.length === 1 ? 'Tab' : 'Tabs'})`, click: () => tabs.closeGroup(g.id) },
    ]).popup()
  })
  on('menu:address', async () => {
    const cur = tabs.current()
    const web = !!cur && /^https?:/i.test(cur.url)
    const clip = (await clipboard.readText()).trim()
    const searches = resolveInput(clip)?.kind === 'search'
    Menu.buildFromTemplate([
      { label: searches ? 'Einfügen und suchen' : 'Einfügen und öffnen', enabled: !!clip && clip.length < 2000, click: () => { tabs.navigate(clip); setScreen('browse') } },
      { label: searches ? 'Einfügen und in neuem Tab suchen' : 'Einfügen und in neuem Tab öffnen', enabled: !!clip && clip.length < 2000, click: () => { tabs.create(clip, true); setScreen('browse') } },
      { type: 'separator' },
      { label: 'Adresse kopieren', enabled: web, click: () => copied(cur!.url) },
      { label: 'Adresse ohne Tracking kopieren', enabled: web, click: () => copied(cleanUrl(cur!.url), 'Adresse ohne Tracking kopiert') },
      { label: 'Als Markdown-Link kopieren', enabled: web, click: () => copied(`[${(cur!.customTitle || cur!.title || cur!.url).replace(/[[\]]/g, '')}](${cur!.url})`, 'Markdown-Link kopiert') },
      { label: 'Link per E-Mail senden', enabled: web, click: () => tabs.openMail(`mailto:?subject=${encodeURIComponent(cur!.customTitle || cur!.title || '')}&body=${encodeURIComponent(cur!.url)}`) },
      { label: 'QR-Code dieser Seite', enabled: web, click: () => void runCommand('qr_code') },
      { label: 'In Vorschau öffnen', enabled: web, click: () => { void openPeek(cur!.url, (cur!.customTitle || cur!.title || '').slice(0, 200)) } },
      { type: 'separator' },
      { label: 'Website-Info und Datenschutz', enabled: web, click: () => void runCommand('site_info') },
    ]).popup()
  })
  const splitItems = (id: number): Electron.MenuItemConstructorOptions[] => tabs.splitPair()?.includes(id)
    ? [{ label: 'Seiten tauschen', click: () => void tabs.swapSplit() }, { label: 'Teilung aufheben', click: () => void tabs.toggleSplit() }]
    : []
  on('pin:home', (id) => {
    const t = tabs.list().find((x) => x.id === num(id))
    const pin = ws.pins.find((p) => p.id === t?.pinId)
    if (t && pin) { tabs.navigate(pin.url, t.id); tabs.activate(t.id); if (screen !== 'browse') setScreen('browse') }
  })
  // 3 double click on a row renames it
  on('tab:rename-start', (id) => { const t = tabs.list().find((x) => x.id === num(id)); if (t) typeInShell('rename', { id: t.id, title: t.customTitle || t.title || '' }) })
  on('pin:rename-start', (id) => typeInShell('pin-rename', { id: str(id, 20) }))
  on('menu:pin', (id) => {
    const pin = ws.pins.find((p) => p.id === id)
    if (!pin) return
    const tid = tabs.tabForPin(pin.id)
    const t = tid !== undefined ? tabs.list().find((x) => x.id === tid) : undefined
    const sep: Electron.MenuItemConstructorOptions = { type: 'separator' }
    const place = (to: PinPlace) => { if (movePinTo(pin.id, to)) saveWorkspace() }
    const items: Electron.MenuItemConstructorOptions[] = [
      { label: 'Öffnen', click: () => openPin(pin.id) },
      ...(t && (t.audible || t.muted) ? [{ label: t.muted ? 'Ton einschalten' : 'Stumm schalten', click: () => tabs.toggleMute(t.id) }] : []),
      ...(t ? splitItems(t.id) : []),
      ...(t && t.url !== pin.url ? [{ label: 'Zurück zur Pin-Seite', click: () => { tabs.navigate(pin.url, t.id); tabs.activate(t.id) } }, { label: 'Pin auf die aktuelle Seite setzen', click: () => { ws = setPinUrl(ws, pin.id, t.url, t.title); saveWorkspace() } }] : []),
      sep,
      pin.essential
        ? { label: 'Zu angepinnten Tabs verschieben', click: () => place({ spaceId: spaceInFront() }) }
        : { label: 'Zu Essentials hinzufügen', click: () => toggleEssential(pin.id, true) },
      { label: 'Zu normalen Tabs verschieben', click: () => moveItem({ kind: 'pin', id: pin.id }, { zone: 'tabs' }) },
      { label: 'In Tab-Gruppe', submenu: pinToGroupSubmenu(pin.id) },
      ...(pin.essential ? [] : [{ label: 'In Ordner', submenu: folderSubmenu(pin.spaceId, pin.folder, (folder) => place({ spaceId: pin.spaceId, folder })) }]),
      ...(pin.essential || ws.spaces.length < 2 ? [] : [{ label: 'In Space verschieben', submenu: ws.spaces.filter((s) => s.id !== pin.spaceId).map((s) => ({ label: s.name, click: () => place({ spaceId: s.id, folder: pin.folder }) })) }]),
      ...(pin.essential ? [] : [{ label: 'Umbenennen', click: () => typeInShell('pin-rename', { id: pin.id }) }]),
      sep,
      ...(t ? [{ label: 'Nie schlafen legen', type: 'checkbox' as const, checked: !!t.keepAwake, click: () => tabs.setKeepAwake(t.id, !t.keepAwake) }] : []),
      ...(t && !t.sleeping ? [{ label: 'Entladen', click: () => tabs.unload(t.id) }] : []),
      { label: 'Adresse kopieren', click: () => copied(pin.url) },
      sep,
      ...(t ? [{ label: 'Tab schließen (Pin bleibt)', click: () => tabs.close(t.id) }] : []),
      { label: 'Pin entfernen', click: () => { unpinEverywhere(pin.id); ws = removePin(ws, pin.id); saveWorkspace() } },
    ]
    Menu.buildFromTemplate(items).popup()
  })
  on('menu:folder', (raw) => {
    const spaceId = spaceInFront(), path = cleanFolder(raw)
    const pins = folderPins(ws, spaceId, path)
    if (!pins.length) return
    Menu.buildFromTemplate([
      { label: 'Umbenennen, Symbol und Farbe', click: () => typeInShell('folder-rename', { path }) },
      { label: 'In Tab-Gruppe umwandeln', click: () => moveItem({ kind: 'folder', path }, { zone: 'tabs' }) },
      { label: 'Alle schlafen legen', enabled: pins.some((p) => { const t = tabs.tabForPin(p.id); return t !== undefined && t !== tabs.active && !!tabs.wcOf(t) }), click: () => { for (const p of pins) { const t = tabs.tabForPin(p.id); if (t !== undefined) tabs.sleep(t) } } },
      { type: 'separator' },
      { label: 'Ordner löschen …', click: () => void sure(`Ordner „${path[path.length - 1]}“ löschen?`, `${pins.length} angepinnte Tabs werden entfernt. Lesezeichen bleiben erhalten.`, 'Löschen').then((yes) => {
        if (!yes) return
        for (const p of pins) unpinEverywhere(p.id)
        ws = removeFolder(ws, spaceId, path)
        saveWorkspace()
      }) },
    ]).popup()
  })
  on('item:move', (item, to) => moveItem(dragItemOf(item), dropTargetOf(to)))
  on('pin:rename', (id, name) => {
    const title = str(name, 200).trim().slice(0, 120), pid = str(id, 20)
    if (!title) return
    ws = { ...ws, pins: ws.pins.map((p) => (p.id === pid ? { ...p, title } : p)) }
    saveWorkspace()
  })
  on('folder:look', (path, look) => { ws = setFolderLook(ws, spaceInFront(), cleanFolder(path), cleanLook(look)); saveWorkspace() })
  on('tab:unload', (id) => { thumbs.delete(num(id)); tabs.unload(num(id)) })
  notesMenu(on)
  on('folder:rename', (path, name) => { ws = renameFolder(ws, spaceInFront(), cleanFolder(path), str(name, 200)); saveWorkspace() })
  on('tab:group', (id, gid) => { if (gid === null) tabs.ungroupTab(num(id)); else tabs.groupTab(num(id), gid === 'new' ? null : str(gid, 20)) })
  on('group:toggle', (gid) => tabs.toggleGroup(str(gid, 20)))
  on('group:rename', (gid, name) => tabs.renameGroup(str(gid, 20), str(name, 80)))
  on('tab:move', (id, before) => tabs.move(num(id), before === null ? null : num(before)))
  on('lib:list', (kind, query) => {
    if (kind === 'today') return todayView()
    const q = str(query, 200).toLowerCase()
    const rows = kind === 'bookmark'
      ? data.bookmarks.all().map((b) => ({ url: b.u, title: b.t, ts: b.ts }))
      : kind === 'download'
        ? downloads.map((d) => ({ url: d.path, title: d.name, ts: d.ts }))
        : data.history.recent(500).map((v) => ({ url: v.u, title: v.t, ts: v.ts }))
    const found = rows.filter((r) => `${r.title} ${r.url}`.toLowerCase().includes(q)).slice(0, 100)
    return kind === 'download' ? found : found.map((r) => { const count = pageNotes(notes, r.url).length; return count ? { ...r, notes: count } : r })
  })
  on('collected:list', (query) => {
    const q = str(query, 200).trim().split(/\s+/).filter(Boolean)
    return q.length ? searchCollected(keptRows(), q, 100) : keptRows().slice(0, 100)
  })
  on('lib:remove', (kind, url) => {
    const u = str(url, 4096)
    if (kind === 'download') { downloads = downloads.filter((d) => d.path !== u); data.write('downloads.json', JSON.stringify(downloads)); return } // the file itself stays on disk
    if (kind === 'bookmark') { data.bookmarks.remove(u); data.saveBookmarks(); sync?.kick() } else { data.history.remove(u); data.saveHistory() }
    pushTabs()
  })
  on('download:reveal', (path) => { const p = str(path, 4096); if (downloads.some((d) => d.path === p)) reveal(p) }) // only files this browser listed
  // Right click on back or forward: where the button would lead, several steps at once.
  on('menu:history', (dir) => {
    const h = tabs.currentWc()?.navigationHistory
    if (!h) return
    const at = h.getActiveIndex()
    const all = h.getAllEntries().map((e, i) => ({ label: (e.title || e.url).slice(0, 60).replace(/&/g, '&&'), i }))
    const rows = (dir === 'back' ? all.slice(0, at).reverse() : all.slice(at + 1)).slice(0, 12)
    if (rows.length) Menu.buildFromTemplate(rows.map((r) => ({ label: r.label, click: () => h.goToIndex(r.i) }))).popup()
  })
  on('cmd:run', (id) => runCommand(str(id, 2100)))
  on('breathe:go', () => { const t = tabs.current(); if (!t) return; allowVisit(tabs.urlOf(t.id), config); tabs.resume(t.id) })
  on('breathe:no', () => { const t = tabs.current(); if (t) tabs.decline(t.id) })
  on('ui:used', (id) => used(str(id, 40)))
  on('perf:snapshot', () => {
    const rows = shells.flatMap((s) => s.tabs.list().map((t) => ({ id: t.id, title: t.customTitle || t.title || t.url, active: t.id === s.tabs.active, sleeping: t.sleeping, wc: s.tabs.wcOf(t.id) })))
    const a = config.appearance
    return perfSnapshot(rows, shells.map((s) => s.ui.webContents), { autoSleep: config.tabs.auto_sleep, fastMode: a.fast_mode, glass: a.style !== 'solid', liquid: a.liquid, vpn: config.privacy.vpn, blocker: config.privacy.blocker })
  })
  on('perf:sleep', (id) => { const n = num(id); const s = shells.find((x) => x.tabs.list().some((t) => t.id === n)); return !!s && within(s, () => tabs.sleep(n)) })
  on('site:facts', async () => {
    const wc = tabs.currentWc()
    if (!wc || !/^https?:/i.test(wc.getURL())) return null
    const bytes = await wc.executeJavaScript(`performance.getEntriesByType('navigation').concat(performance.getEntriesByType('resource')).reduce((n, e) => n + (e.transferSize || 0), 0)`).catch(() => 0)
    const host = hostOf(wc.getURL()).replace(/^www\./, '')
    return { bytes: Number(bytes) || 0, blocked: blocker.blocked(wc.id), seconds: usage[dayKey(new Date())]?.[host] ?? 0 }
  })
  on('favicon:get', (host) => favicons.get(str(host, 253)))
  on('permission:answer', (id, allow) => answerPermission(num(id), allow === true))
  on('perm:list', () => Object.entries(perms).flatMap(([origin, m]) => Object.entries(m).map(([perm, decision]) => ({ origin, perm, label: ASKABLE[perm] ?? perm, decision }))))
  on('perm:forget', (origin, perm) => { perms = forget(perms, str(origin, 300), str(perm, 40)); data.write('permissions.json', JSON.stringify(perms)) })
  on('sync:status', () => sync.status())
  on('sync:enable', (url, key) => sync.enable(str(url, 300), typeof key === 'string' ? str(key, 100) : undefined))
  on('sync:now', () => sync.manual())
  on('sync:takeover', () => sync.takeover())
  on('sync:force', (kind, action) => {
    if ((kind === 'bookmark' || kind === 'space' || kind === 'pin' || kind === 'snapshot' || kind === 'note' || kind === 'history' || kind === 'password' || kind === 'ext' || kind === 'file') && (action === 'delete' || action === 'restore')) return sync.now([{ kind, action }])
  })
  on('sync:group', (group, value) => {
    const g = str(group, 20) as SyncGroup
    if (g === 'history' && value === true && config.privacy.forget_days) { tell('Solange der Verlauf verfällt, bleibt er auf diesem Gerät'); return sync.status() }
    // The server's settings replace the local ones when a group joins: keep what was there.
    if (value === true && hasSettings([g]) && configText) data.write('config.before-sync.toml', configText)
    sync.setGroup(g, value === true)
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
  on('block:toggle', (id, on) => setBlock(str(id, 40), on === true))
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
  on('ext:enable', async (id, state) => {
    const key = str(id, 40)
    if (key === CLAUDE_ID && state !== true) claude.close() // its side panel is a page of the extension
    const ok = await ext.setEnabled(key, state === true)
    loadBlocks(); sendConfig()
    return ok
  })
  on('ext:details', (id) => ext.details(str(id, 40)))
  on('ext:options', (id) => { const url = ext.optionsUrl(str(id, 40)); if (url) tabs.create(url, true, '', { raw: true }) })
  on('ext:store', (id) => { const k = str(id, 40); if (/^[a-p]{32}$/.test(k)) tabs.create(`https://chromewebstore.google.com/detail/${k}`, true) })
  on('ext:update', async () => { try { const n = await ext.update(); loadBlocks(); sendConfig(); return n } catch (e) { console.error('extensions update:', e); return -1 } })
  on('ext:auto', (state) => { if (typeof state === 'boolean') data.write('extensions.json', JSON.stringify({ autoUpdate: state })); return autoUpdateExtensions() })
  on('side:width', (w) => { tabs.setSideWidth(num(w) * config.appearance.ui_scale / 100) })
  on('ext:install', async (input) => { const r = await ext.install(str(input, 600)); loadBlocks(); sendConfig(); return r }) // the new extension shows up as an item of its own
  on('ext:remove', async (id) => { await ext.remove(str(id, 40)); loadBlocks(); sendConfig() })
  on('menu:main', () => { mainMenu().popup() }) // no return value: popup() hands back an object that cannot cross the IPC bridge
  on('menu:shell', () => { shellMenu().popup() })
  on('menu:start', () => {
    Menu.buildFromTemplate([
      { label: 'Neuer Tab', ...accelOf('new_tab'), click: () => run('new_tab') },
      { label: 'Neues privates Fenster', ...accelOf('private_tab'), click: () => run('private_tab') },
      { type: 'separator' },
      { label: 'Startseite anpassen …', click: () => { setScreen('settings'); send('settings-page', 'start') } },
      { label: 'Schnellzugriffe verwalten …', click: () => { setScreen('settings'); send('settings-page', 'start') } },
      { label: 'Layout anpassen …', click: () => setScreen('layout') },
    ]).popup()
  })
  on('menu:start-link', (url, title) => {
    const u = str(url, 4096)
    const name = str(title, 200)
    if (!/^https?:\/\//i.test(u)) return
    Menu.buildFromTemplate([
      { label: 'Öffnen', click: () => tabs.navigate(u) },
      { label: 'In neuem Tab öffnen', click: () => tabs.create(u, true) },
      { label: 'In privatem Fenster öffnen', click: () => tabs.create(u, true, '', { priv: true }) },
      { label: 'Als Vorschau öffnen', click: () => void openPeek(u, name) },
      { type: 'separator' },
      { label: 'Zur Leseliste', click: () => addToReadLater(u, name) },
      { label: 'Adresse kopieren', click: () => copied(u) },
    ]).popup()
  })
  on('widgets:data', (): WidgetData => {
    const empty: WidgetData = { private: !!here?.priv, readlater: [], snoozed: [], downloads: [], marks: [], tasks: [], days: [], focus: { until: 0, minutes: config.focus.minutes }, screentime: { on: config.privacy.screen_time, total: '', top: [] } }
    if (empty.private) return empty // nothing personal reaches a private window
    const now = new Date(), day = dayKey(now), seconds = totalOf(usage[day])
    const row = (title: string, url: string, note = hostOf(url).replace(/^www\./, '')): WidgetRow => ({ title: title || displayUrl(url), note, url })
    return {
      ...empty,
      readlater: readLater.slice(0, 5).map((x) => { const count = pageNotes(notes, x.u).length; return row(x.t, x.u, `${hostOf(x.u).replace(/^www\./, '')}${count ? ` · ${count === 1 ? '1 Notiz' : `${count} Notizen`}` : ''}`) }),
      snoozed: [...snoozed].sort((a, b) => a.due - b.due).slice(0, 5).map((x) => row(x.title, x.url, dueLabel(x.due, now))),
      downloads: downloads.slice(0, 5).map((d) => ({ title: d.name, note: existsSync(d.path) ? '' : 'nicht mehr da', path: d.path })),
      marks: notes.notes.filter((n) => n.quote && n.url).sort((a, b) => b.ts - a.ts).slice(0, 3).map((n) => ({ title: n.quote!, note: n.title || displayUrl(n.url!), noteId: n.id })),
      tasks: openTasks(notes, 8),
      days: snoozed.map((x) => ({ date: dayKey(new Date(x.due)), title: x.title || displayUrl(x.url), url: x.url })),
      focus: { until: focusUntil, minutes: config.focus.minutes },
      screentime: { on: config.privacy.screen_time, total: seconds < 60 ? '' : formatSpan(seconds), top: seconds < 60 ? [] : topHosts(usage, day, 3).map((x) => ({ title: x.host, note: formatSpan(x.seconds) })) },
    }
  })
  on('widgets:stored', () => storedWidgets())
  on('widgets:store', (values) => {
    const text = JSON.stringify(widgetValues(values))
    if (text !== data.read('widgets.json')) data.write('widgets.json', text)
  })
  on('widgets:task-done', (noteId, line, text) => {
    if (here?.priv) return
    const next = tickTask(notes, { noteId: str(noteId, 80), line: Number(line) || 0, text: str(text, 50_000) }, Date.now())
    if (next.notes.every((n, i) => n === notes.notes[i])) return
    notes = next
    saveNotes()
    send('notes-changed')
  })
  on('widgets:read-done', (url) => { if (here?.priv) return; readLater = removeRead(readLater, str(url, 4096)); saveReadLater() })
  // Weather is asked for only by the widget, with a place the user typed. Kept for half an hour; offline the last answer stays.
  const weather = new Map<string, Weather>()
  on('weather:get', async (place) => {
    const name = str(place, 80).trim()
    if (!name || here?.priv) return null
    const key = name.toLowerCase(), had = weather.get(key)
    if (had && Date.now() - had.at < 30 * 60_000) return had
    try {
      const get = async (url: string): Promise<unknown> => {
        const res = await net.fetch(url, { signal: AbortSignal.timeout(10_000), credentials: 'omit' })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      }
      const spot = parseGeo(await get(geoUrl(name)))
      if (!spot) return { error: 'Ort nicht gefunden' }
      const next = parseForecast(await get(forecastUrl(spot.lat, spot.lon)), spot.name, Date.now())
      if (!next) throw new Error('unexpected answer')
      if (weather.size > 20) weather.clear()
      weather.set(key, next)
      return next
    } catch { return had ?? { error: 'Wetter gerade nicht erreichbar' } }
  })
  on('start:get', () => startData())
  on('start:shelf', () => config.start.shelf ? { later: laterItems(readLater, Date.now()), closed: closedItems(tabs.recentlyClosed(12), new Set(tabs.list().map((t) => t.url))) } : { later: [], closed: [] })
  on('cookies:ext-start', () => startCookieBridge())
  on('cookies:ext-wait', () => cookieBridge?.done ?? null)
  on('cookies:ext-folder', () => shell.showItemInFolder(extensionDir()))
  on('import:detect', () => browserImport.detect().map(({ id, name }) => ({ id, name })))
  on('import:run', async (id) => {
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
      const pinned = pinImported(r.bookmarks)
      // Firefox and Zen hand out their cookies too; a locked cookie file must not undo the rest.
      let cookies = 0
      if (src.kind === 'firefox') try { cookies = (await setCookies(browserImport.readCookies(src), cookieSession)).ok } catch { /* no cookie file */ }
      return { ok: true, bookmarks: m.added, pins: pinned, history: fresh.length, cookies }
    } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Import fehlgeschlagen' } }
  })
  on('welcome:state', () => ({ show: !data.has('welcome.done') && data.history.all().length === 0 && data.bookmarks.all().length === 0 && (!process.env.GUS_TEST_PORT || !!process.env.GUS_WELCOME) })) // tests start with fresh profiles: the card stays away unless a test asks for it
  on('welcome:done', () => { data.write('welcome.done', '1') })
  on('stats:get', () => { const s = statsNow(); return { today: s.today, total: s.total, since: s.since, time: config.privacy.screen_time ? todayLine(usage, new Date()) : '' } })
  on('start:links-set', (links) => { data.write('start.json', JSON.stringify({ links: parseStartLinks(links) })); return startData() })
  on('start:pick-image', () => pickStartImage())
  on('start:clear-image', () => { try { rmSync(data.path('start-bg.jpg'), { force: true }) } catch { /* already gone */ } if (config.start.background === 'image') setConfigValue('start', 'background', 'none'); return startData() })
  on('api:info', () => apiInfo())
  on('api:rotate', () => { data.write('api-token', tokenFrom(randomBytes(32))); return apiInfo() })
  on('history:clear', () => { data.history.clear(); data.saveHistory(); sync?.allowDelete('history'); usage = {}; usageDirty = true; saveUsage(); forgetGone(); forgetSources(() => true) })
  on('qr:get', () => {
    const t = tabs.current()
    if (!t || !/^https?:/i.test(t.url)) return null
    const svg = qrSvg(t.url)
    return svg ? { url: t.url, title: t.customTitle || t.title || hostOf(t.url), svg } : null
  })
  on('phone:stop', () => phone?.stop())
  on('notes:get', () => buildNotesPayload())
  on('notes:list', (query) => {
    const words = str(query, 200).toLowerCase().split(/\s+/).filter(Boolean)
    // shortcut: every note's row goes to the shell; page the list when someone has thousands
    return notes.notes.map((n): NoteRow => {
      const [title = '', ...rest] = plainLines(n.text)
      const image = imagesOf(n.text)[0]
      const hay = `${n.text} ${n.quote ?? ''} ${n.title ?? ''} ${n.url ?? ''} ${n.folder ?? ''} ${imagesOf(n.text).map(pictureText).join(' ')}`.toLowerCase()
      return { id: n.id, title: (title || n.quote || anchorLabel(n)).slice(0, 80), preview: rest.join(' ').slice(0, 120), ...(image ? { image } : {}), url: n.url, folder: n.folder, updated: n.updated, hit: words.every((w) => hay.includes(w)) }
    })
  })
  on('notes:read', (id) => notes.notes.find((n) => n.id === str(id, 80)) ?? null)
  // The shell sends text only (and page and folder for a new note); passage and private flag are decided here.
  on('notes:put', (raw, was) => {
    const o = (raw ?? {}) as { id?: unknown; text?: unknown; url?: unknown; folder?: unknown }
    const id = str(o.id ?? '', 80)
    const prev = notes.notes.find((n) => n.id === id)
    const url = prev ? '' : normalizePageKey(str(o.url ?? '', 4096))
    const cur = tabs.current()
    const page = url ? { url, title: cur && normalizePageKey(cur.url) === url ? cur.customTitle || cur.title : undefined, local: cur?.priv || undefined } : {}
    const folder = !prev && o.folder ? { folder: str(o.folder, 60) } : {}
    const r = putNote(notes, { id, text: str(o.text ?? '', 50_000), ...page, ...folder }, Date.now(), typeof was === 'string' ? str(was, 50_000) : undefined)
    if (r.store === notes) return null
    notes = r.store
    saveNotes()
    if (prev && !r.note) dropImages(prev.text)
    tabs.titleOwnPage(noteUrl(id), (r.note && noteTitle(r.note)) || 'Neue Notiz')
    return r.note
  })
  on('notes:meta', (id, patch) => {
    const folder = (patch as { folder?: unknown } | null)?.folder
    if (typeof folder !== 'string') return
    notes = setFolder(notes, str(id, 80), str(folder, 60), Date.now())
    saveNotes()
  })
  on('notes:remove', (id) => {
    const n = notes.notes.find((x) => x.id === str(id, 80))
    if (!n) return
    notes = removeNote(notes, n.id)
    saveNotes()
    dropImages(n.text)
    if (n.quote || n.area) void tabs.currentWc()?.executeJavaScript(unmarkScript(n.id), true).catch(() => {})
    tabs.titleOwnPage(noteUrl(n.id), 'Neue Notiz')
  })
  on('notes:copy', (id) => {
    const n = notes.notes.find((x) => x.id === str(id, 80))
    if (n) copied(noteMarkdown(n), imagesOf(n.text).length ? 'Notiz kopiert, Bilder nur beim Export' : 'Notiz kopiert')
  })
  // Pictures go into a folder beside the file, so the .md shows them anywhere.
  on('notes:export', async (id) => {
    const n = notes.notes.find((x) => x.id === str(id, 80))
    if (!n) return
    await exportTo('Notiz exportieren', `${noteFileName(n)}.md`, 'md', (file) => {
      const folder = `${basename(file).replace(/\.md$/i, '')}-bilder`
      return noteMarkdown(n, (name) => {
        mkdirSync(join(dirname(file), folder), { recursive: true })
        try { copyFileSync(data.path(`shots/${name}`), join(dirname(file), folder, name)) } catch {} // a synced note's picture stayed on the other device
        return `${encodeURIComponent(folder).replace(/\(/g, '%28').replace(/\)/g, '%29')}/${name}`
      })
    })
  })
  on('notes:image', (url) => { const s = str(url ?? '', 30_000_000); return /^data:image\/[a-z+]+;base64,/i.test(s) ? storeImage(nativeImage.createFromDataURL(s)) : '' })
  on('notes:typing', (on) => { noteTyping = on === true })
  // The page only tells positions; whatever it claims is cut down to plain numbers.
  on('notes:tops', async (wait) => {
    const wc = tabs.currentWc()
    if (!wc) return null
    const got: unknown = await wc.executeJavaScript(markTopsScript(wait === true), true).catch(() => null)
    if (!got || typeof got !== 'object' || wc.isDestroyed()) return null
    const zoom = wc.getZoomFactor()
    return Object.fromEntries(Object.entries(got).slice(0, 500).filter(([, top]) => Number.isFinite(top)).map(([id, top]) => [id.slice(0, 80), Math.round((top as number) * zoom)]))
  })
  on('notes:scroll', (id) => {
    const n = notes.notes.find((x) => x.id === str(id, 80))
    if (!n?.url) return
    // Another copy of the same document in front (a downloaded PDF): the passage is here, no need to leave.
    const front = tabs.currentWc()
    if (n.print && front && !front.isDestroyed() && printOf(front, front.getURL()) === n.print) {
      if (screen !== 'browse') setScreen('browse')
      void goToNote(front, n.id)
      send('notes', buildNotesPayload(n.id))
      return
    }
    // The page (its open tab, if there is one) with the note beside it, at the passage.
    const here = () => normalizePageKey(tabs.current()?.url ?? '') === n.url
    if (!here()) {
      const open = tabs.list().find((t) => normalizePageKey(t.url) === n.url)
      if (open) tabs.activate(open.id); else tabs.create(n.url, true)
    }
    if (screen !== 'browse') setScreen('browse')
    const wc = tabs.currentWc()
    if (wc && !wc.isLoading() && normalizePageKey(wc.getURL()) === n.url) void goToNote(wc, n.id)
    else passageWanted = n.quote || n.area || n.time !== undefined ? { id: n.id, url: n.url } : null
    send('notes', buildNotesPayload(n.id))
  })
  on('notes:new', () => newNote())
  on('notes:open', (id, here) => { const n = str(id, 80); if (cleanNote({ id: n, text: '' })) openNoteTab(n, here === true) })
  on('notes:shot', async (id) => {
    const wc = tabs.currentWc()
    const cur = tabs.current()
    const url = normalizePageKey(cur?.url ?? '')
    if (!wc || !cur || !url) return null
    const name = storeImage(await wc.capturePage())
    if (!name) return null
    const prev = notes.notes.find((n) => n.id === str(id ?? '', 80) && n.url === url)
    const text = prev?.text ? `${prev.text}\n${imageLine(name)}` : imageLine(name)
    const r = putNote(notes, { id: prev?.id ?? newNoteId(Date.now()), text, url, title: cur.customTitle || cur.title, local: cur.priv || undefined }, Date.now())
    notes = r.store
    saveNotes()
    return r.note
  })
  on('notes:shot-data', (name) => {
    const n = str(name ?? '', 90)
    if (!/^[a-z0-9~-]+\.png$/i.test(n)) return ''
    try { return `data:image/png;base64,${readFileSync(data.path(`shots/${n}`)).toString('base64')}` } catch { return '' }
  })
  on('site:info', () => buildSiteInfo())
  on('site:toggle-blocker', () => toggleSiteBlocker())
  const toggleSiteBlocker = () => {
    const wc = tabs.currentWc()
    const host = exemptHost(wc?.getURL() ?? '')
    if (!wc || !host) return buildSiteInfo()
    // A listed parent domain (example.com) covers this page; switching it back on must remove that entry, not add the subdomain.
    const covering = blockerOffHosts.filter((x) => isExempt(wc.getURL(), [x]))
    blockerOffHosts = covering.length ? blockerOffHosts.filter((x) => !covering.includes(x)) : toggleExempt(blockerOffHosts, host)
    data.write('blockeroff.json', JSON.stringify(blockerOffHosts))
    blocker.reset(wc.id)
    syncAdblock()
    wc.reload()
    return buildSiteInfo()
  }
  // Right click on the VPN or blocker button: what it is doing now, and the switches for it.
  const shieldMenu = (kind: 'vpn' | 'blocker') => {
    const wc = tabs.currentWc()
    const url = wc?.getURL() ?? ''
    const t = (s: string) => translate(config.appearance.language, s)
    const info = (label: string): Electron.MenuItemConstructorOptions => ({ label: t(label), enabled: false })
    const items: Electron.MenuItemConstructorOptions[] = []
    if (kind === 'blocker') {
      const ads = config.privacy.blocker, trackers = config.privacy.tracker_blocker
      // Switches only. What was blocked is counted in one place: Website-Info.
      items.push({ label: t('Werbung blockieren'), type: 'checkbox', checked: ads, click: () => void setConfigValue('privacy', 'blocker', !ads) },
        { label: t('Tracker blockieren'), type: 'checkbox', checked: trackers, click: () => void setConfigValue('privacy', 'tracker_blocker', !trackers) })
      if (blocking() && wc && exemptHost(url)) items.push({ label: t('Auf dieser Website blockieren'), type: 'checkbox', checked: !isExempt(url, blockerOffHosts), click: () => void toggleSiteBlocker() })
      items.push({ type: 'separator' }, { label: t('Website-Info und Datenschutz'), enabled: /^https?:/i.test(url), click: () => void runCommand('site_info') })
    } else {
      const on = config.privacy.vpn
      const country = VPN_COUNTRIES[config.privacy.vpn_country] ?? 'Automatisch'
      items.push(info(`${t('Land')}: ${t(country)}`), info('Gratis, ohne Konto. Nur dieser Browser, langsamer'),
        { type: 'separator' }, { label: t('VPN an'), type: 'checkbox', checked: on, click: () => void setConfigValue('privacy', 'vpn', !on) })
    }
    items.push({ label: t('Datenschutz-Einstellungen'), click: () => { setScreen('settings'); send('settings-page', 'datenschutz') } })
    Menu.buildFromTemplate(items).popup()
  }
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
  on('update:state', () => updater?.get())
  on('update:check', () => { void updater?.check(true) })
  on('update:install', () => updater?.install())
  on('peek:open', (url, title) => { void openPeek(str(url, URL_MAX), typeof title === 'string' ? str(title, 200) : '') })
  on('default:status', () => defaultBrowserStatus())
  on('default:open', () => openDefaultBrowserSettings())
  on('repair:scan', () => scanRepair(repairContext()))
  on('repair:run', (id) => {
    if (id !== null && id !== undefined && !isRepairId(id)) throw new Error('bad argument')
    return runRepair(repairContext(), id === null || id === undefined ? undefined : id)
  })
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
    const r = await askBox({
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
/** First start: 90 % of the work area, but never smaller than the old 1280×800 and never bigger than 1760×1100. */
function defaultSize(): { width: number; height: number } {
  const a = displays.getPrimaryDisplay().workAreaSize
  return { width: Math.min(1760, Math.max(1280, Math.round(a.width * 0.9))), height: Math.min(1100, Math.max(800, Math.round(a.height * 0.9))) }
}
type SavedTab = { url: string; title: string; customTitle?: string; spaceId?: string; pinId?: string; groupId?: string; lastActive?: number }
type SavedWindow = { bounds?: Electron.Rectangle; maximized?: boolean; tabs?: SavedTab[]; groups?: unknown; active?: number }

// Set once in createWindow, shared by all windows.
let sessionFor: TabHost['sessionFor']

// One browser window with its own shell and tabs. Everything else (data, blocker, extensions, sync) is shared.
function openWindow(state: SavedWindow, first: boolean, priv = false): Shell {
  const dark = nativeTheme.shouldUseDarkColors
    const seen = state.bounds && fitRect(state.bounds, displays.getDisplayMatching(state.bounds).workArea, 0)
  const w = new BaseWindow({
    width: seen?.width ?? defaultSize().width, height: seen?.height ?? defaultSize().height,
    x: seen?.x, y: seen?.y,
    minWidth: 640, minHeight: 420, show: false,
    backgroundColor: (dark ? CHROME.dark : CHROME.light).bg,
    title: 'Gusearch',
    icon: nativeImage.createFromPath(join(__dirname, 'icons', `gusearch-${iconVariant()}.png`)),
    titleBarStyle: 'hidden',
    ...(process.platform === 'darwin' ? { trafficLightPosition: { x: 16, y: 16 } } : {}),
  })
  applyNativeGlass(w)
  if (state.maximized) w.maximize()
  const u = new WebContentsView({
    webPreferences: { session: session.fromPartition('persist:main'), preload: join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  })
  u.setBackgroundColor('#00000000')
  w.contentView.addChildView(u)
  const s = { win: w, ui: u, screen: 'browse', find: { open: false, active: 0, total: 0 }, title: '', priv } as unknown as Shell

  s.tabs = new TabManager(boundTo(s, {
    win: w, ui: u,
    sessionFor,
    onPageArea: (area, panel) => placeCorners(w, area, panel),
    unsafeCert: (url) => certUsed.has(siteHost(url)),
    spaceId: () => ws.spaces[0]!.id,
    priv,
    openPrivate: (url) => openPrivate(url),
    sleepPinned: () => config.tabs.sleep_pinned,
    onClosed: () => { undoBatch = 0 },
    onPrivateEmpty: () => {
      if (shells.some((x) => x.tabs.list().some((t) => t.priv))) return // another window still has private tabs
      void privSes.clearStorageData(); void privSes.clearCache()
    },
    blockedCount: (id) => blocker.blocked(id),
    cardRadius: () => Math.round(WINDOW_RADIUS * shapeVars(config.appearance.tab_radius).round),
    claudeMark: (id) => claude?.mark(id),
    notePage: (id) => {
      const ses = session.fromPartition('persist:main') // the one the extensions are in
      if (!ses.extensions.getExtension(CLAUDE_ID) && !process.env.GUS_TEST_NOTEPAGE) return undefined
      const view = makeNotePage(ses, id)
      view.webContents.on('did-finish-load', () => {
        if (!view.webContents.getURL().startsWith(NOTE_PAGE)) return
        view.webContents.setZoomFactor(config.appearance.ui_scale / 100)
        view.webContents.send('config', configForNote(configState()))
      })
      return view
    },
    onMainNavigation: (id) => blocker.reset(id),
    onLinkHover: (url, ses) => preconnectOrigin(url, undefined, ses),
    onUrl: (url, wc) => offerExtension(url, wc),
    onPageReady: (wc) => { applySiteRules(wc); onPage(wc, config, () => closeByWc(wc)); return showDocument(wc) },
    onFavicon: (wc, urls, priv) => { if (!priv) { const h = hostOf(wc.getURL()); if (h) void favicons.fetchFor(h, urls, wc.session) } },
    onViewCreated: (wc) => { wc.setWebRTCIPHandlingPolicy(webRtcPolicy()); ext.addTab(wc, w) },
    onActivated: (wc) => { ext.selectTab(wc); denyPendingExcept(wc.id); offerExtension(wc.getURL(), wc) },
    engine: (spaceId) => {
      const sid = spaceId ?? tabs?.current?.()?.spaceId
      const space = sid ? ws.spaces.find((s) => s.id === sid) : undefined
      return { template: space?.searchEngine || config.search.engine, httpsUpgrade: config.privacy.https_upgrade, keywords: config.keywords }
    },
    cleanLinks: () => config.privacy.clean_links,
    rewrites: () => config.rewrites,
    blockPopups: () => config.privacy.block_popups,
    mailTemplate: () => config.search.mail,
    autoTranslate: () => config.search.auto_translate,
    translateTarget: () => config.appearance.language,
    translationUrl: (url, target) => translatedPageUrl(config.search.translate, url, target),
    closeAfterHours: () => config.tabs.close_after_hours,
    autoPip: () => config.tabs.auto_pip,
    mouseGestures: () => config.tabs.mouse_gestures,
    onOpenCommand: () => setScreen('command', ''),
    onContextHighlight: highlightSelection,
    onContextTask: taskFromSelection,
    onImage: (wc, what, src) => { void imageCommand(wc, what, src) },
    onVideoNote: (wc) => { void videoNote(wc) },
    sourceKnown: (url) => !!sourceOfUrl(url),
    // A click on a marked passage opens its note. Read from main with a trusted mouse event: pages get no channel into the browser.
    onPageClick: (wc, x, y) => {
      if (!marksOf(wc.getURL(), wc).length && !areasOf(wc.getURL(), wc).length) return
      const zoom = wc.getZoomFactor() || 1
      void wc.executeJavaScript(markAtScript(x / zoom, y / zoom)).then((id: string) => { if (id && notes.notes.some((n) => n.id === id)) send('notes', buildNotesPayload(id)) }).catch(() => {})
    },
    onPopupBlocked: () => toast({ id: 'popup', text: 'Pop-up blockiert', done: true, ok: false }),
    extensionMenu: (wc, p) => ext.menuItems(wc, p),
    panelWidth: () => config.appearance.panel_width * config.appearance.ui_scale / 100,
    onSidePanel: (width) => send('side-panel', width === null ? null : width * 100 / config.appearance.ui_scale),
    say: tell,
    print: printPage,
    onHung: (id, hung) => {
      const key = `hung${id}`
      if (!hung) return toast({ id: key, text: '', gone: true })
      toastActions.set(key, () => tabs.reloadHung(id))
      toast({ id: key, text: 'Diese Seite antwortet nicht', done: true, ok: false, open: 'Tab neu laden', stay: true })
    },
    confirmLeave: () => askBox({ type: 'question', buttons: ['Bleiben', 'Seite verlassen'], defaultId: 0, cancelId: 0, title: 'Seite verlassen?', message: 'Seite verlassen?', detail: 'Nicht gespeicherte Eingaben auf dieser Seite gehen verloren.' }).then((r) => r.response === 1),
    onExternal: (url) => askExternal(url),
    readLater: (url, title) => addToReadLater(url, title),
    focusBlock,
    pause: (url) => breath(url, config),
    quietTitles: () => config.tabs.quiet_titles,
    fade: () => config.tabs.fade,
    onFaded: (url, title) => { if (!noHistoryHosts.some((h) => hostMatches(hostOf(url), h))) faded(url, title) },
    onCreated: joinIntent,
    onLeave: takeThumb,
    motion: () => !config.appearance.fast_mode && !systemPreferences.getAnimationSettings().prefersReducedMotion,
    pinLinksPeek: () => config.tabs.pin_links === 'peek',
    gesture: (strokes) => gestureTarget(strokes, config.gestures, (id) => id in ACTIONS || ALL_COMMANDS.some((c) => c.id === id)),
    runGesture: (id) => { if (id in ACTIONS) run(id as ActionName); else void runCommand(id) },
    runAction: (a) => { if (a in ACTIONS) run(a as ActionName) },
    runCommand: (id) => void runCommand(id),
    autoSleep: () => config.tabs.auto_sleep,
    sleepAfterMinutes: (spaceId) => config.tabs.auto_sleep ? ws.spaces.find((s) => s.id === spaceId)?.sleepAfterMinutes ?? config.tabs.sleep_after_minutes : 0,
    keepAwakeFor: (url) => { const host = hostOf(url); return !!host && awakeHosts.some((h) => hostMatches(host, h)) },
    memoryPressure: () => { const m = process.getSystemMemoryInfo(); return underPressure(m.free, m.total) },
    backgroundSleepMinutes: () => config.tabs.background_sleep_minutes,
    onChange: followTab,
    onFind: (f) => { find = { ...find, ...f }; send('find', find) },
    onVisit: (url, title, typed) => { hintDrm(url); if (noHistoryHosts.some((h) => hostMatches(hostOf(url), h))) return; const v = data.history.add(url, title, Date.now(), typed); if (v) data.appendVisit(v) },
    onTitle: (url, title) => { if (noHistoryHosts.some((h) => hostMatches(hostOf(url), h))) return; data.history.setTitle(url, title); const v = data.history.get(url); if (v) data.appendVisit(v) },
    onKey: (input) => onKey(input) || (!capturing && ext.command(input, tabs.currentWc()!)),
    onFullscreen: (on) => { w.setFullScreen(on); u.setVisible(!on); tabs.setFullscreen(on); fullscreenCorners(w, on) },
    isBookmarked: (u) => data.bookmarks.has(u),
    noteCount: (u) => notesHere(u).length,
    settingsOpen: () => screen === 'settings' || screen === 'layout', // both replace the page
    restack: () => { if (!tabs.hasPeek()) s.home.sync(); restackCorners(w); restackToast(w) },
  }))
  const bound = <A extends unknown[], R>(fn: (...a: A) => R) => (...a: A): R => within(s, () => fn(...a))
  s.home = new HomeCard({
    win: w,
    url: bound(() => { const t = tabs.current(); return screen === 'browse' && (!t || t.url === 'about:blank') ? homeCardAddress() : '' }),
    session: bound(() => sessionFor(false, tabs.currentSpace(ws.spaces[0]!.id))),
    shellOnTop: bound(() => uiHeld.has(u) || screen === 'command'),
    prepare: (wc) => wc.setWebRTCIPHandlingPolicy(webRtcPolicy()),
    ready: bound(applySiteRules),
    blocked: (url) => focusBlock(url) ?? breath(url, config)?.hint ?? null,
    key: bound((input) => onKey(input)),
    open: bound((url, background) => { if (background) tabs.create(url, false, '', { link: true }); else { tabs.navigate(url); setScreen('browse') } }),
    external: bound((url) => { if (/^mailto:/i.test(url)) tabs.openMail(url); else if (classifyScheme(url) === 'ask') askExternal(url) }),
    menu: bound(homeMenu),
    changed: bound((state) => { send('home', state); if (state.phase !== 'loading') tabs.syncVisibility() }),
  })
  shells.push(s)
  focused ??= s

  const layoutUi = () => within(s, () => { const [wdt = 0, hgt = 0] = w.getContentSize(); u.setBounds({ x: 0, y: 0, width: wdt, height: hgt }); tabs.layout() })
  const pushWindow = () => within(s, () => send('window', windowState()))
  w.on('focus', () => { focused = s; if (!depth) use(s) })
  w.on('resize', layoutUi)
  w.on('app-command', (_e, cmd) => within(s, () => { if (cmd === 'browser-backward') run('back'); else if (cmd === 'browser-forward') run('forward') })) // mouse side buttons on Windows
  w.on('maximize', pushWindow)
  w.on('unmaximize', pushWindow)
  w.on('enter-full-screen', pushWindow)
  w.on('leave-full-screen', pushWindow)
  w.on('close', (e) => {
    if (!quitting && shells.length < 2 && within(s, holdForDownloads)) { e.preventDefault(); return } // the last window: closing it quits
    if (!quitting) data.flush('session.json', saveSession)
  })
  w.on('closed', () => {
    const last = shells.length < 2 // the last one stays on the list: the app is quitting
    s.home.dispose()
    if (!last) s.tabs.dispose()
    u.webContents.close()
    if (last) return
    shells.splice(shells.indexOf(s), 1)
    if (priv && !shells.some((x) => x.priv)) { void privSes.clearStorageData(); void privSes.clearCache() } // the last private window is gone
    if (focused === s) focused = shells[0]
    if (here === s) { here = undefined; use(focused!) }
    saveSessionSoon() // a window closed on its own does not come back
  })

  const uiWc = u.webContents
  uiWc.setWindowOpenHandler(() => ({ action: 'deny' }))
  uiWc.on('will-navigate', (e) => e.preventDefault())
  uiWc.on('before-input-event', (e, input) => {
    if (noteTyping && input.control && !input.shift && !input.alt && /^[biu]$/i.test(input.key)) return
    if (input.type === 'keyDown' && within(s, () => onKey(input))) e.preventDefault()
  })

  within(s, () => {
  layoutUi()
  uiWc.loadFile(join(__dirname, 'ui', 'index.html'))
  T('ui-load-start')
  uiWc.once('did-finish-load', () => T('ui-loaded'))
  uiWc.once('did-finish-load', () => within(s, () => {
    uiWc.setZoomFactor(config.appearance.ui_scale / 100)
    sendConfig()
    send('window', windowState())
    pushTabs()
    pushProfiles()
    applyShellCss()
    send('sync', sync.status())
    if (screen !== 'browse') send('screen', { screen }) // a restored settings tab was chosen before the shell could listen
    // Opened with nothing to show: the address bar is only marked (like after Tab); the first keystroke opens the big search.
    const cur = tabs.current()
    if (screen === 'browse' && (!cur || cur.url === 'about:blank')) { ui.webContents.focus(); send('arm-bar') }
  }))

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
  } else if (config.tabs.home && first && !homeCardAddress()) {
    tabs.create(config.tabs.home, true)
  } // otherwise no tab at all: the start page shows and "Neuer Tab" is the highlighted entry
    w.show()
    T('window-shown')
    if (first) rmSync(HANDOFF, { force: true }) // the profile before this one may close now
    if (!tabs.currentWc()) u.webContents.focus() // nothing to show: the shell holds the keyboard, so the marked address bar gets the first key
  })
  return s
}

// Ctrl+N: an empty window a little down and to the right of this one.
const nextBounds = (): Electron.Rectangle => { const b = win.getNormalBounds(); return { x: b.x + 32, y: b.y + 32, width: b.width, height: b.height } }
function openSecondWindow(): void { openWindow({ bounds: nextBounds() }, false) }

// Private tabs live in a window of their own, as in every browser. It is never saved.
function openPrivate(url = 'about:blank'): void {
  const open = shells.find((x) => x.priv)
  const s = open ?? openWindow({ bounds: nextBounds() }, false, true)
  within(s, () => {
    if (url !== 'about:blank') { tabs.create(url, true); setScreen('browse') }
    else if (open) { tabs.deselect(); setScreen('command', '') } // a new window already stands on its start page
  })
  if (open) s.win.focus()
}

// What arrives from outside (snoozed, phone, extensions, a second start) belongs in a normal window.
const normalShell = (): Shell => shells.find((s) => s === focused && !s.priv) ?? shells.find((s) => !s.priv) ?? openWindow({ bounds: nextBounds() }, false)
const inNormalWindow = <T>(fn: () => T): T => within(normalShell(), fn)
// For readers from outside (local API): never the private window's tabs, and no window is opened just to look.
const readNormal = <T>(fn: () => T): T => { const s = shells.find((x) => x === focused && !x.priv) ?? shells.find((x) => !x.priv); return s ? within(s, fn) : fn() }

function createWindow(): void {
  let state: SavedWindow & { windows?: SavedWindow[] } = {}
  try { state = JSON.parse(data.read('session.json') ?? '{}') } catch { /* unreadable session: start fresh */ }
  const from = takeHandoff() // a profile switch: open where the other profile's window was
  if (from?.bounds) state = { ...state, bounds: from.bounds, maximized: from.maximized }

  braveActive = existsSync(join(braveDir, 'engine.bin'))
  if (!braveActive) console.warn('blocker: Brave engine not built (`npm run brave`), using the Ghostery engine')
  const ses = session.fromPartition('persist:main')
  privSes = session.fromPartition('gusearch-private') // no "persist:" prefix: kept in memory only
  const configureSession = (s: Electron.Session, priv: boolean): Electron.Session => {
    if (configuredSessions.has(s)) return s
    configuredSessions.add(s)
    s.setUserAgent(defaultUa())
    s.registerPreloadScript({ type: 'frame', filePath: join(__dirname, 'compat.js') })
    if (!priv) s.registerPreloadScript({ type: 'frame', filePath: join(__dirname, 'passwords.js') })
    if (!priv) s.registerPreloadScript({ type: 'service-worker', filePath: join(__dirname, 'extworker.js') })
    s.setPermissionRequestHandler((wc, p, cb, details) => (wc ? askPermission(wc, p, (details as { requestingUrl?: string }).requestingUrl ?? '', priv, cb) : cb(false)))
    s.setPermissionCheckHandler((_wc, p, origin, details) => {
      // Reading what the person picked needs no question; writing only after their "yes" (askFileWrite).
      if ((p as string) === 'fileSystem') return (details as { fileAccessType?: string }).fileAccessType !== 'writable' || fileWriters.has(originOf(origin) ?? '')
      return decide(p, originOf(origin), perms) === 'allow'
    })
    setupDownloads(s, (t) => { send('toast', t) }, (id, p) => revealable.set(id, p), recordDownload, { dir: () => config.downloads.dir, ask: () => config.downloads.ask, sort: () => config.downloads.sort, parent: () => win, retry: (id, run) => toastActions.set(id, run) })
    setupHeaders(s, { engineUa, gpc: () => config.privacy.send_gpc, blockThirdPartyCookies: (top) => config.privacy.block_third_party_cookies && !isExempt(top, blockerOffHosts) })
    setupScreenShare(s)
    s.setSpellCheckerEnabled(spellLangs().length > 0)
    if (wantedProxy()) void s.setProxy(proxyConfig(wantedProxy())).catch(() => {})
    blocker?.addSession(s)
    applyShield()
    return s
  }
  configureSession(ses, false)
  configureSession(privSes, true)

  blocker = new (braveActive ? BraveBlocker : Blocker)([ses, privSes], () => { countBlocked(); pushBlockedSoon() }, (top) => isExempt(top, blockerOffHosts))
  blocker.setEnabled(blocking())
  // Load before any tab navigates, so not even the first request skips the filter. The shipped engine deserialises in tens of ms;
  // without it (no `npm run lists` yet) the lists are parsed from text, which takes seconds on the first start.
  try {
    if (blocker instanceof BraveBlocker) blocker.loadBrave(braveDir, join(__dirname, 'lists', 'resources.json'), data.path(braveLiveName(braveDir)))
    else if (!blocker.load(join(__dirname, 'lists'), data.path('blocker.bin'), data.path('lists-live.bin'))) console.warn('blocker: no lists found, run `npm run lists`')
  } catch (e) { console.error('blocker:', e) }
  T('blocker')
  claudePreloads(ses) // before and after the extension library
  ext = new Extensions(ses, data.dir, {
    window: () => focused!.win,
    createTab: (url, active) => inNormalWindow(() => tabs.ensureView(tabs.create(url, active, '', { raw: url.startsWith('chrome-extension://') }))),
    zoom: () => config.appearance.ui_scale / 100,
    selectTab: (wc) => { const s = shellOf(wc); if (s) within(s, () => tabs.activateByWc(wc)) },
    removeTab: (wc) => { const s = shellOf(wc); if (s) within(s, () => tabs.closeByWc(wc)) },
  })
  claudePreloads(ses)
  claude = setupClaude(ses, {
    log: (line) => { try { appendFileSync(data.path('claude.log'), `${new Date().toISOString()} ${line}\n`) } catch { /* diagnosis only */ } },
    changed: () => { setImmediate(() => { for (const s of shells) within(s, () => { if (!win.isDestroyed()) tabs.layout() }); pushTabs() }) },
    windowOf: (wc) => ext.windowOf(wc),
    setPanel: (wc, panel) => { const s = shellOf(wc); if (s) within(s, () => tabs.setSide(panel)) },
    // New tab, note, settings, private tab, isolated space: the extension library cannot be told about these.
    unseen: (tabId) => {
      const wc = webContents.fromId(tabId), s = wc && shellOf(wc)
      return !!s && within(s, () => {
        const front = tabs.currentWc()
        if (front && ext.windowOf(front)) return false
        tell('Claude kann diese Seite nicht sehen')
        return true
      })
    },
  })
  void ext.load()?.then(() => { loadBlocks(); sendConfig() }).catch((e) => console.error('extensions:', e)) // each extension with a button becomes an item of its own
  setTimeout(() => { if (autoUpdateExtensions()) void ext.update().then((n) => { if (n) { loadBlocks(); sendConfig() } }).catch((e) => console.error('extensions update:', e)) }, 30_000)
  T('blocker+ext')

  sessionFor = (priv, spaceId, pinId) => {
    if (priv) return privSes
    if (pinId && ws.pins.some((p) => p.id === pinId && p.essential)) return ses // essentials keep one login everywhere
    const sp = ws.spaces.find((s) => s.id === spaceId)
    if (sp?.isolated) return configureSession(session.fromPartition(`persist:space-${sp.id}`), false)
    return ses
  }
  const main = openWindow(state, true)
  win = main.win
  ui = main.ui
  main.win.show()
  main.win.on('focus', syncUsageTimer)
  main.win.on('focus', () => sync?.kick()) // coming back to this device: fetch what the others did
  main.win.on('blur', syncUsageTimer)
  main.win.on('minimize', syncUsageTimer)
  main.win.on('restore', syncUsageTimer)
  main.win.on('closed', syncUsageTimer)
  syncUsageTimer()
  api = makeApi()
  applyApi()
  openFromArgv(process.argv.slice(app.isPackaged ? 1 : 2))
  setTimeout(updateJumpList, 3000).unref() // a blocking shell call; Windows keeps the list of the last run until then
  T('tabs-created')
  scheduleUpdateChecks()
  scheduleListUpdates()
  watchDefaultBrowser()
  tabs.currentWc()?.once('did-finish-load', () => T('page-loaded'))
  if (process.env.GUS_TEST_PORT) { // test runs: on top keeps other windows out of screen grabs, click-through keeps the person's own mouse out of the test (its moves ended drags and hovers)
    win.setAlwaysOnTop(true, 'screen-saver')
    win.setIgnoreMouseEvents(true)
  }
  // Test hook only exists when the debug port env is set: faster scan and a clock skew, so sleeping is testable without waiting 20 minutes.
  const test = !!process.env.GUS_TEST_PORT
  const skew = test ? Number(process.env.GUS_TEST_SKEW_MIN ?? 0) * 60_000 : 0
  let awaySince: number | null = null // since when no window of the browser has had the focus
  setInterval(() => {
    const now = Date.now() + skew
    awaySince = BaseWindow.getFocusedWindow() ? null : awaySince ?? now
    everyShell(() => { tabs.sleepIdle(now, awaySince === null ? 0 : now - awaySince); tabs.closeIdle(now); tabs.refade(now) })
  }, test ? 500 : 15_000).unref()
  setInterval(() => { wakeSnoozed(); saveUsage(); saveCalm(); calmTick() }, test ? 500 : 30_000).unref()
  setInterval(applyForget, 3_600_000).unref()
  applyForget()
  wakeSnoozed() // what came due while the browser was closed
  nativeTheme.on('updated', () => { everyShell(paintCaption); sendConfig(); paintPdfs() })
  if (config.tabs.restore_session && state.windows?.length) {
    for (const extra of state.windows) openWindow(extra, false)
    main.win.focus()
  }
}

// The lists ship with the release and are refreshed while the browser runs; tests do not call out.
function scheduleListUpdates(): void {
  if (process.env.GUS_TEST_PORT) return
  const refresh = () => {
    if (!blocking() || !config.privacy.update_lists) return
    void refreshLists(join(__dirname, 'lists'), data.path(braveActive ? braveLiveName(braveDir) : 'lists-live.bin'), braveActive ? braveDir : undefined).then((bin) => { if (bin) blocker.swap(bin) }).catch((e) => console.warn('lists:', e instanceof Error ? e.message : e))
  }
  setTimeout(refresh, 20_000).unref()
  setInterval(refresh, 6 * 3_600_000).unref()
}

// Peek: flüchtiges Vorschaufenster für Links. Klein, immer im Vordergrund, kein Rahmen, schliesst sich selbst.
function openPeek(url: string, title: string): void {
  if (peekWin && !peekWin.isDestroyed()) { peekWin.focus(); return }
  const p = new BaseWindow({
    width: 560, height: 360, minWidth: 320, minHeight: 200, show: false,
    backgroundColor: '#00000000',
    title: `Vorschau – ${title || url}`,
    icon: nativeImage.createFromPath(join(__dirname, 'icons', `gusearch-${iconVariant()}.png`)),
    titleBarStyle: 'hidden',
    alwaysOnTop: true,
    skipTaskbar: true,
    frame: false,
    ...(process.platform === 'darwin' ? { trafficLightPosition: { x: 14, y: 14 } } : {}),
  })
  applyNativeGlass(p)
  const pv = new WebContentsView({
    webPreferences: { session: session.fromPartition('persist:main'), preload: join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  })
  pv.setBackgroundColor('#00000000')
  p.contentView.addChildView(pv)
  const layoutPeek = () => { const [wdt = 0, hgt = 0] = p.getContentSize(); pv.setBounds({ x: 0, y: 0, width: wdt, height: hgt }) }
  p.on('resize', layoutPeek)
  p.on('closed', () => { pv.webContents.close(); peekWin = undefined })
  const pwc = pv.webContents
  pwc.setWindowOpenHandler(() => ({ action: 'deny' }))
  pwc.on('will-navigate', (e) => e.preventDefault())
  pwc.on('did-finish-load', () => {
    pwc.setZoomFactor(config.appearance.ui_scale / 100)
    // Overlay mit Schliessen- und "Als Tab behalten"-Button, oben über der Webseite eingeblendet
    const css = '.peek-gs-overlay{position:fixed;top:0;left:0;right:0;height:44px;background:#2A2724;border-bottom:1px solid rgba(255,255,255,.065);color:#EDE8E0;font-family:system-ui,-apple-system,Segoe UI,Roboto;z-index:2147483647;display:flex;align-items:center;gap:8px;padding:0 12px;-webkit-app-region:drag}.peek-gs-overlay button{-webkit-app-region:no-drag;background:none;border:none;color:inherit;cursor:pointer;padding:6px 12px;font-size:13px;border-radius:6px;font-family:inherit}.peek-gs-overlay button:hover{background:rgba(255,255,255,.08)}.peek-gs-overlay .peek-gs-keep{background:#EDE8E0;color:#0F0D0B;font-weight:600}.peek-gs-overlay .peek-gs-keep:hover{opacity:.9}.peek-gs-url{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;color:#C9C1B6}'
    const js = `(function(){const bar=document.createElement('div');bar.className='peek-gs-overlay';bar.innerHTML='<button class="peek-gs-close" title="Schliessen">✕</button><span class="peek-gs-url">${url.replace(/'/g, "\\'")}</span><button class="peek-gs-keep" title="Als Tab behalten">Als Tab behalten</button>';document.documentElement.insertBefore(bar, document.documentElement.firstChild);bar.querySelector('.peek-gs-close').onclick=()=>window.close();bar.querySelector('.peek-gs-keep').onclick=()=>{if(window.gus){window.gus.invoke('peek:keep',{url:${JSON.stringify(url)},title:${JSON.stringify(title)}})}window.close()}})()`
    void pwc.insertCSS(css).catch(() => {})
    void pwc.executeJavaScript(js, true).catch(() => {})
  })
  layoutPeek()
  pwc.loadURL(url + (url.includes('?') ? '&' : '?') + `peek=1&t=${encodeURIComponent(title || '')}&ttl=10000`)
  peekWin = p
  p.show()
  p.focus()
}

// IPC-Handler für Peek werden in registerIpc() verbunden (unten).
app.on('second-instance', (_e, argv) => {
  // Another profile hands its window over to this one, which already runs: take its place.
  const from = takeHandoff()
  if (from) {
    const to = normalShell().win
    if (from.bounds) to.setBounds(fitRect(from.bounds, displays.getDisplayMatching(from.bounds).workArea, 0))
    if (from.maximized) to.maximize()
    to.show()
    to.focus()
    rmSync(HANDOFF, { force: true })
    return
  }
  const rest = argv.slice(1), o = launchOptions(rest)
  // Started again with nothing to open (middle click on the taskbar icon, the shortcut): another window, as in every browser.
  if (!urlsFromArgv(rest, existsSync).length && !o.newTab && !o.priv && !o.space) return openSecondWindow()
  const target = o.priv ? win : normalShell().win
  if (target.isMinimized()) target.restore()
  target.focus()
  openFromArgv(rest)
})

// The command line of this or a second start: addresses to open, in a space or privately; --new-tab and --private alone open an empty tab.
function openFromArgv(argv: string[]): void {
  const o = launchOptions(argv)
  const urls = urlsFromArgv(argv, existsSync)
  const space = o.space ? ws.spaces.find((s) => s.name.toLowerCase() === o.space.toLowerCase()) : undefined
  if (o.priv) {
    if (!urls.length) return openPrivate()
    for (const u of urls) openPrivate(u)
    return
  }
  inNormalWindow(() => {
    const make = (u: string): void => { tabs.create(u, true, '', space ? { spaceId: space.id } : {}) }
    if (urls.length) tabs.endFullscreen() // a link from another program must be seen
    for (const u of urls) make(u)
    if (!urls.length && (o.newTab || space)) {
      make('about:blank')
      if (homeCardAddress()) showStartPage()
      else setScreen('command', '')
    }
  })
}

// Windows: right-click on the taskbar icon offers the same entries. Only in the installed app (a dev run would point at electron.exe).
function updateJumpList(): void {
  if (process.platform !== 'win32' || !app.isPackaged || process.env.GUS_TEST_PORT) return
  try { app.setUserTasks(jumpTasks(ws.spaces, process.execPath)) } catch { /* the shell refused: no jump list */ }
}
app.on('window-all-closed', () => app.quit())
// Without preventDefault the engine refuses the certificate, which is the rule. Exceptions: asked for on the error page, or listed.
app.on('certificate-error', (e, _wc, url, _error, _certificate, callback) => {
  const host = siteHost(url)
  if (!certSession.has(host) && !parseSites(config.privacy.cert_exceptions).includes(host)) return
  e.preventDefault()
  certUsed.add(host)
  callback(true)
})
app.on('will-quit', () => { try { if (data) data.flushVisits() } catch { /* the history is a convenience, not a must */ } globalShortcut.unregisterAll(); saveStats(); saveUsage(); void api?.stop(); phone?.stop(); vpn?.stop() })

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

// Quitting cancels running downloads without a word, so it asks first. True = stay open for now.
let quitAnyway = false
let quitAsked = false
function holdForDownloads(): boolean {
  const n = runningDownloads()
  if (quitAnyway || !n || !win || win.isDestroyed()) return false
  if (!quitAsked) {
    quitAsked = true
    if (win.isMinimized()) win.restore()
    win.focus()
    void askBox({ type: 'warning', buttons: ['Weiter laden', 'Trotzdem beenden'], defaultId: 0, cancelId: 0, title: 'Beenden?', message: n === 1 ? 'Ein Download läuft noch' : 'Es laufen noch Downloads', detail: n === 1 ? 'Beim Beenden bricht er ab.' : 'Beim Beenden brechen sie ab.' })
      .then(({ response }) => { quitAsked = false; if (response === 1) { quitAnyway = true; app.quit() } })
  }
  return true
}

// "Delete cookies when closing": runs once, then the quit goes on. Off unless privacy.clear_on_exit is set.
let clearedOnExit = false
app.on('before-quit', (e) => {
  if (holdForDownloads()) { e.preventDefault(); return }
  if (!quitting && data && shells.length) data.flush('session.json', saveSession) // all windows are still there; closing them must not overwrite this
  quitting = true
  if (clearedOnExit || relaunching || process.env.GUS_TEST_PORT || !config?.privacy.clear_on_exit) return
  e.preventDefault()
  clearedOnExit = true
  const sessions = [...configuredSessions].filter((s) => s !== privSes)
  void Promise.all(sessions.map((s) => s.clearStorageData({ storages: ['cookies'] }).catch(() => {}))).finally(() => app.quit())
})

// Widevine (Netflix, Spotify, Disney+): only the castlabs build of Electron has the Component Updater that installs the CDM, and only it exports `components`.
// On stock Electron there is nothing to wait for. See docs/18-weiteres.md for how to switch the engine.
type Components = { whenReady: () => Promise<unknown>; enabled: boolean }
const widevine = (): Components | undefined => (electron as unknown as { components?: Components }).components
// The window does not wait for the CDM: on a fresh profile it is a download, and the start stood still for 3 s (measured).
// A streaming page that was opened before the CDM arrived is loaded once more.
//
// Measured with Chromium's NetLog (2026-12-15): with the plain call, the component updater asked update.googleapis.com
// on start and downloaded the CDM from edgedl.me.gvt1.com. Now the updater is only left enabled while the module is
// missing; a profile that already has it makes no request (measured: second start of the same profile stayed silent and
// still handed pages the key system). `privacy.drm = false` adds `--disable-component-update` before start, so nothing
// is asked for and no CDM is registered at all (measured: no Google packet, no key system).
let widevineRun: Promise<boolean> | null = null
function loadWidevine(): void {
  const c = widevine()
  if (!config.privacy.drm) {
    if (c) c.enabled = false // also stops a check that a previous run may have left enabled
    widevineOk = false
    widevineChecked = true
    widevineRun = null // switching back on in the settings may start a fresh attempt
    send('widevine', { available: false })
    return
  }
  if (widevineRun) return
  // Asking on every start would tell Google when this browser runs; a CDM that is already here needs no request.
  const installed = existsSync(join(app.getPath('userData'), 'WidevineCdm'))
  if (c) c.enabled = !installed // false: use what is on disk. true: one install, then off again below
  widevineRun = (c?.whenReady().then(() => true) ?? Promise.resolve(false)).catch(() => false).then((ok) => {
    if (c && ok) c.enabled = false
    widevineOk = ok
    widevineChecked = true
    send('widevine', { available: ok })
    if (ok) for (const wc of webContents.getAllWebContents()) if (drmService(wc.getURL())) wc.reload()
    return ok
  })
}
// Toolbar icons of extensions come as crx:// images. The scheme must be known before the app is ready; the library
// that serves it is loaded later, so it cannot register it itself.
protocol.registerSchemesAsPrivileged([{ scheme: 'crx', privileges: { standard: true, secure: true, bypassCSP: true, supportFetchAPI: true } }])

// PDFs follow the dark theme (appearance.pdf_dark). The viewer is a frame of its own inside the tab.
const pdfDark = (): boolean => !!config && config.appearance.pdf_dark && nativeTheme.shouldUseDarkColors
const paintPdfFrame = (f: Electron.WebFrameMain): void => { if (f.url.startsWith(PDF_VIEWER)) void f.executeJavaScript(pdfDarkScript(pdfDark())).catch(() => {}) }
function paintPdfs(): void {
  for (const wc of webContents.getAllWebContents()) if (!wc.isDestroyed()) { wc.mainFrame.framesInSubtree.forEach(paintPdfFrame); pdfSetDark(wc, pdfDark()) }
}
app.on('web-contents-created', (_e, wc) => {
  wc.on('did-frame-finish-load', (_ev, _main, pid, rid) => { const f = webFrameMain.fromId(pid, rid); if (f) paintPdfFrame(f) })
})

// The small profile files that are held in memory. Read at the start, and again when sync replaces them.
function loadProfileFiles(): void {
  try { hidden = JSON.parse(data.read('hidden.json') ?? '{}') as HiddenRules } catch { hidden = {} }
  try { const d: unknown = JSON.parse(data.read('dusk.json') ?? '[]'); dusk = Array.isArray(d) ? d.filter((x): x is string => typeof x === 'string') : [] } catch { dusk = [] }
  try { const j: unknown = JSON.parse(data.read('jsoff.json') ?? '[]'); jsOffHosts = Array.isArray(j) ? j.filter((x): x is string => typeof x === 'string') : [] } catch { jsOffHosts = [] }
  try {
    const z: unknown = JSON.parse(data.read('sitezoom.json') ?? '{}')
    siteZoom = z && typeof z === 'object' && !Array.isArray(z) ? Object.fromEntries(Object.entries(z as Record<string, unknown>).filter(([host, value]) => /^[a-z0-9.-]+$/i.test(host) && Number.isInteger(value) && (value as number) >= 50 && (value as number) <= 300)) as Record<string, number> : {}
  } catch { siteZoom = {} }
  try { const a: unknown = JSON.parse(data.read('awake.json') ?? '[]'); awakeHosts = Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string' && /^[a-z0-9.-]+$/i.test(x)).slice(-500) : [] } catch { awakeHosts = [] }
  try { const a: unknown = JSON.parse(data.read('nohistory.json') ?? '[]'); noHistoryHosts = Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string' && /^[a-z0-9.-]+$/i.test(x)).slice(-500) : [] } catch { noHistoryHosts = [] }
  try { const a: unknown = JSON.parse(data.read('blockeroff.json') ?? '[]'); blockerOffHosts = Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string' && /^[a-z0-9.-]+$/i.test(x)).slice(-MAX_EXEMPT) : [] } catch { blockerOffHosts = [] }
  try { readLater = parseReadLater(JSON.parse(data.read('readlater.json') ?? '[]')) } catch { readLater = [] }
  try { snoozed = parseSnoozed(JSON.parse(data.read('snoozed.json') ?? '[]')) } catch { snoozed = [] }
  try { perms = JSON.parse(data.read('permissions.json') ?? '{}') as Remembered } catch { perms = {} }
}

app.whenReady().then(async () => {
  if (!primary) return
  applyStaged(app.getPath('userData')) // before any session opens its storage
  T('ready')
  data = new Data(app.getPath('userData'))
  if (!data.has('config.toml')) data.write('config.toml', withLanguage(readFileSync(join(__dirname, 'defaults', 'config.toml'), 'utf8'), 'en'))
  loadProfileFiles()
  try {
    const l: unknown = JSON.parse(data.read('downloads.json') ?? '[]')
    downloads = Array.isArray(l) ? l.filter((x): x is Download => !!x && typeof x.name === 'string' && typeof x.path === 'string' && typeof x.ts === 'number').slice(0, 200) : []
  } catch { downloads = [] }
  // notes.json replaces annotations.json, which is only read and stays as it was.
  const savedNotes = data.read('notes.json')
  try {
    notes = parseNotes(JSON.parse(savedNotes ?? data.read('annotations.json') ?? 'null'))
    if (notes.notes.length) writeNotes()
    sweepImages()
  } catch { notes = emptyNotes(); if (savedNotes) data.write('notes.broken.json', savedNotes) } // no sweep: the pictures may belong to the broken file
  try { sources = parseSources(JSON.parse(data.read('sources.json') ?? '[]')) } catch { sources = [] }
  try { snapshots = parseSnapshots(JSON.parse(data.read('snapshots.json') ?? '[]')) } catch { snapshots = [] }
  try { usage = parseUsage(JSON.parse(data.read('usage.json') ?? '{}')) } catch { usage = {} }
  loadCalm(data)
  favicons = new Favicons(data.dir, (host) => send('favicon', host))
  try { ws = parseWorkspace(JSON.parse(data.read('workspace.json') ?? 'null')) } catch { ws = emptyWorkspace() }
  // A process cannot start from inside the asar archive; electron-builder unpacks dist/tor next to it.
  vpn = new Vpn(join(__dirname, 'tor').replace(/app\.asar([\\/])/, 'app.asar.unpacked$1'), data.path('vpn'), () => { applyProxy(); sendConfig() })
  vpn.rebound = applyProxy
  if (!data.has('defaults.2')) { // once: profiles from before the stricter privacy defaults
    const text = data.read('config.toml')
    if (text !== null && migrateDefaults(text) !== text) data.write('config.toml', migrateDefaults(text))
    data.write('defaults.2', '')
  }
  if (!data.has('defaults.4')) { // once: the last session's tabs come back again
    const text = data.read('config.toml')
    if (text !== null && restoreTabsByDefault(text) !== text) data.write('config.toml', restoreTabsByDefault(text))
    data.write('defaults.4', '')
  }
  applyConfigText(data.read('config.toml') ?? '')
  // Reload when the file changes on disk. Our own writes arrive with identical text and are skipped.
  let t: NodeJS.Timeout | undefined
  // Only the files we care about are watched. A recursive watch on the profile would wake us for every cache and cookie write Chromium makes.
  const onFile = (n: string) => {
    if (isSynced(n)) sync?.kick()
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
  const SUBS = ['themes', 'blocks', 'extensions', 'extensions-off']
  watch(data.dir, (_ev, name) => { const n = String(name); if (SUBS.includes(n)) watchSub(n); onFile(n) }).on('error', () => {})
  SUBS.forEach(watchSub)
  const files: FileHost = {
    data: () => data,
    ext: () => ext,
    filesChanged: (names) => {
      loadProfileFiles()
      loadBlocks()
      applyShellCss()
      sendConfig()
      if (names.includes('widgets.json')) send('widgets-synced', storedWidgets())
    },
    extensionsChanged: () => { loadBlocks(); sendConfig() },
  }
  sync = new SyncService(data, {
    read: async (groups) => ({ bookmarks: [...data.bookmarks.all()], spaces: ws.spaces, pins: ws.pins, snapshots: [...snapshots], notes: notes.notes, settings: readSettings(configText, groups), ...await readParts(files, groups) }),
    write: async (s, before) => {
      if (s.notes) {
        const texts = notes.notes.map((n) => n.text).join('\n')
        notes = { notes: reconcile(before.notes ?? [], notes.notes, s.notes) }
        writeNotes()
        dropImages(texts)
        const wc = tabs.currentWc()
        if (wc) void markPage(wc)
        send('notes-changed')
      toNotePages('notes-changed')
        pushTabs()
      }
      // What was changed here while the pass ran stays; the next pass sends it.
      data.bookmarks.load(keepEdits(before.bookmarks, data.bookmarks.all(), s.bookmarks, (b) => b.u))
      data.saveBookmarks()
      const spaces = keepEdits(before.spaces, ws.spaces, s.spaces, (x) => x.id)
      const pins = keepEdits(before.pins, ws.pins, s.pins, (p) => p.id)
      ws = { spaces, pins: pins.map((p) => (spaces.some((x) => x.id === p.spaceId) ? p : { ...p, spaceId: spaces[0]!.id })) }
      if (s.snapshots) { snapshots = keepEdits(before.snapshots ?? [], snapshots, s.snapshots, (x) => x.id).slice(0, 100); saveSnapshots() }
      data.write('workspace.json', JSON.stringify(ws, null, 1))
      everyShell(() => tabs.reconcile(ws.spaces.map((x) => x.id), ws.pins.map((x) => x.id)))
      pushTabs()
      const next = applySettings(configText, before.settings ?? {}, s.settings ?? {})
      if (next !== configText) { data.write('config.toml', next); applyConfigText(next) }
      await writeParts(files, s, before)
    },
    intervalMinutes: () => config.sync.interval_minutes,
    onStatus: (s) => send('sync', s),
  })
  T('data')
  registerIpc()
  createWindow()
  T('window-done')
  // 60 block files are only needed by the shell, which asks after it has loaded: the first tab is already on its way then.
  loadBlocks()
  sync.schedule()
  if (sync.status().enabled) setTimeout(() => void sync.now(), 3000).unref()
})
