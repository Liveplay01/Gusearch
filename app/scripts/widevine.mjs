// Switches the engine between stock Electron and the castlabs build that carries Widevine (Netflix, Spotify, Disney+).
//   node scripts/widevine.mjs on    picks the newest castlabs build of the Electron major you have now
//   node scripts/widevine.mjs latest picks the newest stable castlabs build of any major (the engine workflow)
//   node scripts/widevine.mjs off   goes back to the registry release
// It only edits package.json. Close Gusearch, then run `npm install` and `npm run build` yourself.
// Trade-off: castlabs trails stock Electron by a few patch releases (security fixes arrive later), and Netflix also wants
// a VMP signature of the packaged app (free castlabs EVS account). See docs/26-nutzerwuensche.md.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const mode = process.argv[2]
if (!['on', 'off', 'latest'].includes(mode)) { console.error('usage: node scripts/widevine.mjs on|latest|off'); process.exit(2) }

const file = new URL('../package.json', import.meta.url)
const pkg = JSON.parse(readFileSync(file, 'utf8'))
const cur = pkg.devDependencies?.electron
if (!cur) { console.error('no electron entry in devDependencies'); process.exit(1) }
const CASTLABS = 'https://github.com/castlabs/electron-releases'

if (mode === 'off') {
  const m = /v(\d+)\.\d+\.\d+/.exec(cur)
  if (!m) { console.log('already on the registry release:', cur); process.exit(0) }
  const versions = [].concat(JSON.parse(execFileSync('npm', ['view', `electron@${m[1]}`, 'version', '--json'], { encoding: 'utf8', shell: true })))
  pkg.devDependencies.electron = `^${versions.at(-1)}`
} else {
  const major = (/(\d+)\.\d+\.\d+/.exec(cur) ?? [])[1]
  if (!major) { console.error('cannot read the Electron major from', cur); process.exit(1) }
  const tags = execFileSync('git', ['ls-remote', '--tags', CASTLABS], { encoding: 'utf8' })
    .split('\n').map((l) => /refs\/tags\/(v(\d+)\.(\d+)\.(\d+)\+wvcus)$/.exec(l)).filter((m) => m && (mode === 'latest' || m[2] === major))
    .sort((a, b) => a[2] - b[2] || a[3] - b[3] || a[4] - b[4])
  const best = tags.at(-1)
  if (!best) { console.error(`castlabs has no Widevine build for Electron ${major}`); process.exit(1) }
  pkg.devDependencies.electron = `${CASTLABS}#${best[1]}`
}
writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n')
console.log('electron ->', pkg.devDependencies.electron, '\nnext: close Gusearch, npm install, npm run build')
