// Bundles main, preload and UI into dist/. No watch mode yet: run `npm run build` after changes.
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

rmSync('dist', { recursive: true, force: true })
mkdirSync('dist/ui', { recursive: true })

const common = { bundle: true, sourcemap: false, logLevel: 'warning', target: 'node22' }
// Some dependencies are ESM and call createRequire(import.meta.url); in a CJS bundle that is undefined unless we define it.
const importMeta = { banner: { js: "const __importMetaUrl = require('node:url').pathToFileURL(__filename).href;" }, define: { 'import.meta.url': '__importMetaUrl' } }
const electronAlias = { 'electron': './electron-shim.js' }
await build({ ...common, ...importMeta, entryPoints: ['src/main/main.ts'], outfile: 'dist/main.js', platform: 'node', format: 'cjs', alias: electronAlias, external: ['electron-chrome-extensions', 'electron-chrome-web-store', 'electron-updater'] }) // they locate their own preload files next to themselves, so they stay in node_modules
await build({ ...common, entryPoints: ['src/main/listworker.ts'], outfile: 'dist/listworker.js', platform: 'node', format: 'cjs' })
await build({ ...common, entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload.js', platform: 'node', format: 'cjs', external: ['electron'] })
await build({ ...common, entryPoints: ['src/preload/compat.ts'], outfile: 'dist/compat.js', platform: 'node', format: 'cjs', external: ['electron'] })
await build({ ...common, entryPoints: ['src/preload/extworker.ts'], outfile: 'dist/extworker.js', platform: 'node', format: 'cjs', external: ['electron'] })
await build({ ...common, entryPoints: ['src/preload/passwords.ts'], outfile: 'dist/passwords.js', platform: 'node', format: 'cjs', external: ['electron'] })
await build({ ...common, entryPoints: ['src/preload/claude.ts'], outfile: 'dist/claude.js', platform: 'node', format: 'cjs', external: ['electron'] })
await build({ ...common, entryPoints: ['src/preload/shield.ts'], outfile: 'dist/shield.js', platform: 'node', format: 'cjs', external: ['electron'] })
await build({ ...common, entryPoints: ['src/ui/ui.ts'], outfile: 'dist/ui/ui.js', platform: 'browser', format: 'iife', target: 'chrome140' })
await build({ ...common, entryPoints: ['src/ui/lib.ts'], outfile: 'dist/ui/lib.js', platform: 'browser', format: 'iife', target: 'chrome140' })

await build({ ...common, entryPoints: ['src/preload/note.ts'], outfile: 'dist/note-preload.js', platform: 'node', format: 'cjs', external: ['electron'] })
// The PDF view is one script that main injects (main/pdfview.ts): pdf.js, its worker's source and the image decoders inside.
await build({ ...common, entryPoints: ['src/pdfview/view.ts'], outfile: 'dist/pdfview.js', platform: 'browser', format: 'iife', globalName: 'gusPdf', target: 'chrome140', minify: true, loader: { '.wasm': 'binary' }, define: { PDF_WORKER: JSON.stringify(readFileSync('node_modules/pdfjs-dist/build/pdf.worker.min.mjs', 'utf8')), 'import.meta.url': '""' } })
cpSync('src/pdfview/view.css', 'dist/pdfview.css')
await build({ ...common, entryPoints: ['src/imgview/view.ts'], outfile: 'dist/imgview.js', platform: 'browser', format: 'iife', globalName: 'gusImg', target: 'chrome140', minify: true })
cpSync('src/imgview/view.css', 'dist/imgview.css')
cpSync('src/ui/index.html', 'dist/ui/index.html')
cpSync('src/ui/toast.html', 'dist/ui/toast.html')
cpSync('src/ui/corner.html', 'dist/ui/corner.html')
// The library window shares the icon sprite of index.html instead of keeping a copy.
const sprite = /<svg width="0" height="0" class="sprite"[\s\S]*?<\/svg>/.exec(readFileSync('src/ui/index.html', 'utf8'))?.[0]
if (!sprite) throw new Error('sprite not found in index.html')
writeFileSync('dist/ui/lib.html', readFileSync('src/ui/lib.html', 'utf8').replace('<!--SPRITE-->', sprite))
// The page of a note tab (main/notepage.ts) is one file: the note screen and the drawer of index.html, styles, fonts and script inside.
{
  const index = readFileSync('src/ui/index.html', 'utf8')
  const cut = (re) => { const m = re.exec(index)?.[0]; if (!m) throw new Error(`note page: ${re} not found in index.html`); return m }
  const drawer = cut(/<aside[^>]*id="notes-drawer"[\s\S]*?<\/aside>/)
  const screen = cut(/<div class="note-screen"[\s\S]*?<output class="sheet-state"[\s\S]*?<\/section>\s*<\/div>/)
  const css = ['tokens.css', 'shell.css'].map((f) => readFileSync(`src/ui/${f}`, 'utf8')).join('\n')
    .replace(/url\((['"]?)(?:\.\/)?(fonts\/[^'")]+)\1\)/g, (_, _q, f) => `url(data:font/woff2;base64,${readFileSync(`src/ui/${f}`).toString('base64')})`)
  const js = (await build({ ...common, entryPoints: ['src/ui/note.ts'], write: false, platform: 'browser', format: 'iife', target: 'chrome140', minify: true })).outputFiles[0].text.replaceAll('</script', '<\\/script')
  const hash = createHash('sha256').update(js).digest('base64')
  writeFileSync('dist/ui/note.html', `<!doctype html><html lang="de"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:">
<title>Notiz</title><style>${css}
html, body { margin: 0; height: 100%; background: var(--surface); } .note-screen { border-radius: 0; }</style></head><body>
${sprite}${screen}${drawer}<button id="btn-notes" hidden></button><button id="btn-new-note" hidden></button>
<script>${js}</script></body></html>`)
}
cpSync('src/ui/tokens.css', 'dist/ui/tokens.css')
cpSync('src/ui/shell.css', 'dist/ui/shell.css')
cpSync('src/ui/lib.css', 'dist/ui/lib.css')
cpSync('src/ui/mini.css', 'dist/ui/mini.css')
cpSync('src/ui/tour.css', 'dist/ui/tour.css')
cpSync('src/ui/widgets.css', 'dist/ui/widgets.css')
// peek.html/css/js werden nicht mehr separat gebaut; das Peek-Overlay wird in openPeek() injiziert
cpSync('src/ui/fonts', 'dist/ui/fonts', { recursive: true })
cpSync('build/icons', 'dist/icons', { recursive: true }) // window icon and the .ico for shortcuts
cpSync('build/icons/gusearch-orange.ico', 'dist/Gusearch.ico') // installer copies this to user profile on first install
cpSync('electron-shim.js', 'dist/electron-shim.js') // electron shim for castlabs electron
cpSync('defaults', 'dist/defaults', { recursive: true })
cpSync('chrome-export', 'dist/chrome-export', { recursive: true }) // the extension that brings cookies over from Chrome, Edge and Brave
// The built-in VPN; `npm run tor` fetches it, without it the VPN switch reports that Tor is missing. Only what a plain Tor client needs: bridges (pluggable_transports, 34 MB),
// the relay-operator tool tor-gencert, the docs and the IPv6 country table (geoip6, 17 MB; torrc only passes it when present) stay out.
const torSkip = /[\\/](pluggable_transports|docs)([\\/]|$)|tor-gencert|geoip6$/
if (existsSync('vendor/tor')) cpSync('vendor/tor', 'dist/tor', { recursive: true, filter: (p) => !torSkip.test(p) })
// The blocker: Brave's engine, `npm run brave` builds it. Without it the Ghostery engine does the job.
await build({ ...common, entryPoints: ['src/main/braveworker.ts'], outfile: 'dist/braveworker.js', platform: 'node', format: 'cjs' })
await build({ ...common, entryPoints: ['src/preload/brave.ts'], outfile: 'dist/brave.js', platform: 'node', format: 'cjs', external: ['electron'] })
if (existsSync('vendor/brave/engine.bin')) cpSync('vendor/brave', 'dist/brave', { recursive: true, filter: (p) => !p.endsWith('.txt') || p.endsWith('badware.txt') })
// With a prebuilt engine the text lists stay out of the app (4 MB less, nothing to parse at start).
const prebuilt = existsSync('lists/engine.bin')
if (existsSync('lists')) cpSync('lists', 'dist/lists', { recursive: true, filter: (p) => !p.endsWith('.gitkeep') && !(prebuilt && p.endsWith('.txt')) })
console.log('built dist/')
