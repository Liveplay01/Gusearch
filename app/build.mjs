// Bundles main, preload and UI into dist/. No watch mode yet: run `npm run build` after changes.
import { build } from 'esbuild'
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'

rmSync('dist', { recursive: true, force: true })
mkdirSync('dist/ui', { recursive: true })

const common = { bundle: true, sourcemap: false, logLevel: 'warning', target: 'node22' }
// Some dependencies are ESM and call createRequire(import.meta.url); in a CJS bundle that is undefined unless we define it.
const importMeta = { banner: { js: "const __importMetaUrl = require('node:url').pathToFileURL(__filename).href;" }, define: { 'import.meta.url': '__importMetaUrl' } }
await build({ ...common, ...importMeta, entryPoints: ['src/main/main.ts'], outfile: 'dist/main.js', platform: 'node', format: 'cjs', external: ['electron', 'electron-chrome-extensions', 'electron-chrome-web-store'] }) // they locate their own preload files next to themselves, so they stay in node_modules
await build({ ...common, entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload.js', platform: 'node', format: 'cjs', external: ['electron'] })
await build({ ...common, entryPoints: ['src/ui/ui.ts'], outfile: 'dist/ui/ui.js', platform: 'browser', format: 'iife', target: 'chrome140' })

cpSync('src/ui/index.html', 'dist/ui/index.html')
cpSync('src/ui/tokens.css', 'dist/ui/tokens.css')
cpSync('src/ui/shell.css', 'dist/ui/shell.css')
cpSync('src/ui/fonts', 'dist/ui/fonts', { recursive: true })
cpSync('defaults', 'dist/defaults', { recursive: true })
if (existsSync('lists')) cpSync('lists', 'dist/lists', { recursive: true, filter: (p) => !p.endsWith('.gitkeep') })
console.log('built dist/')
