// config.toml: schema, validation with per-key fallback, and a comment-preserving writer. Pure.
import { parse, TomlError } from 'smol-toml'
import { parseAccel } from './keys.ts'
import { ACTIONS, type ActionName } from './actions.ts'
import { validateSite, type SiteRule } from './sites.ts'
import { validateKeyword, type Keyword } from './keywords.ts'
import { validateRewrite, type Rewrite } from './rewrite.ts'
import { parseGestures } from './gestures.ts'
import { DEFAULT_BLOCK, validHostList } from './focus.ts'
import { validSiteList } from './certs.ts'
import { DEFAULT_ENDPOINT, validEndpoint } from './summarize.ts'
import { validProxy, SECURE_DNS, type SecureDns } from './proxy.ts'
import { validCountry, VPN_COUNTRIES } from './vpn.ts'
import { validMailTemplate } from './mail.ts'
import { isAccent } from './color.ts'
import { validTime } from './schedule.ts'
import { validRepo } from './update.ts'
import { validTimes } from './calm.ts'

export { ACTIONS, type ActionName }

export type Config = {
  appearance: { language: 'de' | 'en'; theme: 'light' | 'dark' | 'system' | 'schedule'; dark_from: string; dark_until: string; style: 'solid' | 'aero' | 'mica' | 'acrylic' | 'glass'; accent: string; accent_from_page: boolean; sidebar_tint: 'off' | 'soft' | 'bold'; icon: 'accent' | 'white' | 'black'; tab_radius: string | number; layout: 'left' | 'right' | 'compact' | 'top'; density: 'compact' | 'normal' | 'roomy'; ui_scale: number; sidebar_width: number; panel_width: number; shortcut_hints: boolean; pdf_dark: boolean; theme_css: string; fast_mode: boolean; liquid: boolean; hide_controls: boolean; collapse_bar: boolean; scroll_hide_bar: boolean; immersive: boolean }
  start: { background: 'none' | 'dawn' | 'ocean' | 'forest' | 'dusk' | 'graphite' | 'image'; links: 'bookmarks' | 'custom' | 'off'; clock: boolean; shelf: boolean; recent: boolean }
  api: { enabled: boolean; port: number; allow_control: boolean; notes: boolean; remote_debugging: boolean; debug_port: number }
  search: { engine: string; mail: string; translate: string; auto_translate: boolean; builtin_keywords: boolean }
  tabs: { auto_sleep: boolean; sleep_after_minutes: number; restore_session: boolean; sleep_pinned: boolean; close_after_hours: number; auto_pip: boolean; mouse_gestures: boolean; new_tab: 'page' | 'float' | 'home'; home: string; tidy_after_hours: number; pin_links: 'tab' | 'peek'; share_site_process: boolean; background_sleep_minutes: number; fade: boolean; quiet_titles: boolean; close_button: boolean }
  privacy: { https_upgrade: boolean; blocker: boolean; tracker_blocker: boolean; clean_links: boolean; block_popups: boolean; proxy: string; update_lists: boolean; vpn: boolean; vpn_country: string; send_gpc: boolean; fingerprint_shield: boolean; block_third_party_cookies: boolean; clear_on_exit: boolean; screen_time: boolean; preconnect: boolean; passwords: boolean; drm: boolean; cert_exceptions: string; forget_days: number; secure_dns: SecureDns }
  web: { spellcheck: string }
  downloads: { dir: string; ask: boolean; sort: boolean }
  update: { check: boolean; nightly: boolean; repo: string }
  focus: { minutes: number; block: string; breathe: string; breathe_seconds: number; stop_sites: string; stop_screens: number; notifications: 'now' | 'bundled' | 'off'; bundle_times: string; suggest_unused: boolean }
  ai: { enabled: boolean; endpoint: string; model: string; key: string; language: 'de' | 'en' }
  window: { launcher_key: string }
  sync: { interval_minutes: number }
  keys: Record<ActionName, string>
  sites: SiteRule[]
  keywords: Keyword[]
  rewrites: Rewrite[]
  gestures: Record<string, string>
}

