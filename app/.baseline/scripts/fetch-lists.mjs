// Downloads the filter lists into lists/. Run `npm run lists`. The running app refreshes the lists itself (src/main/listupdate.ts).
import { writeFileSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { LISTS, RESOURCES_URL } from '../src/core/lists.ts'

mkdirSync('lists', { recursive: true })
for (const [file, url] of [...Object.entries(LISTS), ['resources.json', RESOURCES_URL]]) {
  // curl, not fetch: Node 22's built-in fetch (undici) throws an uncatchable AssertionError when a CI connection is cut mid-response.
  execFileSync('curl', ['-fsSL', '--retry', '4', '--retry-all-errors', '-o', `lists/${file}`, url], { stdio: 'inherit' })
  console.log(file, Math.round(statSync(`lists/${file}`).size / 1024), 'KB')
}

// Parse once here (seconds), so the app only deserialises (milliseconds) at start. Same order and join as src/main/blocker.ts.
const { ElectronBlocker } = await import('@ghostery/adblocker-electron')
const files = readdirSync('lists').filter((f) => f.endsWith('.txt')).sort()
const engine = ElectronBlocker.parse(files.map((f) => readFileSync(`lists/${f}`, 'utf8')).join('\n'))
// Without these the `##+js(…)` rules (YouTube ads among them) do nothing.
const resources = readFileSync('lists/resources.json', 'utf8')
engine.updateResources(resources, String(resources.length))
const bin = engine.serialize()
writeFileSync('lists/engine.bin', bin)
console.log('engine.bin', Math.round(bin.length / 1024), 'KB')
