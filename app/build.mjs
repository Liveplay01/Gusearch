// Bundles main, preload and UI into dist/. No watch mode yet: run `npm run build` after changes.
import { build } from 'esbuild'
import { cpSync, mkdirSync, rmSync } from 'node:fs'

rmSync('dist', { recursive: true, force: true })
mkdirSync('dist/ui', { recursive: true })

const common = { bundle: true, sourcemap: false, logLevel: 'warning', target: 'node22' }
await build({ ...common, entryPoints: ['src/main/main.ts'], outfile: 'dist/main.js', platform: 'node', format: 'cjs', external: ['electron'] })
await build({ ...common, entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload.js', platform: 'node', format: 'cjs', external: ['electron'] })
await build({ ...common, entryPoints: ['src/ui/ui.ts'], outfile: 'dist/ui/ui.js', platform: 'browser', format: 'iife', target: 'chrome140' })

cpSync('src/ui/index.html', 'dist/ui/index.html')
cpSync('src/ui/tokens.css', 'dist/ui/tokens.css')
cpSync('src/ui/shell.css', 'dist/ui/shell.css')
cpSync('src/ui/fonts', 'dist/ui/fonts', { recursive: true })
cpSync('defaults', 'dist/defaults', { recursive: true })
console.log('built dist/')
