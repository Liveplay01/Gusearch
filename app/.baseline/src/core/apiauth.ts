// Who may call the local API. Pure. The API listens on 127.0.0.1 only, and still checks every request:
// a web page in some tab must never be able to drive the browser (CSRF), and a hostile DNS name must not reach it either (rebinding).
import { timingSafeEqual } from 'node:crypto'

export type ApiRequest = { host?: string; origin?: string; authorization?: string }
export type Verdict = { ok: true } | { ok: false; status: 401 | 403 | 421; message: string }

const same = (a: string, b: string): boolean => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function authorize(req: ApiRequest, port: number, token: string): Verdict {
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`]
  if (!req.host || !hosts.includes(req.host.toLowerCase())) return { ok: false, status: 421, message: 'Host nicht erlaubt' } // DNS rebinding sends another Host
  if (req.origin) return { ok: false, status: 403, message: 'Aufrufe aus Webseiten sind nicht erlaubt' } // browsers add Origin; scripts and AI tools do not
  const m = /^Bearer\s+(\S+)$/i.exec(req.authorization ?? '')
  if (!token || !m || !same(m[1]!, token)) return { ok: false, status: 401, message: 'Zugangsschlüssel fehlt oder ist falsch (Header: Authorization: Bearer …)' }
  return { ok: true }
}

/** 32 random bytes as hex, from the bytes the caller got out of crypto.randomBytes. */
export const tokenFrom = (bytes: Uint8Array): string => Buffer.from(bytes).toString('hex')
