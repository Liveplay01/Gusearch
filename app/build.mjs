// Bundles main, preload and UI into dist/. No watch mode yet: run `npm run build` after changes.
import { build } from 'esbuild'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

rmSync('dist', { recursive: true, force: true })
mkdirSync('dist/ui', { recursive: true })

const common = { bundle: true, sourcemap: false, logLevel: 'warning', target: 'node22' }
// Some dependencies are ESM and call createRequire(import.meta.url); in a CJS bundle that is undefined unless we define it.
const importMeta = { banner: { js: "const __importMetaUrl = require('node:url').pathToFileURL(__filename).href;" }, define: { 'import.meta.url': '__importMetaUrl' } }
await build({ ...common, ...importMeta, entryPoints: ['src/main/main.ts'], outfile: 'dist/main.js', platform: 'node', format: 'cjs', external: ['electron', 'electron-chrome-extensions', 'electron-chrome-web-store', 'electron-updater'] }) // they locate their own preload files next to themselves, so they stay in node_modules
await build({ ...common, entryPoints: ['src/main/listworker.ts'], outfile: 'dist/listworker.js', platform: 'node', format: 'cjs' })
await build({ ...common, entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload.js', platform: 'node', format: 'cjs', external: ['electron'] })
await build({ ...common, entryPoints: ['src/preload/compat.ts'], outfile: 'dist/compat.js', platform: 'node', format: 'cjs', external: ['electron'] })
await build({ ...common, entryPoints: ['src/preload/passwords.ts'], outfile: 'dist/passwords.js', platform: 'node', format: 'cjs', external: ['electron'] })
await build({ ...common, entryPoints: ['src/preload/claude.ts'], outfile: 'dist/claude.js', platform: 'node', format: 'cjs', external: ['electron'] })
await build({ ...common, entryPoints: ['src/preload/shield.ts'], outfile: 'dist/shield.js', platform: 'node', format: 'cjs', external: ['electron'] })
await build({ ...common, entryPoints: ['src/ui/ui.ts'], outfile: 'dist/ui/ui.js', platform: 'browser', format: 'iife', target: 'chrome140' })
await build({ ...common, entryPoints: ['src/ui/lib.ts'], outfile: 'dist/ui/lib.js', platform: 'browser', format: 'iife', target: 'chrome140' })

cpSync('src/ui/index.html', 'dist/ui/index.html')
cpSync('src/ui/toast.html', 'dist/ui/toast.html')
cpSync('src/ui/corner.html', 'dist/ui/corner.html')
// The library window shares the icon sprite of index.html instead of keeping a copy.
const sprite = /<svg width="0" height="0" class="sprite"[\s\S]*?<\/svg>/.exec(readFileSync('src/ui/index.html', 'utf8'))?.[0]
if (!sprite) throw new Error('sprite not found in index.html')
writeFileSync('dist/ui/lib.html', readFileSync('src/ui/lib.html', 'utf8').replace('<!--SPRITE-->', sprite))
cpSync('src/ui/tokens.css', 'dist/ui/tokens.css')
cpSync('src/ui/shell.css', 'dist/ui/shell.css')
// peek.html/css/js werden nicht mehr separat gebaut; das Peek-Overlay wird in openPeek() injiziert
cpSync('src/ui/fonts', 'dist/ui/fonts', { recursive: true })
cpSync('build/icons', 'dist/icons', { recursive: true, filter: (p) => !p.endsWith('.ico') }) // window icon at runtime; .ico files are for the exe and shortcuts
cpSync('defaults', 'dist/defaults', { recursive: true })
cpSync('chrome-export', 'dist/chrome-export', { recursive: true }) // the extension that brings cookies over from Chrome, Edge and Brave
// The built-in VPN; `npm run tor` fetches it, without it the VPN switch reports that Tor is missing. Only what a plain Tor client needs: bridges (pluggable_transports, 34 MB),
// the relay-operator tool tor-gencert, the docs and the IPv6 country table (geoip6, 17 MB; torrc only passes it when present) stay out.
const torSkip = /[\\/](pluggable_transports|docs)([\\/]|$)|tor-gencert|geoip6$/
if (existsSync('vendor/tor')) cpSync('vendor/tor', 'dist/tor', { recursive: true, filter: (p) => !torSkip.test(p) })
// uBlock Origin; `npm run ubo` fetches it. Without it the built-in blocker covers every tab.
if (existsSync('vendor/ubo')) {
  cpSync('vendor/ubo', 'dist/ubo', { recursive: true })
  // The extension library hands out storage.local as storage.managed, and uBlock caches managed storage inside
  // storage.local: it doubled on every start until the app ran out of memory. Gusearch has no managed storage.
  const webext = 'dist/ubo/js/webext.js', source = readFileSync(webext, 'utf8')
  const patched = source.replace('chrome.storage.managed instanceof Object', 'false')
  if (patched === source) throw new Error('uBlock: the storage.managed check is gone, see build.mjs')
  writeFileSync(webext, patched)
  await build({ ...common, entryPoints: ['src/preload/ubo-control.ts'], outfile: 'dist/ubo/js/gusearch.js', platform: 'browser', format: 'esm', target: 'chrome140', external: ['./background.js', './broadcast.js'] })
}
// With a prebuilt engine the text lists stay out of the app (4 MB less, nothing to parse at start).
const prebuilt = existsSync('lists/engine.bin')
if (existsSync('lists')) cpSync('lists', 'dist/lists', { recursive: true, filter: (p) => !p.endsWith('.gitkeep') && !(prebuilt && p.endsWith('.txt')) })
console.log('built dist/')
