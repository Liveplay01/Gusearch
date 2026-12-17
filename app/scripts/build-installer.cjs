const { execFileSync } = require('node:child_process')
const { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, statSync } = require('node:fs')
const { basename, join, resolve } = require('node:path')

const root = resolve(__dirname, '..')
const release = join(root, 'release')
const azure = process.argv.includes('--azure')
const builder = require.resolve('electron-builder/cli.js')

function run(args) {
  execFileSync(process.execPath, [builder, ...args], { cwd: root, stdio: 'inherit' })
}

// One executable does everything: fresh install, update of an older version, uninstall.
// There is no second wrapper around it: a download that unpacks a copy of itself and starts another
// setup from %TEMP% looks exactly like a dropper to antivirus heuristics, and it doubled the download.
// The pictures of the installer pages are drawn fresh (they are not in git).
execFileSync(require('electron'), [join(root, 'scripts/make-installer-art.cjs')], { cwd: root, stdio: 'inherit' })

run(['--win', 'nsis', '--publish', 'never', ...(azure ? ['--config', 'build/electron-builder.azure.cjs'] : [])])

const manifest = readFileSync(join(release, 'latest.yml'), 'utf8')
const nameMatch = /^path:\s*(.+?)\s*$/m.exec(manifest)
const sizeMatch = /^\s*size:\s*(\d+)\s*$/m.exec(manifest)
if (!nameMatch || !sizeMatch) throw new Error('Could not read the NSIS installer path and size from release/latest.yml')

const coreInstallerName = nameMatch[1].replace(/^["']|["']$/g, '')
if (coreInstallerName !== basename(coreInstallerName)) {
  throw new Error(`Unexpected NSIS installer path: ${coreInstallerName}`)
}
const coreInstaller = join(release, coreInstallerName)
const expectedSize = Number(sizeMatch[1])
if (!existsSync(coreInstaller) || statSync(coreInstaller).size !== expectedSize) {
  const candidates = readdirSync(release)
    .filter((name) => name.toLowerCase().endsWith('.exe'))
    .map((name) => join(release, name))
    .filter((file) => file !== coreInstaller && basename(file) !== 'Gusearch-Setup.exe' && statSync(file).size === expectedSize)
  if (candidates.length !== 1) {
    throw new Error(`Expected one NSIS installer of ${expectedSize} bytes, found ${candidates.length}`)
  }
  copyFileSync(candidates[0], coreInstaller)
}

// The permanent link in the README points at this name; the updater keeps using the name from latest.yml.
copyFileSync(coreInstaller, join(release, 'Gusearch-Setup.exe'))

// Leftovers of the removed wrapper (its product name was "Gusearch Setup"). A portable setup that
// unpacks itself is exactly what this file no longer produces, and `release/*.exe` would upload it.
for (const name of readdirSync(release)) {
  if (/^Gusearch Setup .*\.exe(\.blockmap)?$/i.test(name)) rmSync(join(release, name), { force: true })
}
console.log(`Created release/Gusearch-Setup.exe from ${coreInstallerName}`)
