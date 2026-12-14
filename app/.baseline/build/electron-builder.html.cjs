const { readFileSync } = require('node:fs')
const { basename, join, resolve } = require('node:path')
const appRoot = resolve(__dirname, '..')
const packageJson = require('../package.json')

const manifest = readFileSync(join(appRoot, 'release', 'latest.yml'), 'utf8')
const match = /^path:\s*(.+?)\s*$/m.exec(manifest)
if (!match) throw new Error('Could not read the NSIS installer path from release/latest.yml')

const coreInstallerName = match[1].replace(/^["']|["']$/g, '')
if (coreInstallerName !== basename(coreInstallerName)) {
  throw new Error(`Unexpected NSIS installer path: ${coreInstallerName}`)
}

const win = process.env.GUSEARCH_AZURE_SIGNING === '1'
  ? require('./electron-builder.azure.cjs').win
  : packageJson.build.win

module.exports = {
  appId: 'dev.gustaff.gusearch.installer',
  productName: 'Gusearch Setup',
  electronDist: resolve(appRoot, 'node_modules', 'electron', 'dist'),
  electronVersion: require('../node_modules/electron/package.json').version,
  directories: {
    app: resolve(appRoot, 'installer-shell'),
    output: resolve(appRoot, 'release', 'html-installer'),
    buildResources: resolve(appRoot, 'build'),
  },
  files: ['**/*', '!node_modules/**', '!**/node_modules/**'],
  extraMetadata: { version: packageJson.version, main: 'main.cjs' },
  extraResources: [
    { from: join(appRoot, 'release', coreInstallerName), to: 'setup.exe' },
  ],
  compression: 'normal',
  electronLanguages: ['de', 'en-US'],
  afterPack: resolve(appRoot, 'build', 'afterpack.cjs'),
  win: {
    ...win,
    target: [{ target: 'portable', arch: ['x64'] }],
    icon: resolve(appRoot, 'build', 'icons', 'gusearch-orange.ico'),
    artifactName: 'Gusearch-Setup.exe',
  },
}