type Rule =
  | { t: 'enum'; values: readonly string[]; def: string }
  | { t: 'bool'; def: boolean }
  | { t: 'int'; min: number; max: number; def: number }
  | { t: 'engine'; def: string }
  | { t: 'name'; def: string }
  | { t: 'proxy'; def: string }
  | { t: 'country'; def: string }
  | { t: 'mail'; def: string }
  | { t: 'accel'; def: string }
  | { t: 'accent'; def: string }
  | { t: 'time'; def: string }
  | { t: 'radius'; def: string }
  | { t: 'url'; def: string }
  | { t: 'hosts'; def: string }
  | { t: 'sites'; def: string }
  | { t: 'endpoint'; def: string }
  | { t: 'text'; max: number; def: string }
  | { t: 'langs'; def: string }
  | { t: 'dir'; def: string }
  | { t: 'repo'; def: string }
  | { t: 'wrap'; def: string }
  | { t: 'times'; def: string }

const SCHEMA: Record<string, Record<string, Rule>> = {
  appearance: {
    language: { t: 'enum', values: ['de', 'en'], def: 'de' },
    theme: { t: 'enum', values: ['light', 'dark', 'system', 'schedule'], def: 'system' },
    dark_from: { t: 'time', def: '20:00' },
    dark_until: { t: 'time', def: '07:00' },
    accent: { t: 'accent', def: 'orange' },
    accent_from_page: { t: 'bool', def: false },
    sidebar_tint: { t: 'enum', values: ['off', 'soft', 'bold'], def: 'off' },
    style: { t: 'enum', values: ['solid', 'aero', 'mica', 'acrylic', 'glass'], def: 'solid' },
    icon: { t: 'enum', values: ['accent', 'white', 'black'], def: 'accent' },
    tab_radius: { t: 'radius', def: 'round' },
    layout: { t: 'enum', values: ['left', 'right', 'compact', 'top'], def: 'left' },
    density: { t: 'enum', values: ['compact', 'normal', 'roomy'], def: 'normal' },
    ui_scale: { t: 'int', min: 70, max: 160, def: 90 },
    sidebar_width: { t: 'int', min: 150, max: 420, def: 196 },
    panel_width: { t: 'int', min: 280, max: 900, def: 400 },
    shortcut_hints: { t: 'bool', def: true },
    theme_css: { t: 'name', def: '' },
    fast_mode: { t: 'bool', def: false },
    liquid: { t: 'bool', def: true },
    hide_controls: { t: 'bool', def: false },
    collapse_bar: { t: 'bool', def: false },
    scroll_hide_bar: { t: 'bool', def: false },
    immersive: { t: 'bool', def: false },
    pdf_dark: { t: 'bool', def: true },
  },
  search: {
    engine: { t: 'engine', def: 'https://duckduckgo.com/?q=%s' },
    mail: { t: 'mail', def: '' },
    translate: { t: 'wrap', def: 'https://translate.google.com/translate?sl=auto&tl=de&u=%s' },
    auto_translate: { t: 'bool', def: false },
    builtin_keywords: { t: 'bool', def: true },
  },
  tabs: {
    auto_sleep: { t: 'bool', def: true },
    sleep_after_minutes: { t: 'int', min: 0, max: 1440, def: 10 },
    background_sleep_minutes: { t: 'int', min: 0, max: 1440, def: 5 },
    share_site_process: { t: 'bool', def: true },
    restore_session: { t: 'bool', def: true },
    sleep_pinned: { t: 'bool', def: false },
    close_after_hours: { t: 'int', min: 0, max: 8760, def: 0 },
    auto_pip: { t: 'bool', def: false },
    mouse_gestures: { t: 'bool', def: true },
    new_tab: { t: 'enum', values: ['page', 'float', 'home'], def: 'page' },
    tidy_after_hours: { t: 'int', min: 0, max: 720, def: 72 },
    pin_links: { t: 'enum', values: ['tab', 'peek'], def: 'tab' },
    home: { t: 'url', def: '' },
    fade: { t: 'bool', def: true },
    quiet_titles: { t: 'bool', def: true },
    close_button: { t: 'bool', def: true },
  },
  privacy: {
    https_upgrade: { t: 'bool', def: true },
    blocker: { t: 'bool', def: true },
    tracker_blocker: { t: 'bool', def: true },
    update_lists: { t: 'bool', def: true },
    clean_links: { t: 'bool', def: true },
    block_popups: { t: 'bool', def: true },
    cert_exceptions: { t: 'sites', def: '' },
    proxy: { t: 'proxy', def: '' },
    vpn: { t: 'bool', def: false },
    vpn_country: { t: 'country', def: '' },
    send_gpc: { t: 'bool', def: true },
    fingerprint_shield: { t: 'bool', def: true },
    block_third_party_cookies: { t: 'bool', def: true },
    clear_on_exit: { t: 'bool', def: false },
    screen_time: { t: 'bool', def: true },
    preconnect: { t: 'bool', def: true },
    passwords: { t: 'bool', def: true },
    drm: { t: 'bool', def: true },
    forget_days: { t: 'int', min: 0, max: 365, def: 0 },
    secure_dns: { t: 'enum', values: SECURE_DNS, def: 'auto' },
  },
  start: {
    background: { t: 'enum', values: ['none', 'dawn', 'ocean', 'forest', 'dusk', 'graphite', 'image'], def: 'none' },
    links: { t: 'enum', values: ['bookmarks', 'custom', 'off'], def: 'bookmarks' },
    clock: { t: 'bool', def: false },
    shelf: { t: 'bool', def: true },
    recent: { t: 'bool', def: true },
  },
  focus: {
    minutes: { t: 'int', min: 5, max: 240, def: 25 },
    block: { t: 'hosts', def: DEFAULT_BLOCK },
    breathe: { t: 'hosts', def: '' },
    breathe_seconds: { t: 'int', min: 3, max: 60, def: 6 },
    stop_sites: { t: 'hosts', def: '' },
    stop_screens: { t: 'int', min: 2, max: 50, def: 8 },
    notifications: { t: 'enum', values: ['now', 'bundled', 'off'], def: 'now' },
    bundle_times: { t: 'times', def: '12:00, 17:00' },
    suggest_unused: { t: 'bool', def: true },
  },
  ai: {
    enabled: { t: 'bool', def: false },
    endpoint: { t: 'endpoint', def: DEFAULT_ENDPOINT },
    model: { t: 'text', max: 80, def: 'claude-haiku-5-5' },
    key: { t: 'text', max: 300, def: '' },
    language: { t: 'enum', values: ['de', 'en'], def: 'de' },
  },
  api: {
    enabled: { t: 'bool', def: false },
    port: { t: 'int', min: 1024, max: 65535, def: 7788 },
    allow_control: { t: 'bool', def: false },
    notes: { t: 'bool', def: false },
    remote_debugging: { t: 'bool', def: false },
    debug_port: { t: 'int', min: 1024, max: 65535, def: 9222 },
  },
  web: { spellcheck: { t: 'langs', def: '' } },
  downloads: { dir: { t: 'dir', def: '' }, ask: { t: 'bool', def: false }, sort: { t: 'bool', def: false } },
  update: { check: { t: 'bool', def: true }, nightly: { t: 'bool', def: false }, repo: { t: 'repo', def: 'Liveplay01/Gusearch' } },
  window: { launcher_key: { t: 'accel', def: '' } },
  sync: { interval_minutes: { t: 'int', min: 0, max: 1440, def: 1 } },
}

