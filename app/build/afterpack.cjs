// electron-builder afterPack: drops one unused runtime file and adds the stable Windows launcher.
//   dxcompiler.dll     25 MB, only compiles WebGPU shaders. Without it WebGPU is unavailable; WebGL, video and 2D are not affected.
//   LICENSES.chromium.html stays: the Chromium licence notice must ship with the binary.
const { copyFileSync, existsSync, rmSync } = require('node:fs')
const { execFileSync } = require('node:child_process')
const { join } = require('node:path')

exports.default = async (context) => {
  if (context.electronPlatformName !== 'win32') return
  for (const f of ['dxcompiler.dll']) {
    const p = join(context.appOutDir, f)
    if (existsSync(p)) rmSync(p)
  }

  if (context.packager.appInfo.id !== 'dev.gustaff.gusearch') return
  const root = join(__dirname, '..')
  execFileSync('cargo', ['build', '--release', '--manifest-path', join(root, 'launcher', 'Cargo.toml')], { cwd: root, stdio: 'inherit' })
  const launcher = join(root, 'launcher', 'target', 'release', 'gusearch-launcher.exe')
  if (!existsSync(launcher)) throw new Error(`Launcher build did not produce ${launcher}`)
  copyFileSync(launcher, join(context.appOutDir, 'GusearchLauncher.exe'))
}
