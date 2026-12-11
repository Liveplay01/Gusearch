// Downloads the Tor Expert Bundle for this platform into vendor/tor. Run `npm run tor`, then `npm run build` copies it to dist/tor.
// The built-in VPN (src/main/vpn.ts) runs this client. The app itself never downloads anything.
// The version and SHA-256 sums are pinned (taken from https://dist.torproject.org/torbrowser/<version>/sha256sums-signed-build.txt); to update, change both.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

const VERSION = '16.0.4'
const SUMS = {
  'windows-x86_64': 'a604c095282582fb7a466a47c945715f0ea148cbe8bbfe71a070970c702dbbd9',
  'linux-x86_64': 'a5ac5838df392c793e98170ff86b4de01d85e9ac11a6471e5c8b6b60c83fc6c7',
  'macos-x86_64': 'ef8d2b4e251b4649816caccac4b1006c0b44aa1d61ee7f08f3e10bb7724a6fd0',
  'macos-aarch64': 'cad68d130daeaa24a10a6dd3c42174f5c20cbc0a91e84a9e0a88422fafebf0c8',
  'linux-aarch64': 'e0d3c391e5e94a9052e2a88c3d37548923b6f4a1b6011645d399a0ee7932ce98',
}
const os = { win32: 'windows', linux: 'linux', darwin: 'macos' }[process.platform]
const arch = { x64: 'x86_64', arm64: 'aarch64' }[process.arch]
const key = `${os}-${arch}`
const want = SUMS[key]
if (!want) throw new Error(`no pinned Tor bundle for ${key}`)

const name = `tor-expert-bundle-${key}-${VERSION}.tar.gz`
const url = `https://dist.torproject.org/torbrowser/${VERSION}/${name}`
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