export function hasKey(section: string, key: string): boolean {
  return section === 'keys' ? key in ACTIONS : Object.hasOwn(SCHEMA[section] ?? {}, key)
}

export type Issue = { level: 'error' | 'warning'; message: string; line?: number }

export function defaults(): Config {
  const c: Record<string, unknown> = {}
  for (const [sec, keys] of Object.entries(SCHEMA)) {
    c[sec] = Object.fromEntries(Object.entries(keys).map(([k, r]) => [k, r.def]))
  }
  c.keys = { ...ACTIONS }
  c.sites = []
  c.keywords = []
  c.rewrites = []
  c.gestures = {}
  return c as unknown as Config
}

const RETIRED = new Set(['tabs.max_awake']) // gone, but still in people's files: ignored without a warning

function check(rule: Rule, v: unknown): string | null {
  switch (rule.t) {
    case 'enum': return typeof v === 'string' && rule.values.includes(v) ? null : `erlaubt: ${rule.values.join(', ')}`
    case 'bool': return typeof v === 'boolean' ? null : 'erwartet true oder false'
    case 'int': return Number.isInteger(v) && (v as number) >= rule.min && (v as number) <= rule.max ? null : `erwartet eine ganze Zahl von ${rule.min} bis ${rule.max}`
    case 'name': return typeof v === 'string' && /^[\w-]{0,40}$/.test(v) ? null : 'erwartet einen Dateinamen ohne Endung (Buchstaben, Ziffern, - und _)'
    case 'engine': return typeof v === 'string' && v.startsWith('https://') && v.includes('%s') ? null : 'erwartet eine https-Adresse mit %s'
    case 'proxy': return typeof v === 'string' && validProxy(v) ? null : 'erwartet leer oder z. B. socks5://127.0.0.1:9050 (http, https, socks4, socks5)'
    case 'country': return validCountry(v) ? null : `erwartet leer (Tor wählt selbst) oder einen Ländercode: ${Object.keys(VPN_COUNTRIES).join(', ')}`
    case 'mail': return typeof v === 'string' && validMailTemplate(v) ? null : 'erwartet leer oder eine https-Adresse mit %s für den Empfänger'
    case 'accent': return isAccent(v) ? null : 'erlaubt: orange, blue, green, violet, rose oder eine Farbe wie #2F6FE4'
    case 'endpoint': return validEndpoint(v) ? null : 'erwartet eine https-Adresse'
    case 'text': return typeof v === 'string' && v.length <= rule.max ? null : `höchstens ${rule.max} Zeichen`
    case 'hosts': return validHostList(v) ? null : 'erwartet Websites, durch Komma getrennt, z. B. "youtube.com, reddit.com"'
    case 'sites': return validSiteList(v) ? null : 'erwartet Websites oder IP-Adressen, durch Komma getrennt, z. B. "nas.local, 192.168.0.1"'
    case 'url': return typeof v === 'string' && (v === '' || /^(https?:\/\/|file:\/\/)\S+$/i.test(v)) && v.length <= 500 ? null : 'erwartet leer oder eine Adresse mit https://'
    case 'repo': return typeof v === 'string' && validRepo(v) ? null : 'erwartet "Besitzer/Name" eines GitHub-Projekts'
    case 'langs': return typeof v === 'string' && /^([a-z]{2,3}(-[A-Za-z]{2,4})?)?(\s*,\s*[a-z]{2,3}(-[A-Za-z]{2,4})?)*$/.test(v.trim()) ? null : 'erwartet leer oder Sprachcodes wie "de,en-US"'
    case 'dir': return typeof v === 'string' && v.length <= 260 && !/[<>"|?*\0]/.test(v) ? null : 'erwartet leer (Downloads-Ordner) oder einen Ordnerpfad'
    case 'wrap': return typeof v === 'string' && v.startsWith('https://') && v.includes('%s') && v.length <= 500 ? null : 'erwartet eine https-Adresse mit %s (die Seitenadresse)'
    case 'times': return validTimes(v) ? null : 'erwartet Uhrzeiten durch Komma, z. B. 12:00, 17:00'
    case 'time': return validTime(v) ? null : 'erwartet eine Uhrzeit wie 20:00'
    case 'radius': return v === 'pill' || v === 'round' || v === 'square' || (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 24) ? null : 'erlaubt: pill, round, square oder eine Zahl von 0 bis 24 (Pixel)'
    case 'accel': return typeof v === 'string' && (v === '' || parseAccel(v)) ? null : 'erwartet leer oder ein Kürzel wie Ctrl+Alt+Space'
  }
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function distance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j]!
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1))
      diag = up
    }
  }
  return prev[b.length]!
}

