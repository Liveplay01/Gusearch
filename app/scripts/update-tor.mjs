// Moves the pinned Tor bundle (src/core/vpn.ts) to the newest stable release. Run by the engine workflow.
// The checksum list is only accepted with a valid signature of the Tor Browser developers' key; needs gpg.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const BASE = 'https://dist.torproject.org/torbrowser/'
const KEY = 'EF6E286DDA85EA2A4BA7DE684E2C6E8793298290' // published on support.torproject.org, "verify signature"
const file = new URL('../src/core/vpn.ts', import.meta.url)
let src = readFileSync(file, 'utf8')

const get = async (url) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}
const newer = (a, b) => a.localeCompare(b, 'en', { numeric: true })

const current = /TOR_VERSION = '([^']+)'/.exec(src)[1]
// Alphas (17.0a2) do not match: digits and dots only.
const latest = [...String(await get(BASE)).matchAll(/href="(\d+(?:\.\d+)+)\/"/g)].map((m) => m[1]).sort(newer).at(-1)
if (!latest || newer(latest, current) <= 0) console.log('tor', current, 'is current')
else await update()

async function update() {
  // Relative names plus cwd: Git's gpg does not understand every Windows path.
  const dir = mkdtempSync('tor-sums-')
  let sums
  try {
    const name = 'sha256sums-signed-build.txt'
    sums = await get(`${BASE}${latest}/${name}`)
    writeFileSync(join(dir, name), sums)
    writeFileSync(join(dir, `${name}.asc`), await get(`${BASE}${latest}/${name}.asc`))
    const gpg = (...args) => execFileSync('gpg', ['--homedir', '.', '--batch', ...args], { cwd: dir, encoding: 'utf8' })
    gpg('--auto-key-locate', 'nodefault,wkd', '--locate-keys', 'torbrowser@torproject.org')
    const status = gpg('--status-fd', '1', '--verify', `${name}.asc`, name)
    if (!status.split('\n').some((l) => l.startsWith('[GNUPG:] VALIDSIG ') && l.trim().endsWith(KEY))) throw new Error('Tor checksum list: wrong signing key')
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 }) // gpg's helper processes may hold the folder for a moment
  }

  src = src.replace(/TOR_VERSION = '[^']+'/, `TOR_VERSION = '${latest}'`)
  src = src.replace(/'([a-z]+-(?:x86_64|aarch64))': '[0-9a-f]{64}'/g, (_, key) => {
    const line = String(sums).split('\n').find((l) => l.trim().endsWith(`tor-expert-bundle-${key}-${latest}.tar.gz`))
    if (!line) throw new Error(`no checksum for ${key} in Tor ${latest}`)
    return `'${key}': '${line.trim().split(/\s+/)[0]}'`
  })
  writeFileSync(file, src)
  console.log('tor', current, '->', latest)
}
