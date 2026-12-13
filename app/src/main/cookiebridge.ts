// The receiving end of the "Gusearch Umzug" extension: a listener on this computer only, open for a few minutes,
// that takes one delivery encrypted with the code shown to the user. No code, no entry.
import { createDecipheriv, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

const MAX_BYTES = 30_000_000

export type Bridge = { code: string; close: () => void }

/** take gets the decrypted JSON and returns how many cookies were stored. */
export async function openBridge(take: (json: string) => Promise<number>, ttlMs = 10 * 60_000): Promise<Bridge> {
  const key = randomBytes(32)
  let host = ''
  let used = false
  const server = createServer((req, res) => {
    const answer = (status: number, body = ''): void => { res.writeHead(status, { 'content-type': 'application/json', connection: 'close' }).end(body) }
    if (used || req.method !== 'POST' || req.url !== '/' || req.headers.host !== host) return answer(404)
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (c: Buffer) => { if ((size += c.length) > MAX_BYTES) req.destroy(); else chunks.push(c) })
    req.on('end', () => {
      let json: string
      try {
        const body = Buffer.concat(chunks)
        const d = createDecipheriv('aes-256-gcm', key, body.subarray(0, 12))
        d.setAuthTag(body.subarray(-16))
        json = Buffer.concat([d.update(body.subarray(12, -16)), d.final()]).toString('utf8')
      } catch { return answer(403) }
      if (used) return answer(404)
      used = true
      void take(json).then((ok) => answer(200, JSON.stringify({ ok })), () => answer(422)).finally(close)
    })
  })
  const timer = setTimeout(() => close(), ttlMs)
  timer.unref()
  function close(): void {
    used = true
    clearTimeout(timer)
    server.close()
  }
  await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', done) })
  const { port } = server.address() as AddressInfo
  host = `127.0.0.1:${port}`
  return { code: `${port}-${key.toString('hex')}`, close }
}
