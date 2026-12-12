// Downloads the filter lists into lists/. Run `npm run lists`. The app never fetches lists on its own.
import { writeFileSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const LISTS = {
  'easylist.txt': 'https://easylist.to/easylist/easylist.txt',
  'easyprivacy.txt': 'https://easylist.to/easylist/easyprivacy.txt',
  'ublock-filters.txt': 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/filters.txt',
  'ublock-privacy.txt': 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/privacy.txt',
  'ublock-cookies.txt': 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/annoyances-cookies.txt', // cookie banners; takes effect after the next npm run lists
}
mkdirSync('lists', { recursive: true })
for (const [file, url] of Object.entries(LISTS)) {
  // curl, not fetch: Node 22's built-in fetch (undici) throws an uncatchable AssertionError when a CI connection is cut mid-response.
  execFileSync('curl', ['-fsSL', '--retry', '4', '--retry-all-errors', '-o', `lists/${file}`, url], { stdio: 'inherit' })
  console.log(file, Math.round(statSync(`lists/${file}`).size / 1024), 'KB')
}

// Parse once here (seconds), so the app only deserialises (milliseconds) at start. Same order and join as src/main/blocker.ts.
const { ElectronBlocker } = await import('@ghostery/adblocker-electron')
const files = readdirSync('lists').filter((f) => f.endsWith('.txt')).sort()
const engine = ElectronBlocker.parse(files.map((f) => readFileSync(`lists/${f}`, 'utf8')).join('\n'))
const bin = engine.serialize()
writeFileSync('lists/engine.bin', bin)
console.log('engine.bin', Math.round(bin.length / 1024), 'KB')
