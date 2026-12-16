// Writes release/SHA256SUMS.txt: one line per installer so a download can be checked by hand.
// An unsigned release has no publisher to prove where the file came from; the checksum is the next best thing.
import { createHash } from 'node:crypto'
import { createReadStream, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const release = join(process.cwd(), 'release')
const installers = readdirSync(release)
  .filter((name) => name.toLowerCase().endsWith('.exe'))
  .sort()
if (!installers.length) throw new Error('No installer in release/: run npm run installer first')

async function sha256(file) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}

const lines = []
for (const name of installers) lines.push(`${await sha256(join(release, name))}  ${name}`)
writeFileSync(join(release, 'SHA256SUMS.txt'), `${lines.join('\n')}\n`, 'utf8')
console.log(`Wrote release/SHA256SUMS.txt for ${installers.length} file(s)`)
