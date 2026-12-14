// Browser profiles: independent identities with their own cookies, extensions, history and settings.
// Pure; the profile folder and the app restart are main's job.
import { isAccent } from './color.ts'

export type Profile = { id: string; name: string; color?: string } // color: preset name or #RRGGBB
export type Profiles = { active: string; list: Profile[] }

export const DEFAULT_PROFILE_ID = 'default'
export const MAX_PROFILE_NAME = 24

export function emptyProfiles(): Profiles {
  return { active: DEFAULT_PROFILE_ID, list: [{ id: DEFAULT_PROFILE_ID, name: 'Standard' }] }
}

// Folder names are also profile ids: lowercase, no dots, so they stay inside profiles/.
export const validProfileId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,31}$/.test(id)

const cleanName = (n: string): string => n.trim().replace(/\s+/g, ' ').slice(0, MAX_PROFILE_NAME)
const sameName = (a: string, b: string): boolean => a.toLocaleLowerCase('de') === b.toLocaleLowerCase('de')

// A distinct name keeps the switcher readable; "Arbeit" twice becomes "Arbeit 2".
function uniqueName(list: Profile[], name: string): string {
  let candidate = name
  for (let i = 2; list.some((p) => sameName(p.name, candidate)); i++) {
    const suffix = ` ${i}`
    candidate = name.slice(0, MAX_PROFILE_NAME - suffix.length).trimEnd() + suffix
  }
  return candidate
}

function nextId(list: Profile[]): string {
  const ids = new Set(list.map((p) => p.id))
  let n = 2
  while (ids.has(`p${n}`)) n++
  return `p${n}`
}

export function activeProfile(p: Profiles): Profile {
  return p.list.find((x) => x.id === p.active) ?? p.list[0]!
}

export function addProfile(p: Profiles, name: string): { profiles: Profiles; id: string } | null {
  const n = cleanName(name)
  if (!n) return null
  const id = nextId(p.list)
  return { profiles: { ...p, list: [...p.list, { id, name: uniqueName(p.list, n) }] }, id }
}

export function renameProfile(p: Profiles, id: string, name: string): Profiles {
  const n = cleanName(name)
  if (!n || !p.list.some((x) => x.id === id)) return p
  const others = p.list.filter((x) => x.id !== id)
  return { ...p, list: p.list.map((x) => (x.id === id ? { ...x, name: uniqueName(others, n) } : x)) }
}

// Empty string clears the colour; anything that is not a preset or #RRGGBB is ignored.
export function setProfileColor(p: Profiles, id: string, color: string): Profiles {
  if (color !== '' && !isAccent(color)) return p
  return { ...p, list: p.list.map((x) => { if (x.id !== id) return x; const { color: _old, ...rest } = x; return color ? { ...rest, color } : rest }) }
}

// The standard profile and the one in use cannot be removed. At least two must remain.
export function removeProfile(p: Profiles, id: string): Profiles | null {
  if (id === DEFAULT_PROFILE_ID || id === p.active || p.list.length < 2 || !p.list.some((x) => x.id === id)) return null
  return { ...p, list: p.list.filter((x) => x.id !== id) }
}

// Reads profiles.json, which may be hand-edited or damaged: keeps what is valid, never throws.
export function parseProfiles(raw: unknown): Profiles {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { active?: unknown; list?: unknown }
  const seen = new Set<string>()
  const list = (Array.isArray(o.list) ? o.list : []).flatMap((x: Partial<Profile>) => {
    if (!validProfileId(x?.id) || seen.has(x.id)) return []
    const name = typeof x.name === 'string' ? cleanName(x.name) : ''
    if (!name) return []
    seen.add(x.id)
    return [{ id: x.id, name, ...(isAccent(x.color) ? { color: x.color } : {}) }]
  })
  if (!list.some((x) => x.id === DEFAULT_PROFILE_ID)) list.unshift({ id: DEFAULT_PROFILE_ID, name: 'Standard' })
  const active = typeof o.active === 'string' && list.some((x) => x.id === o.active) ? o.active : DEFAULT_PROFILE_ID
  return { active, list }
}

// "--profile=arbeit" (or "--profile arbeit") from the command line, when it names a known profile.
export function profileFromArgs(argv: readonly string[]): string | null {
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    const v = a.startsWith('--profile=') ? a.slice('--profile='.length) : a === '--profile' ? argv[i + 1] : undefined
    if (v !== undefined) return validProfileId(v) ? v : null
  }
  return null
}
