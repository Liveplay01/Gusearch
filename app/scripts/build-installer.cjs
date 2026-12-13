const { execFileSync } = require('node:child_process')
const { copyFileSync, existsSync, readFileSync, readdirSync, statSync } = require('node:fs')
const { basename, join, resolve } = require('node:path')

const root = resolve(__dirname, '..')
const release = join(root, 'release')
const azure = process.argv.includes('--azure')
const builder = require.resolve('electron-builder/cli.js')

function run(args, extraEnv = {}) {
  execFileSync(process.execPath, [builder, ...args], { cwd: root, stdio: 'inherit', env: { ...process.env, ...extraEnv } })
}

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
    .filter((file) => file !== coreInstaller && statSync(file).size === expectedSize)
  if (candidates.length !== 1) {
    throw new Error(`Expected one NSIS installer of ${expectedSize} bytes, found ${candidates.length}`)
  }
  copyFileSync(candidates[0], coreInstaller)
}

run(
  ['--win', 'portable', '--config', 'build/electron-builder.html.cjs', '--publish', 'never'],
  { GUSEARCH_AZURE_SIGNING: azure ? '1' : '' },
)

const htmlInstaller = join(release, 'html-installer', 'Gusearch-Setup.exe')
if (!existsSync(htmlInstaller)) throw new Error(`HTML installer was not created: ${htmlInstaller}`)
copyFileSync(htmlInstaller, join(release, 'Gusearch-Setup.exe'))
console.log('Created release/Gusearch-Setup.exe with the HTML installer UI')
