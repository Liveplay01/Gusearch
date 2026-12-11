// config.toml: schema, validation with per-key fallback, and a comment-preserving writer. Pure.
import { parse, TomlError } from 'smol-toml'
import { parseAccel } from './keys.ts'
import { ACTIONS, type ActionName } from './actions.ts'
import { validateSite, type SiteRule } from './sites.ts'
import { validateKeyword, type Keyword } from './keywords.ts'
import { validProxy } from './proxy.ts'
import { validCountry, VPN_COUNTRIES } from './vpn.ts'
import { validMailTemplate } from './mail.ts'
import { isAccent } from './color.ts'
import { validTime } from './schedule.ts'
import { validRepo } from './update.ts'

export { ACTIONS, type ActionName }

export type Config = {
  appearance: { theme: 'light' | 'dark' | 'system' | 'schedule'; dark_from: string; dark_until: string; style: 'solid' | 'glass'; accent: string; accent_from_page: boolean; sidebar_tint: 'off' | 'soft' | 'bold'; icon: 'accent' | 'white' | 'black'; tab_radius: string | number; layout: 'left' | 'right' | 'compact' | 'top'; density: 'compact' | 'normal' | 'roomy'; ui_scale: number; sidebar_width: number; shortcut_hints: boolean; theme_css: string; fast_mode: boolean; liquid: boolean }
  start: { background: 'none' | 'dawn' | 'ocean' | 'forest' | 'dusk' | 'graphite' | 'image'; search: boolean; links: 'bookmarks' | 'custom' | 'off'; clock: boolean }
  api: { enabled: boolean; port: number; allow_control: boolean; remote_debugging: boolean; debug_port: number }
  search: { engine: string; mail: string; translate: string }
  tabs: { sleep_after_minutes: number; max_awake: number; restore_session: boolean; close_after_hours: number; auto_pip: boolean; mouse_gestures: boolean; home: string }
  privacy: { https_upgrade: boolean; blocker: boolean; clean_links: boolean; block_popups: boolean; proxy: string; vpn: boolean; vpn_country: string; send_gpc: boolean; block_third_party_cookies: boolean; clear_on_exit: boolean }
  web: { spellcheck: string }
  downloads: { dir: string; ask: boolean }
  update: { check: boolean; repo: string }
  window: { launcher_key: string }
  sync: { interval_minutes: number }
  keys: Record<ActionName, string>
  sites: SiteRule[]
  keywords: Keyword[]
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
  | { t: 'langs'; def: string }
  | { t: 'dir'; def: string }
  | { t: 'repo'; def: string }
  | { t: 'wrap'; def: string }

const SCHEMA: Record<string, Record<string, Rule>> = {
  appearance: {
    theme: { t: 'enum', values: ['light', 'dark', 'system', 'schedule'], def: 'system' },
    dark_from: { t: 'time', def: '20:00' },
    dark_until: { t: 'time', def: '07:00' },
    accent: { t: 'accent', def: 'orange' },
    accent_from_page: { t: 'bool', def: false },
    sidebar_tint: { t: 'enum', values: ['off', 'soft', 'bold'], def: 'off' },
    style: { t: 'enum', values: ['solid', 'glass'], def: 'solid' },
    icon: { t: 'enum', values: ['accent', 'white', 'black'], def: 'accent' },
    tab_radius: { t: 'radius', def: 'round' },
    layout: { t: 'enum', values: ['left', 'right', 'compact', 'top'], def: 'left' },
    density: { t: 'enum', values: ['compact', 'normal', 'roomy'], def: 'normal' },
    ui_scale: { t: 'int', min: 70, max: 160, def: 100 },
    sidebar_width: { t: 'int', min: 150, max: 420, def: 216 },
    shortcut_hints: { t: 'bool', def: true },
    theme_css: { t: 'name', def: '' },
    fast_mode: { t: 'bool', def: false },
    liquid: { t: 'bool', def: true },
  },
  search: {
    engine: { t: 'engine', def: 'https://duckduckgo.com/?q=%s' },
    mail: { t: 'mail', def: '' },
    translate: { t: 'wrap', def: 'https://translate.google.com/translate?sl=auto&tl=de&u=%s' },
  },
  tabs: {
    sleep_after_minutes: { t: 'int', min: 0, max: 1440, def: 10 },
    max_awake: { t: 'int', min: 0, max: 64, def: 8 },
    restore_session: { t: 'bool', def: true },
    close_after_hours: { t: 'int', min: 0, max: 8760, def: 0 },
    auto_pip: { t: 'bool', def: false },
    mouse_gestures: { t: 'bool', def: true },
    home: { t: 'url', def: '' },
  },
  privacy: {
    https_upgrade: { t: 'bool', def: true },
    blocker: { t: 'bool', def: true },
    clean_links: { t: 'bool', def: true },
    block_popups: { t: 'bool', def: true },
    proxy: { t: 'proxy', def: '' },
    vpn: { t: 'bool', def: false },
    vpn_country: { t: 'country', def: '' },
    send_gpc: { t: 'bool', def: true },
    block_third_party_cookies: { t: 'bool', def: false },
    clear_on_exit: { t: 'bool', def: false },
  },
  start: {
    background: { t: 'enum', values: ['none', 'dawn', 'ocean', 'forest', 'dusk', 'graphite', 'image'], def: 'none' },
    search: { t: 'bool', def: true },
    links: { t: 'enum', values: ['bookmarks', 'custom', 'off'], def: 'bookmarks' },
    clock: { t: 'bool', def: false },
  },
  api: {
    enabled: { t: 'bool', def: false },
    port: { t: 'int', min: 1024, max: 65535, def: 7788 },
    allow_control: { t: 'bool', def: false },
    remote_debugging: { t: 'bool', def: false },
    debug_port: { t: 'int', min: 1024, max: 65535, def: 9222 },
  },
  web: { spellcheck: { t: 'langs', def: '' } },
  downloads: { dir: { t: 'dir', def: '' }, ask: { t: 'bool', def: false } },
  update: { check: { t: 'bool', def: true }, repo: { t: 'repo', def: 'Liveplay01/Gusearch' } },
  window: { launcher_key: { t: 'accel', def: '' } },
  sync: { interval_minutes: { t: 'int', min: 0, max: 1440, def: 15 } },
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
  return c as unknown as Config
}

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
    case 'url': return typeof v === 'string' && (v === '' || /^(https?:\/\/|file:\/\/)\S+$/i.test(v)) && v.length <= 500 ? null : 'erwartet leer oder eine Adresse mit https://'
    case 'repo': return typeof v === 'string' && validRepo(v) ? null : 'erwartet "Besitzer/Name" eines GitHub-Projekts'
    case 'langs': return typeof v === 'string' && /^([a-z]{2,3}(-[A-Za-z]{2,4})?)?(\s*,\s*[a-z]{2,3}(-[A-Za-z]{2,4})?)*$/.test(v.trim()) ? null : 'erwartet leer oder Sprachcodes wie "de,en-US"'
    case 'dir': return typeof v === 'string' && v.length <= 260 && !/[<>"|?*\0]/.test(v) ? null : 'erwartet leer (Downloads-Ordner) oder einen Ordnerpfad'
    case 'wrap': return typeof v === 'string' && v.startsWith('https://') && v.includes('%s') && v.length <= 500 ? null : 'erwartet eine https-Adresse mit %s (die Seitenadresse)'
    case 'time': return validTime(v) ? null : 'erwartet eine Uhrzeit wie 20:00'
    case 'radius': return v === 'pill' || v === 'round' || v === 'square' || (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 24) ? null : 'erlaubt: pill, round, square oder eine Zahl von 0 bis 24 (Pixel)'
    case 'accel': return typeof v === 'string' && (v === '' || parseAccel(v)) ? null : 'erwartet leer oder ein Kürzel wie Ctrl+Alt+Space'
  }
}

