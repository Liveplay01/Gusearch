// Writes release/release-notes.md: the checksums of the installers, ready to be the release body.
// They belong into the release text, not into a separate download: the release page should show the
// installer, the update data and the source code, nothing else. An unsigned build has no publisher to
// prove where a file came from; a printed checksum is the next best thing.
import { createHash } from 'node:crypto'
import { createReadStream, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const release = join(process.cwd(), 'release')
const installers = readdirSync(release)
  .filter((name) => name.toLowerCase().endsWith('.exe'))
  .sort()
if (!installers.length) throw new Error('No installer in release/: run npm run installer first')

async function sha256(file) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex').toUpperCase()
}

const megabytes = (bytes) => `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`

const rows = []
for (const name of installers) {
  const file = join(release, name)
  rows.push(`| \`${name}\` | ${megabytes(statSync(file).size)} | \`${await sha256(file)}\` |`)
}

const body = [
  '## Prüfsummen',
  '',
  '| Datei | Größe | SHA-256 |',
  '| --- | --- | --- |',
  ...rows,
  '',
  'Nach dem Download prüfen: `Get-FileHash .\\Gusearch-Setup.exe -Algorithm SHA256`.',
  '',
].join('\n')

writeFileSync(join(release, 'release-notes.md'), body, 'utf8')
console.log(`Wrote release/release-notes.md with checksums for ${installers.length} file(s)`)
