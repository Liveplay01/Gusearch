// Favicons are fetched once per host by the main process, stored as small files, and handed to the UI as data URLs.
import type { Session } from 'electron'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { isLocal } from '../core/address.ts'

const MAX = 64 * 1024

export class Favicons {
  private mem = new Map<string, string>()
  private pending = new Set<string>()
  private dir: string
  private onNew: (host: string) => void

  // Icons stay in memory for speed. A long browsing day can pass hundreds of hosts, so the oldest ones fall out again.
  private static readonly KEEP = 400
  private remember(host: string, data: string): void {
    this.mem.set(host, data)
    while (this.mem.size > Favicons.KEEP) this.mem.delete(this.mem.keys().next().value as string)
  }

  constructor(profileDir: string, onNew: (host: string) => void) {
    this.dir = join(profileDir, 'favicons')
    this.onNew = onNew
    mkdirSync(this.dir, { recursive: true })
  }

  private file(host: string): string { return join(this.dir, host.replace(/[^a-z0-9.-]/gi, '_') + '.txt') }

  get(host: string): string | null {
    const m = this.mem.get(host)
    if (m) return m
    if (!existsSync(this.file(host))) return null
    const d = readFileSync(this.file(host), 'utf8')
    if (d.startsWith('data:image/')) this.remember(host, d)
    return d.startsWith('data:image/') ? d : null
  }

  // A page-supplied URL is only fetched when it is https and not on the local network.
  async fetchFor(host: string, iconUrls: string[], ses: Session): Promise<void> {
    if (this.get(host) || this.pending.has(host)) return
    const url = iconUrls.find((u) => u.startsWith('https://') && !isLocal(u))
    if (!url) return
    this.pending.add(host)
    try {
      const res = await ses.fetch(url, { signal: AbortSignal.timeout(8000), redirect: 'error' })
      const type = res.headers.get('content-type') ?? ''
      if (!res.ok || !/^image\/(png|x-icon|vnd\.microsoft\.icon|jpeg|gif|webp)/.test(type)) return
      const buf = Buffer.from(await res.arrayBuffer())
      if (!buf.length || buf.length > MAX) return
      const data = `data:${type.split(';')[0]};base64,${buf.toString('base64')}`
      writeFileSync(this.file(host), data)
      this.remember(host, data)
      this.onNew(host)
    } catch { /* an icon is decoration: failures stay silent */ } finally { this.pending.delete(host) }
  }
}
