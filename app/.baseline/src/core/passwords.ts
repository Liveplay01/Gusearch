// Saved website logins: the list and its rules. Pure. `secret` is the password already encrypted by the caller.

export type Login = { origin: string; user: string; secret: string }
export type Vault = { logins: Login[]; never: string[] }

/** The origin a login belongs to, or null where none is saved or filled: only https, and http on this machine. */
export function loginOrigin(url: string): string | null {
  let u: URL
  try { u = new URL(url) } catch { return null }
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1'
  return u.protocol === 'https:' || (u.protocol === 'http:' && local) ? u.origin : null
}

export function parseVault(text: string | null): Vault {
  let v: { logins?: unknown; never?: unknown } = {}
  try { v = JSON.parse(text ?? '{}') ?? {} } catch { /* unreadable: start empty */ }
  const logins = Array.isArray(v.logins) ? (v.logins as Login[]).filter((l) => !!l && typeof l.origin === 'string' && typeof l.user === 'string' && typeof l.secret === 'string') : []
  const never = Array.isArray(v.never) ? v.never.filter((x): x is string => typeof x === 'string') : []
  return { logins, never }
}

export const loginsFor = (v: Vault, origin: string): Login[] => v.logins.filter((l) => l.origin === origin)

const same = (a: Login, origin: string, user: string): boolean => a.origin === origin && a.user === user

export const putLogin = (v: Vault, login: Login): Vault => ({ ...v, logins: [...v.logins.filter((l) => !same(l, login.origin, login.user)), login] })

export const dropLogin = (v: Vault, origin: string, user: string): Vault => ({ ...v, logins: v.logins.filter((l) => !same(l, origin, user)) })

// RFC 4180: quoted fields may hold commas, quotes ("") and line breaks.
function csvRows(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], field = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (quoted) {
      if (c !== '"') field += c
      else if (text[i + 1] === '"') { field += '"'; i++ }
      else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += c
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows
}

export type PlainLogin = { origin: string; user: string; password: string }

/** A password export of Chrome, Edge, Brave, Helium, Firefox or Bitwarden: CSV with a header line. Null = no such columns. */
export function parseLoginCsv(text: string): PlainLogin[] | null {
  const [head, ...rows] = csvRows(text.replace(/^\uFEFF/, ''))
  const col = (...names: string[]): number => head?.findIndex((h) => names.includes(h.trim().toLowerCase())) ?? -1
  const url = col('url', 'login_uri', 'website'), user = col('username', 'login_username'), password = col('password', 'login_password')
  if (url < 0 || user < 0 || password < 0) return null
  return rows.flatMap((r) => {
    const origin = loginOrigin(r[url]?.trim() ?? '')
    const pw = r[password] ?? ''
    return origin && pw && pw.length <= 1000 ? [{ origin, user: (r[user] ?? '').slice(0, 320), password: pw }] : []
  })
}

export const neverFor = (v: Vault, origin: string): Vault => ({ ...v, never: [...new Set([...v.never, origin])] })
