// The server behind "connect a phone". It only runs after the user asked for it, listens on one home network
// address, knows a single secret path (from the QR code) and stops on its own when nobody uses it.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { phonePage, type PhoneData } from '../core/phone.ts'
import { normalizeLinkUrl } from '../core/start.ts'

export type PhoneHost = {
  data: () => PhoneData // normal tabs only: private ones never appear
  receive: (url: string) => void
}

const MAX_BODY = 8192
const MAX_RECEIVED = 50 // per session: a lost link cannot flood the tab list
export const PHONE_IDLE_MS = 15 * 60_000

export class PhoneServer {
  private server: Server | undefined
  private token = ''
  private authority = '' // "ip:port"
  private received = 0
  private idle: NodeJS.Timeout | undefined
  private h: PhoneHost
  private idleMs: number

  constructor(h: PhoneHost, idleMs: number = PHONE_IDLE_MS) {
    this.h = h
    this.idleMs = idleMs
  }

  /** The address for the QR code, or '' when not running. */
  get url(): string { return this.server ? `http://${this.authority}/${this.token}` : '' }

  /** Starts on the given address, or returns the running one. A new start means a new secret. */
  async start(address: string): Promise<string | null> {
    if (this.server && this.authority.startsWith(`${address}:`)) { this.touch(); return this.url }
    this.stop()
    const server = createServer((req, res) => { void this.handle(req, res).catch(() => { res.destroy() }) })
    const ok = await new Promise<boolean>((resolve) => {
      server.once('error', (e) => { console.warn('phone:', (e as Error).message); resolve(false) })
      server.listen(0, address, () => resolve(true))
    })
    const bound = server.address()
    if (!ok || !bound || typeof bound === 'string') return null
    this.server = server
    this.token = randomBytes(16).toString('base64url')
    this.authority = `${address}:${bound.port}`
    this.received = 0
    this.touch()
    return this.url
  }

  stop(): void {
    clearTimeout(this.idle)
    const s = this.server
    this.server = undefined
    this.token = ''
    if (s) { s.close(); s.closeAllConnections() }
  }

  private touch(): void {
    clearTimeout(this.idle)
    this.idle = setTimeout(() => this.stop(), this.idleMs)
    this.idle.unref?.()
  }

  private allowed(path: string): boolean {
    const got = Buffer.from(path)
    const want = Buffer.from(`/${this.token}`)
    return !!this.token && got.length === want.length && timingSafeEqual(got, want)
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const reply = (status: number, body = '', headers: Record<string, string> = {}): void => {
      res.writeHead(status, {
        'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer', // the secret path must not travel with a followed link
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
        ...headers,
      })
      res.end(body)
    }
    const url = new URL(req.url ?? '/', 'http://phone.invalid')
    // wrong Host = a web page using DNS rebinding; wrong path = no secret. Both learn nothing.
    if (req.headers.host !== this.authority || !this.allowed(url.pathname)) return reply(404, 'Nicht gefunden')
    this.touch()
    const path = `/${this.token}`
    if (req.method === 'GET') {
      const sent = url.searchParams.get('s')
      const message = sent === '1' ? 'Am PC angekommen.' : sent === '0' ? 'Das ist keine Webadresse.' : ''
      return reply(200, phonePage(this.h.data(), path, message))
    }
    if (req.method !== 'POST') return reply(405, 'Nicht erlaubt', { allow: 'GET, POST' })

    const chunks: Buffer[] = []
    let size = 0
    for await (const c of req) {
      size += (c as Buffer).length
      if (size > MAX_BODY) return reply(413, 'Zu groß', { connection: 'close' })
      chunks.push(c as Buffer)
    }
    const link = firstLink(new URLSearchParams(Buffer.concat(chunks).toString('utf8')).get('url') ?? '')
    if (link && this.received >= MAX_RECEIVED) return reply(429, 'Zu viele Links. Verbindung am PC neu starten.')
    if (link) { this.received++; this.h.receive(link) }
    return reply(303, '', { location: `${path}?s=${link ? 1 : 0}` }) // redirect: reloading must not send twice
  }
}

/** Sharing on a phone often puts "Title https://…" into the field: take the address out of it. */
function firstLink(input: string): string | null {
  const found = /https?:\/\/\S+/i.exec(input)?.[0]
  if (found) return normalizeLinkUrl(found)
  const t = input.trim()
  return /^[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(t) ? normalizeLinkUrl(t) : null
}
