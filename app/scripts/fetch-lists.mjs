// Downloads the filter lists into lists/. Run `npm run lists`. The app never fetches lists on its own.
import { writeFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'

const LISTS = {
  'easylist.txt': 'https://easylist.to/easylist/easylist.txt',
  'easyprivacy.txt': 'https://easylist.to/easylist/easyprivacy.txt',
  'ublock-filters.txt': 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/filters.txt',
  'ublock-privacy.txt': 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/privacy.txt',
  'ublock-cookies.txt': 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/annoyances-cookies.txt', // cookie banners; takes effect after the next npm run lists
}
// CI runners sometimes get a connection cut mid-response (undici then throws an AssertionError): try again before failing.
async function download(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`${url}: ${res.status}`)
      return await res.text()
    } catch (e) {
      if (attempt === 4) throw e
      console.warn(`${url}: ${e instanceof Error ? e.message.split('\n')[0] : e}, retry ${attempt}`)
      await new Promise((r) => setTimeout(r, attempt * 2000))
    }
  }
}
mkdirSync('lists', { recursive: true })
for (const [file, url] of Object.entries(LISTS)) {
  const text = await download(url)
  writeFileSync(`lists/${file}`, text)
  console.log(file, Math.round(text.length / 1024), 'KB')
}

// Parse once here (seconds), so the app only deserialises (milliseconds) at start. Same order and join as src/main/blocker.ts.
const { ElectronBlocker } = await import('@ghostery/adblocker-electron')
const files = readdirSync('lists').filter((f) => f.endsWith('.txt')).sort()
const engine = ElectronBlocker.parse(files.map((f) => readFileSync(`lists/${f}`, 'utf8')).join('\n'))
const bin = engine.serialize()
writeFileSync('lists/engine.bin', bin)
console.log('engine.bin', Math.round(bin.length / 1024), 'KB')