// Line of `key =` inside `[section]`, for error messages.
function lineOf(text: string, section: string, key: string): number | undefined {
  const lines = text.split(/\r?\n/)
  let cur = ''
  for (let i = 0; i < lines.length; i++) {
    const sec = /^\s*\[([^\]]+)\]/.exec(lines[i]!)
    if (sec) cur = sec[1]!.trim()
    else if (cur === section && new RegExp(`^\\s*${key}\\s*=`).test(lines[i]!)) return i + 1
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
    const rules = sec === 'keys' ? null : SCHEMA[sec]
    if (!rules && sec !== 'keys') {
      issues.push({ level: 'warning', message: `Unbekannter Abschnitt [${sec}]` })
      continue
    }
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      issues.push({ level: 'error', message: `[${sec}] muss ein Abschnitt sein` })
      continue
    }
    for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
      const line = lineOf(text, sec, key)
      if (sec === 'keys') {
        if (!(key in ACTIONS)) issues.push({ level: 'warning', message: `Unbekannte Aktion „${key}“`, line })
        else if (typeof value !== 'string' || !parseAccel(value)) issues.push({ level: 'error', message: `keys.${key}: ungültiges Kürzel`, line })
        else config.keys[key as ActionName] = value
        continue
      }
      const rule = rules![key]
      if (!rule) { issues.push({ level: 'warning', message: `Unbekannter Schlüssel ${sec}.${key}`, line }); continue }
      const problem = check(rule, value)
      if (problem) issues.push({ level: 'error', message: `${sec}.${key}: ${problem}`, line })
      else (config as unknown as Record<string, Record<string, unknown>>)[sec]![key] = value
    }
  }
  return { config, issues, syntaxError: false }
}

export function literal(v: string | number | boolean): string {
  return typeof v === 'string' ? JSON.stringify(v) : String(v)
}

// Sets `key = value` in `[section]` without touching anything else (comments, order, other keys).
export function patchToml(text: string, section: string, key: string, value: string | number | boolean): string {
  const nl = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text.split(/\r?\n/)
  const keyRe = new RegExp(`^(\\s*${key}\\s*=\\s*)(?:"(?:[^"\\\\]|\\\\.)*"|'[^']*'|[^#\\s]+)(.*)$`)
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
