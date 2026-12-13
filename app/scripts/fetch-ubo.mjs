// Downloads the pinned uBlock Origin release (GPL-3.0, LICENSE.txt stays inside) into vendor/ubo and adapts it to Electron.
// Run `npm run ubo`, then `npm run build` copies it to dist/ubo. The app itself never downloads it.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const VERSION = '1.77.4'
const SHA256 = 'fe5c6ed9c6edfaf0dce1cff875b2629f647be40b8ac571c1a5f8fece8d22e5c4'
// A fixed public key gives the extension a fixed id (src/main/adblock.ts), so its settings survive updates.
const KEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAyA0wN6j+5nDuWoccXsJl7PL6PE3KZT/lzrmSqayNk3HL0tTx2GHBlVI/SaOCcVZp9OGRmiHMvI086craLAehR0urj3EedFDcEcYm6ryeWpmXuCYIES+Hsb39LtyIB9QNWmzdi3oTkprF/M25QPZPzlDqg892kGjCzWzLYo7q4JJLO9Y61suG0iPo5yxwNEGHrUNHcZos2J6KrQufYI62EhXtISXy2IV25WmkHFNnHSUyr6l1CC+jDfCRZyDjmu+4Sy68cHnk2VIlllM7pqKZut5fa8xqSQ87QWC3ue3eTwv7ZvuKfhJsNS0XBYMzDuKusocg2UsF9sgqkw+zZRvmyQIDAQAB'

const url = `https://github.com/gorhill/uBlock/releases/download/${VERSION}/uBlock0_${VERSION}.chromium.zip`
console.log('downloading', url)
const res = await fetch(url)
if (!res.ok) throw new Error(`${url}: ${res.status}`)
const buf = Buffer.from(await res.arrayBuffer())
const got = createHash('sha256').update(buf).digest('hex')
if (got !== SHA256) throw new Error(`checksum mismatch\n expected ${SHA256}\n got      ${got}`)

rmSync('vendor/ubo-tmp', { recursive: true, force: true })
mkdirSync('vendor/ubo-tmp', { recursive: true })
writeFileSync('vendor/ubo-tmp/ubo.zip', buf)
// Windows ships bsdtar, which reads zip files; the GNU tar of Git Bash does not.
if (process.platform === 'win32') execFileSync(join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', 'ubo.zip'], { cwd: 'vendor/ubo-tmp' })
else execFileSync('unzip', ['-q', 'ubo.zip'], { cwd: 'vendor/ubo-tmp' })
rmSync('vendor/ubo', { recursive: true, force: true })
cpSync('vendor/ubo-tmp/uBlock0.chromium', 'vendor/ubo', { recursive: true })
rmSync('vendor/ubo-tmp', { recursive: true, force: true })

const edit = (file, fn) => writeFileSync(file, fn(readFileSync(file, 'utf8')))
edit('vendor/ubo/manifest.json', (t) => JSON.stringify({ ...JSON.parse(t), key: KEY }, null, 2))
// uBlock prefers `browser`, but the extension APIs Gusearch adds are on `chrome`.
writeFileSync('vendor/ubo/shim.js', 'if (self.browser && self.browser !== self.chrome) self.browser = self.chrome\n')
for (const f of readdirSync('vendor/ubo').filter((f) => f.endsWith('.html'))) edit(join('vendor/ubo', f), (t) => t.replace('<script', '<script src="/shim.js"></script>\n<script'))
// js/gusearch.js is written by build.mjs from src/preload/ubo-control.ts.
edit('vendor/ubo/js/start.js', (t) => `${t}\nimport './gusearch.js';\n`) // last, so uBlock's own modules load first
if (!existsSync('vendor/ubo/background.html')) throw new Error('background.html missing')
console.log('uBlock Origin', VERSION, 'ready in vendor/ubo')