/** " – meintest du „x“?" when a typo is one or two letters away from a known name, else "". */
export function didYouMean(name: string, known: string[]): string {
  let best = ''
  let bd = Infinity
  for (const k of known) { const d = distance(name.toLowerCase(), k.toLowerCase()); if (d < bd) { bd = d; best = k } }
  return best && bd <= Math.max(1, Math.min(2, Math.floor(best.length / 3))) ? ` – meintest du „${best}“?` : ''
}

// Line of `key =` inside `[section]`, for error messages.
function lineOf(text: string, section: string, key: string): number | undefined {
  const lines = text.split(/\r?\n/)
  let cur = ''
  for (let i = 0; i < lines.length; i++) {
    const sec = /^\s*\[([^\]]+)\]/.exec(lines[i]!)
    if (sec) cur = sec[1]!.trim()
    else if (cur === section && new RegExp(`^\\s*${escapeRe(key)}\\s*=`).test(lines[i]!)) return i + 1
  }
  return undefined
}

export type Loaded = { config: Config; issues: Issue[]; syntaxError: boolean }

// A syntax error returns syntaxError=true; the caller keeps the last good config.
// A bad value falls back to its default for that key only.
export function loadConfig(text: string): Loaded {
  const config = defaults()
  const issues: Issue[] = []
  let raw: Record<string, unknown>
  try {
    raw = parse(text) as Record<string, unknown>
  } catch (e) {
    const line = e instanceof TomlError ? e.line : undefined
    return { config, issues: [{ level: 'error', message: e instanceof Error ? e.message.split('\n')[0]! : 'Syntaxfehler', line }], syntaxError: true }
  }
  for (const [sec, body] of Object.entries(raw)) {
    if (sec === 'sites') {
      if (!Array.isArray(body)) { issues.push({ level: 'error', message: '[[sites]] muss eine Liste von Einträgen sein' }); continue }
      body.forEach((item, i) => {
        const r = validateSite(item)
        if (r.rule) config.sites.push(r.rule)
        else issues.push({ level: 'error', message: `sites #${i + 1}: ${r.error}` })
      })
      continue
    }
    if (sec === 'keywords') {
      if (!Array.isArray(body)) { issues.push({ level: 'error', message: '[[keywords]] muss eine Liste von Einträgen sein' }); continue }
      body.forEach((item, i) => {
        const r = validateKeyword(item)
        if (r.keyword) config.keywords.push(r.keyword)
        else issues.push({ level: 'error', message: `keywords #${i + 1}: ${r.error}` })
      })
      continue
    }
    if (sec === 'rewrites') {
      if (!Array.isArray(body)) { issues.push({ level: 'error', message: '[[rewrites]] muss eine Liste von Einträgen sein' }); continue }
      body.forEach((item, i) => {
        const r = validateRewrite(item)
        if (r.rewrite) config.rewrites.push(r.rewrite)
        else issues.push({ level: 'error', message: `rewrites #${i + 1}: ${r.error}` })
      })
      continue
    }
    if (sec === 'gestures') {
      const g = parseGestures(body)
      config.gestures = g.table
      for (const m of g.problems) issues.push({ level: 'error', message: m, line: undefined })
      continue
    }
    const rules = sec === 'keys' ? null : SCHEMA[sec]
    if (!rules && sec !== 'keys') {
      issues.push({ level: 'warning', message: `Unbekannter Abschnitt [${sec}]${didYouMean(sec, [...Object.keys(SCHEMA), 'keys', 'sites', 'keywords', 'rewrites', 'gestures'])}` })
      continue
    }
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      issues.push({ level: 'error', message: `[${sec}] muss ein Abschnitt sein` })
      continue
    }
    for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
      const line = lineOf(text, sec, key)
      if (sec === 'keys') {
        if (!(key in ACTIONS)) issues.push({ level: 'warning', message: `Unbekannte Aktion „${key}“${didYouMean(key, Object.keys(ACTIONS))}`, line })
        else if (typeof value !== 'string' || !parseAccel(value)) issues.push({ level: 'error', message: `keys.${key}: ungültiges Kürzel`, line })
        else config.keys[key as ActionName] = value
        continue
      }
      const rule = rules![key]
      if (sec === 'privacy' && key === 'brave_engine') continue // the switch of the Brave experiment: it is the blocker now
      if (!rule && RETIRED.has(`${sec}.${key}`)) continue
      if (!rule) { issues.push({ level: 'warning', message: `Unbekannter Schlüssel ${sec}.${key}${didYouMean(key, Object.keys(rules!))}`, line }); continue }
      const problem = check(rule, value)
      if (problem) issues.push({ level: 'error', message: `${sec}.${key}: ${problem}`, line })
      else (config as unknown as Record<string, Record<string, unknown>>)[sec]![key] = value
    }
  }
  return { config, issues, syntaxError: false }
}

