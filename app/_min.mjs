import { build } from 'esbuild'
const importMeta = { banner: { js: "const __importMetaUrl = require('node:url').pathToFileURL(__filename).href;" }, define: { 'import.meta.url': '__importMetaUrl' } }
await build({ bundle: true, sourcemap: false, logLevel: 'warning', target: 'node22', ...importMeta, minify: true, entryPoints: ['src/main/main.ts'], outfile: process.argv[2], platform: 'node', format: 'cjs', external: ['electron', 'electron-chrome-extensions', 'electron-chrome-web-store'] })
