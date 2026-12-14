// Where the NSIS setup may install to, and how it has to be called.
const { existsSync, readdirSync, statSync } = require('node:fs')
const { win32 } = require('node:path')

// The uninstaller removes the whole install folder, so it must be a folder of its own.
// A silent NSIS run does not append the app name itself.
function withAppFolder(input) {
  if (typeof input !== 'string' || !/^[a-z]:[\\/]/i.test(input) || input.includes('"')) {
    throw new Error('Bitte wähle einen gültigen Installationsordner aus.')
  }
  const directory = win32.resolve(input)
  return win32.basename(directory).toLowerCase() === 'gusearch' ? directory : win32.join(directory, 'Gusearch')
}

function installTarget(input) {
  const target = withAppFolder(input)
  if (!existsSync(target)) return target
  if (!statSync(target).isDirectory()) throw new Error(`${target} ist eine Datei. Bitte wähle einen anderen Ordner.`)
  const entries = readdirSync(target).map((name) => name.toLowerCase())
  const isInstall = entries.includes('gusearch.exe') || entries.includes('uninstall gusearch.exe')
  if (entries.length && !isInstall) {
    throw new Error(`${target} enthält andere Dateien. Bitte wähle einen leeren Ordner.`)
  }
  return target
}

// NSIS takes everything after /D= as the path: it must come last and without quotes, even with spaces.
function setupOptions(setupPath, directory) {
  return {
    args: ['/S', '--force-run', `/D=${directory}`],
    options: { argv0: `"${setupPath}"`, windowsVerbatimArguments: true, windowsHide: true, stdio: 'ignore' },
  }
}

module.exports = { withAppFolder, installTarget, setupOptions }
