// HTTP client for the sync server. The server itself is not part of this project; docs/11-sync.md describes the contract.
import type { Transport } from './sync.ts'

export function checkServerUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim())
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1'
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return null // plain http only for local testing
    return u.origin + u.pathname.replace(/\/+$/, '')
  } catch { return null }
}

export class HttpTransport implements Transport {
  private base: string
  private token: string
  private f: typeof fetch

  constructor(base: string, token: string, f: typeof fetch = fetch) {
    this.base = base
    this.token = token
    this.f = f
  }

  private async call(path: string, init: RequestInit = {}): Promise<Response> {
    const res = await this.f(this.base + path, {
      ...init,
      headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
      signal: AbortSignal.timeout(15_000),
      redirect: 'error', // a redirect could carry the token somewhere else
    })
    if (res.status === 401 || res.status === 403) throw new Error('Server lehnt den Schlüssel ab')
    if (!res.ok) throw new Error(`Server antwortet mit ${res.status}`)
    return res
  }

  async pull(since: number) {
    const body = (await (await this.call(`/v1/records?since=${Math.max(0, Math.floor(since))}`)).json()) as { records?: unknown; rev?: unknown }
    const records = (Array.isArray(body.records) ? body.records : []).filter(
      (r): r is { id: string; rev: number; blob: string } => typeof r?.id === 'string' && typeof r?.blob === 'string' && typeof r?.rev === 'number')
    return { records, rev: typeof body.rev === 'number' ? body.rev : since }
  }

  async push(items: { id: string; blob: string }[]) {
    await this.call('/v1/records', { method: 'POST', body: JSON.stringify({ records: items }) })
  }

  async wipe() {
    await this.call('/v1/records', { method: 'DELETE' })
  }
}
