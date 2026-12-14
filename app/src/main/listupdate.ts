// Fetches fresh filter lists and builds a new engine from them. Nothing is replaced unless every list arrived whole.
import { net } from 'electron'
import { readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { BRAVE_LISTS, LISTS, listsDue, looksLikeList } from '../core/lists.ts'

const mtime = (p: string): number => { try { return statSync(p).mtimeMs } catch { return 0 } }

/** `shippedDir` holds engine.bin and resources.json of this release, `liveFile` is where the fresh engine goes. Null = nothing to do.
 * With `braveDir` the Brave engine is built instead, from its two extra lists as well. */
export async function refreshLists(shippedDir: string, liveFile: string, braveDir?: string, now = Date.now()): Promise<Buffer | null> {
  if (!listsDue(Math.max(mtime(join(braveDir ?? shippedDir, 'engine.bin')), mtime(liveFile)), now)) return null
  const lists = braveDir ? { ...LISTS, ...BRAVE_LISTS } : LISTS
  const names = Object.keys(lists).sort()
  // net.fetch goes through the default session, so the proxy and the VPN apply.
  const texts = await Promise.all(names.map(async (name) => {
    const res = await net.fetch(lists[name]!, { cache: 'no-store', signal: AbortSignal.timeout(60_000) })
    const text = res.ok ? await res.text() : ''
    if (!looksLikeList(text)) throw new Error(`${name}: keine Filterliste (HTTP ${res.status})`)
    return text
  }))
  const bin = await new Promise<Uint8Array>((resolve, reject) => {
    const w = braveDir
      ? new Worker(join(__dirname, 'braveworker.js'), { workerData: { dir: braveDir, lists: names.map((n, i) => [n, texts[i]!]) } })
      : new Worker(join(__dirname, 'listworker.js'), { workerData: { lists: texts.join('\n'), resources: readFileSync(join(shippedDir, 'resources.json'), 'utf8') } })
    w.once('message', resolve)
    w.once('error', reject)
    w.once('exit', (code) => reject(new Error(`list worker stopped (${code})`))) // no effect once resolved
  })
  writeFileSync(liveFile + '.tmp', bin)
  renameSync(liveFile + '.tmp', liveFile)
  return Buffer.from(bin)
}
