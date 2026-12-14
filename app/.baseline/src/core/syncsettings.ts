// Which settings can sync, in the groups the sync page switches, and how they are read from and written into config.toml. Pure.
// The list is an allow-list: paths, ports, keys of services and everything device-bound stay where they are.
import { parse, stringify } from 'smol-toml'
import { ACTIONS, hasKey, loadConfig, patchToml } from './config.ts'
import type { SyncGroup } from '../shared/types.ts'

export type { SyncGroup }
export const SYNC_GROUPS: SyncGroup[] = ['bookmarks', 'spaces', 'sessions', 'notes', 'appearance', 'start', 'tabs', 'keys', 'search']
export const DEFAULT_GROUPS: SyncGroup[] = ['bookmarks', 'spaces', 'sessions', 'notes']

const at = (section: string, names: string) => names.split(' ').map((n) => `${section}.${n}`)
const SETTINGS: Partial<Record<SyncGroup, string[]>> = {
  appearance: at('appearance', 'language theme dark_from dark_until style accent accent_from_page sidebar_tint icon tab_radius layout density shortcut_hints pdf_dark fast_mode liquid hide_controls'),
  start: at('start', 'background links clock shelf recent'),
  tabs: [...at('tabs', 'auto_sleep sleep_after_minutes max_awake restore_session sleep_pinned close_after_hours auto_pip mouse_gestures new_tab home tidy_after_hours pin_links'), 'gestures'],
  keys: at('keys', Object.keys(ACTIONS).join(' ')),
  search: [...at('search', 'engine mail translate auto_translate builtin_keywords'), 'sites', 'keywords', 'rewrites'],
}
const TABLES = new Set(['sites', 'keywords', 'rewrites', 'gestures']) // travel as a whole

export const settingGroup = (path: string): SyncGroup | undefined => SYNC_GROUPS.find((g) => SETTINGS[g]?.includes(path))
export const hasSettings = (groups: readonly SyncGroup[]): boolean => groups.some((g) => SETTINGS[g])

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export function readSettings(text: string, groups: readonly SyncGroup[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (!hasSettings(groups)) return out
  const loaded = loadConfig(text)
  // Defaults must never go out in place of a file that cannot be read.
  if (loaded.syntaxError) throw new Error('config.toml hat einen Syntaxfehler, nicht abgeglichen')
  const raw = parse(text) as Record<string, unknown>
  for (const path of groups.flatMap((g) => SETTINGS[g] ?? [])) {
    if (TABLES.has(path)) { out[path] = raw[path] ?? (path === 'gestures' ? {} : []); continue } // as written: an entry with a typo is not dropped on the way
    const [sec, key] = path.split('.') as [string, string]
    const v = (loaded.config as unknown as Record<string, Record<string, unknown>>)[sec]![key]
    if (path !== 'start.background' || v !== 'image') out[path] = v // the image file itself does not travel
  }
  return out
}

/** Trust boundary: what came from another device (maybe a newer version) is only taken if this config accepts it. */
export function acceptable(path: string, v: unknown): boolean {
  if (!settingGroup(path)) return false
  let text: string
  if (TABLES.has(path)) {
    if (!v || typeof v !== 'object' || Array.isArray(v) === (path === 'gestures')) return false
    try { text = stringify({ [path]: v }) } catch { return false }
  } else {
    const [sec, key] = path.split('.') as [string, string]
    if (!hasKey(sec, key) || !['string', 'number', 'boolean'].includes(typeof v)) return false
    text = patchToml('', sec, key, v as string | number | boolean)
  }
  const r = loadConfig(text)
  return !r.syntaxError && !r.issues.some((i) => i.level === 'error')
}

// Replaces every `[name]` / `[[name]]` block; comments that lead into the next section stay.
function replaceTable(text: string, name: string, value: unknown): string {
  const out: string[] = []
  let held: string[] = [] // blank and comment lines inside a removed block: they stay if another section follows
  let skip = false
  let quote = '' // inside a multi-line string a line starting with [ is not a header
  for (const line of text.split(/\r?\n/)) {
    const header = quote ? null : /^\s*\[\[?\s*([\w.-]+)\s*\]\]?\s*(#.*)?$/.exec(line)
    if (header) {
      skip = header[1] === name || header[1]!.startsWith(name + '.')
      if (!skip) out.push(...held)
      held = []
    }
    for (const q of line.match(/"""|'''/g) ?? []) quote = quote === '' ? q : quote === q ? '' : quote
    if (!skip) out.push(line)
    else if (!quote && /^\s*(#.*)?$/.test(line)) held.push(line)
    else held = []
  }
  const rest = [...out, ...held].join('\n').replace(/\s*$/, '')
  const empty = Object.keys(value as object).length === 0
  return `${rest}${rest ? '\n' : ''}${empty ? '' : `\n${stringify({ [name]: value })}\n`}`
}

/** Writes what a sync pass changed (`before` → `after`) into the file. A setting edited meanwhile keeps the local value. */
export function applySettings(text: string, before: Record<string, unknown>, after: Record<string, unknown>): string {
  const current = readSettings(text, SYNC_GROUPS)
  let next = text
  for (const [path, v] of Object.entries(after)) {
    if (same(v, before[path]) || !same(current[path], before[path]) || !acceptable(path, v)) continue
    const [sec, key] = path.split('.') as [string, string]
    const t = TABLES.has(path) ? replaceTable(next, path, v) : patchToml(next, sec, key, v as string | number | boolean)
    if (!loadConfig(t).syntaxError) next = t
  }
  return next
}
