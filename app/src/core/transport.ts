// HTTP client for the sync server. The server itself is not part of this project; docs/11-sync.md describes the contract.
import type { PushResult, Transport } from './sync.ts'

class TooLarge extends Error { constructor() { super('Server antwortet mit 413') } }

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
    if (res.status === 413) throw new TooLarge()
    if (res.status === 401 || res.status === 403) throw new Error('Server lehnt den Schlüssel ab')
    if (!res.ok) throw new Error(`Server antwortet mit ${res.status}`)
    return res
  }

  // In pages, so a long history fits into the time limit of a single request. An older server sends everything at once.
  async pull(since: number) {
    const records: { id: string; rev: number; blob: string }[] = []
    let rev = Math.max(0, Math.floor(since))
    for (;;) {
      const body = (await (await this.call(`/v1/records?since=${rev}&limit=500`)).json()) as { records?: unknown; rev?: unknown; more?: unknown; epoch?: unknown }
      records.push(...(Array.isArray(body.records) ? body.records : []).filter(
        (r): r is { id: string; rev: number; blob: string } => typeof r?.id === 'string' && typeof r?.blob === 'string' && typeof r?.rev === 'number'))
      const next = typeof body.rev === 'number' ? body.rev : rev
      const done = body.more !== true || next <= rev
      rev = next
      if (done) return { records, rev, epoch: typeof body.epoch === 'number' ? body.epoch : undefined }
    }
  }

  // In small requests (a first history upload is thousands of records). One the server finds too large is split, down to the single record.
  async push(items: { id: string; blob: string; base?: number }[]): Promise<Required<PushResult>> {
    const refused: string[] = [], conflicts: string[] = [], revs: Record<string, number> = {}
    const send = async (part: typeof items): Promise<void> => {
      try {
        const res = await this.call('/v1/records', { method: 'POST', body: JSON.stringify({ records: part }) })
        const body = (await res.json().catch(() => null)) as { conflicts?: unknown; revs?: unknown } | null // an older server says nothing
        if (Array.isArray(body?.conflicts)) conflicts.push(...body.conflicts.filter((x): x is string => typeof x === 'string'))
        if (body?.revs && typeof body.revs === 'object') Object.assign(revs, body.revs)
      } catch (e) {
        if (!(e instanceof TooLarge)) throw e
        if (part.length === 1) { refused.push(part[0]!.id); return }
        await send(part.slice(0, part.length >> 1))
        await send(part.slice(part.length >> 1))
      }
    }
    for (let i = 0; i < items.length;) {
      let j = i, size = 0
      while (j < items.length && j - i < 200 && (j === i || size + items[j]!.blob.length < 500_000)) size += items[j++]!.blob.length
      await send(items.slice(i, j))
      i = j
    }
    return { refused, conflicts, revs }
  }

  async wipe() {
    await this.call('/v1/records', { method: 'DELETE' })
  }
}