// config.toml is written once on the first start, so it still carries the old defaults. Migrate only the exact old defaults.
const OLD_DEFAULTS = [
  /^(fingerprint_shield = )false( # verfälscht)/m,
  /^(block_third_party_cookies = )false( +# Cookies nur an die Seite)/m,
]
export const migrateDefaults = (text: string): string =>
  OLD_DEFAULTS.reduce((t, re) => t.replace(re, '$1true$2'), text)
// Restoring the tabs became the default again. Applied once (main keeps a marker), so switching it off afterwards sticks.
export const restoreTabsByDefault = (text: string): string => text.replace(/^(restore_session = )false\b/m, '$1true')

// A brand new profile starts in English. The shipped file and the built-in default stay German,
// so existing profiles without a language line keep what they had.
export const withLanguage = (text: string, language: 'de' | 'en'): string =>
  patchToml(patchToml(text, 'appearance', 'language', language), 'ai', 'language', language)
// Reads the choice without parsing, for a file too broken to load. [appearance] comes first in the file.
export const savedLanguage = (text: string): 'de' | 'en' =>
  /^\s*language\s*=\s*["'](de|en)["']/m.exec(text)?.[1] === 'en' ? 'en' : 'de'

export function literal(v: string | number | boolean): string {
  return typeof v === 'string' ? JSON.stringify(v) : String(v)
}

// Sets `key = value` in `[section]` without touching anything else (comments, order, other keys).
export function patchToml(text: string, section: string, key: string, value: string | number | boolean): string {
  const nl = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text.split(/\r?\n/)
  const keyRe = new RegExp(`^(\\s*${escapeRe(key)}\\s*=\\s*)(?:"(?:[^"\\\\]|\\\\.)*"|'[^']*'|[^#\\s]+)(.*)$`)
  let cur = ''
  let secStart = -1
  let secEnd = lines.length
  for (let i = 0; i < lines.length; i++) {
    const sec = /^\s*\[([^\]]+)\]\s*(#.*)?$/.exec(lines[i]!)
    if (sec) {
      if (cur === section && secEnd === lines.length) secEnd = i
      cur = sec[1]!.trim()
      if (cur === section) { secStart = i; secEnd = lines.length }
      continue
    }
    if (cur === section) {
      const m = keyRe.exec(lines[i]!)
      if (m) { lines[i] = `${m[1]}${literal(value)}${m[2]}`; return lines.join(nl) }
    }
  }
  const entry = `${key} = ${literal(value)}`
  if (secStart === -1) {
    while (lines.length && lines[lines.length - 1] === '') lines.pop()
    lines.push('', `[${section}]`, entry, '')
  } else {
    let at = secEnd
    while (at > secStart + 1 && lines[at - 1]!.trim() === '') at--
    lines.splice(at, 0, entry)
  }
  return lines.join(nl)
}
