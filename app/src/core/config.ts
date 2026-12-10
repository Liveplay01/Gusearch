// config.toml: schema, validation with per-key fallback, and a comment-preserving writer. Pure.
import { parse, TomlError } from 'smol-toml'
import { parseAccel } from './keys.ts'
import { ACTIONS, type ActionName } from './actions.ts'
import { validateSite, type SiteRule } from './sites.ts'

export { ACTIONS, type ActionName }

export type Config = {
  appearance: { theme: 'light' | 'dark' | 'system'; accent: string; tab_radius: string; layout: 'left' | 'right' | 'compact'; theme_css: string }
  search: { engine: string }
  tabs: { sleep_after_minutes: number; restore_session: boolean }
  privacy: { https_upgrade: boolean; blocker: boolean }
  sync: { interval_minutes: number }
  keys: Record<ActionName, string>
  sites: SiteRule[]
}

type Rule =
  | { t: 'enum'; values: readonly string[]; def: string }
  | { t: 'bool'; def: boolean }
  | { t: 'int'; min: number; max: number; def: number }
  | { t: 'engine'; def: string }
  | { t: 'name'; def: string }

const SCHEMA: Record<string, Record<string, Rule>> = {
  appearance: {
    theme: { t: 'enum', values: ['light', 'dark', 'system'], def: 'system' },
    accent: { t: 'enum', values: ['orange', 'blue', 'green', 'violet', 'rose'], def: 'orange' },
    tab_radius: { t: 'enum', values: ['pill', 'round', 'square'], def: 'round' },
    layout: { t: 'enum', values: ['left', 'right', 'compact'], def: 'left' },
    theme_css: { t: 'name', def: '' },
  },
  search: { engine: { t: 'engine', def: 'https://duckduckgo.com/?q=%s' } },
  tabs: {
    sleep_after_minutes: { t: 'int', min: 0, max: 1440, def: 20 },
    restore_session: { t: 'bool', def: true },
  },
  privacy: { https_upgrade: { t: 'bool', def: true }, blocker: { t: 'bool', def: true } },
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
  return c as unknown as Config
}

function check(rule: Rule, v: unknown): string | null {
  switch (rule.t) {
    case 'enum': return typeof v === 'string' && rule.values.includes(v) ? null : `erlaubt: ${rule.values.join(', ')}`
    case 'bool': return typeof v === 'boolean' ? null : 'erwartet true oder false'
    case 'int': return Number.isInteger(v) && (v as number) >= rule.min && (v as number) <= rule.max ? null : `erwartet eine ganze Zahl von ${rule.min} bis ${rule.max}`
    case 'name': return typeof v === 'string' && /^[\w-]{0,40}$/.test(v) ? null : 'erwartet einen Dateinamen ohne Endung (Buchstaben, Ziffern, - und _)'
    case 'engine': return typeof v === 'string' && v.startsWith('https://') && v.includes('%s') ? null : 'erwartet eine https-Adresse mit %s'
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
