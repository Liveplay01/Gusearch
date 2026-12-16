// electron-builder afterSign: production VMP signature from castlabs EVS, without it Netflix and others refuse to play.
// On Windows it has to come AFTER code signing. On your own PC once: pip install castlabs-evs, python -m castlabs_evs.account signup
// In CI: set EVS_ACCOUNT_NAME and EVS_PASSWD; a CI build without them fails, so auto-update never ships a build without
// the signature.
//
// Widevine finds that signature as "<executable>.sig" next to the running program. The versioned layout renames the
// application to GusearchApp.exe, so the signature file has to be renamed with it - otherwise the CDM looks for
// GusearchApp.exe.sig, finds nothing and playback falls back to a refusal ("Netflix unavailable").
const { execFileSync } = require('node:child_process')
const { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

const python = (...args) => execFileSync('python', args, { stdio: 'inherit' })
const installed = () => { try { execFileSync('python', ['-c', 'import castlabs_evs'], { stdio: 'ignore' }); return true } catch { return false } }

// Names inside versions/<version>/. Only the application and its VMP signature are renamed.
const versionedName = (name) => {
  if (name === 'Gusearch.exe') return 'GusearchApp.exe'
  if (name === 'Gusearch.exe.sig') return 'GusearchApp.exe.sig'
  return name
}

exports.versionedName = versionedName

exports.default = async (context) => {
  if (context.electronPlatformName !== 'win32') return
  const { CI, EVS_ACCOUNT_NAME: account, EVS_PASSWD: password } = process.env
  const skipVmp = process.env.GUSEARCH_SKIP_VMP === '1'
  if (CI && (!(account && password) || skipVmp)) throw new Error('VMP signing: set EVS_ACCOUNT_NAME and EVS_PASSWD (repository secrets) for this build')
  let canSign = !skipVmp && installed()
  if (account && password && !skipVmp) {
    if (!canSign) python('-m', 'pip', 'install', '--quiet', 'castlabs-evs')
    try { python('-m', 'castlabs_evs.account', '--no-ask', 'reauth', '-A', account, '-P', password) } catch {
      throw new Error('VMP signing: EVS login failed, check EVS_ACCOUNT_NAME and EVS_PASSWD') // the original error would print the password
    }
    canSign = true
  } else if (!canSign) {
    console.warn('  • VMP signing skipped: DRM services like Netflix will not play in this build')
  }
  const isGusearch = context.packager.appInfo.id === 'dev.gustaff.gusearch'
  const packageDir = context.appOutDir
  if (canSign) {
    // The name hint matters: after afterPack there are two executables (Gusearch.exe and GusearchLauncher.exe).
    // Without it castlabs picks whichever *.exe it globs first, and a signature on the launcher is useless for DRM.
    python('-m', 'castlabs_evs.vmp', '--no-ask', 'sign-pkg', '--name-hint', 'Gusearch', packageDir) // a failure fails the build
    python('-m', 'castlabs_evs.vmp', '--no-ask', 'verify-pkg', '--name-hint', 'Gusearch', packageDir) // and so does a signature that does not hold
  }

  if (!isGusearch) return
  const version = context.packager.appInfo.version
  const versionDir = join(context.appOutDir, 'versions', version)
  mkdirSync(versionDir, { recursive: true })
  for (const name of readdirSync(context.appOutDir)) {
    if (name === 'versions' || name === 'GusearchLauncher.exe' || name === 'Gusearch.ico') continue
    const source = join(context.appOutDir, name)
    renameSync(source, join(versionDir, versionedName(name)))
  }
  // A renamed application without its signature file is exactly the DRM bug this check must never let through again.
  if (canSign && !existsSync(join(versionDir, 'GusearchApp.exe.sig'))) {
    throw new Error('VMP signature file is missing after the rename: Widevine would refuse to play')
  }
  const launcher = join(context.appOutDir, 'GusearchLauncher.exe')
  if (!existsSync(launcher)) throw new Error(`Stable launcher is missing: ${launcher}`)
  renameSync(launcher, join(context.appOutDir, 'Gusearch.exe'))
  const installerResources = join(context.appOutDir, 'resources')
  mkdirSync(installerResources, { recursive: true })
  for (const name of ['app-update.yml']) {
    const source = join(versionDir, 'resources', name)
    if (existsSync(source)) copyFileSync(source, join(installerResources, name))
  }
  writeFileSync(join(context.appOutDir, 'initial-version.txt'), version, 'utf8')
}
