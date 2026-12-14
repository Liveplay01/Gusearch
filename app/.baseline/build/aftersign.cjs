// electron-builder afterSign: production VMP signature from castlabs EVS, without it Netflix and others refuse to play.
// On Windows it has to come AFTER code signing. On your own PC once: pip install castlabs-evs, python -m castlabs_evs.account signup
// In CI: set EVS_ACCOUNT_NAME and EVS_PASSWD; a CI build without them fails, so auto-update never ships a build without the signature.
const { execFileSync } = require('node:child_process')

const python = (...args) => execFileSync('python', args, { stdio: 'inherit' })
const installed = () => { try { execFileSync('python', ['-c', 'import castlabs_evs'], { stdio: 'ignore' }); return true } catch { return false } }

exports.default = async (context) => {
  if (context.electronPlatformName !== 'win32') return
  const { CI, EVS_ACCOUNT_NAME: account, EVS_PASSWD: password } = process.env
  if (CI && !(account && password)) throw new Error('VMP signing: set EVS_ACCOUNT_NAME and EVS_PASSWD (repository secrets) for this build')
  if (account && password) {
    if (!installed()) python('-m', 'pip', 'install', '--quiet', 'castlabs-evs')
    try { python('-m', 'castlabs_evs.account', '--no-ask', 'reauth', '-A', account, '-P', password) } catch {
      throw new Error('VMP signing: EVS login failed, check EVS_ACCOUNT_NAME and EVS_PASSWD') // the original error would print the password
    }
  } else if (!installed()) {
    console.warn('  • VMP signing skipped (castlabs-evs not installed): DRM services like Netflix will not play in this build')
    return
  }
  python('-m', 'castlabs_evs.vmp', '--no-ask', 'sign-pkg', context.appOutDir) // a failure fails the build
  python('-m', 'castlabs_evs.vmp', '--no-ask', 'verify-pkg', context.appOutDir) // and so does a signature that does not hold
}
