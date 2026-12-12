// Downloads the Tor Expert Bundle for this platform into vendor/tor. Run `npm run tor`, then `npm run build` copies it to dist/tor.
// The built-in VPN (src/main/vpn.ts) runs this client. The app itself never downloads anything.
// Version and SHA-256 sums are pinned in src/core/vpn.ts.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { TOR_VERSION as VERSION, torBundle } from '../src/core/vpn.ts'

const bundle = torBundle(process.platform, process.arch)
if (!bundle) throw new Error(`no pinned Tor bundle for ${process.platform}-${process.arch}`)
const { name, url, sha256: want } = bundle
console.log('downloading', url)
const res = await fetch(url)
if (!res.ok) throw new Error(`${url}: ${res.status}`)
const buf = Buffer.from(await res.arrayBuffer())
const got = createHash('sha256').update(buf).digest('hex')
if (got !== want) throw new Error(`checksum mismatch for ${name}\n expected ${want}\n got      ${got}`)

rmSync('vendor/tor', { recursive: true, force: true })
mkdirSync('vendor/tor', { recursive: true })
const tmp = join('vendor', name)
writeFileSync(tmp, buf)
try {
  // Relative paths only: GNU tar (Git Bash) reads "C:" in a path as a remote host and mangles backslashes.
  execFileSync('tar', ['-xzf', `../${name}`], { cwd: 'vendor/tor', stdio: 'inherit' })
} finally {
  rmSync(tmp, { force: true })
}
const exe = join('vendor', 'tor', 'tor', process.platform === 'win32' ? 'tor.exe' : 'tor')
if (!existsSync(exe)) throw new Error(`${exe} missing after extraction`)
console.log('tor', VERSION, 'ready in vendor/tor')
