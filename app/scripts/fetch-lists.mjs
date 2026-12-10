// Downloads the filter lists into lists/. Run `npm run lists`. The app never fetches lists on its own.
import { writeFileSync, mkdirSync } from 'node:fs'

const LISTS = {
  'easylist.txt': 'https://easylist.to/easylist/easylist.txt',
  'easyprivacy.txt': 'https://easylist.to/easylist/easyprivacy.txt',
  'ublock-filters.txt': 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/filters.txt',
  'ublock-privacy.txt': 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/privacy.txt',
}
mkdirSync('lists', { recursive: true })
for (const [file, url] of Object.entries(LISTS)) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: ${res.status}`)
  const text = await res.text()
  writeFileSync(`lists/${file}`, text)
  console.log(file, Math.round(text.length / 1024), 'KB')
}
