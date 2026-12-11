// electron-builder afterPack: drops files of the Electron runtime this browser does not need (smaller install, smaller installer).
//   dxcompiler.dll     25 MB, only compiles WebGPU shaders. Without it WebGPU is unavailable; WebGL, video and 2D are not affected.
//   LICENSES.chromium.html stays: the Chromium licence notice must ship with the binary.
const { rmSync, existsSync } = require('node:fs')
const { join } = require('node:path')

exports.default = async (context) => {
  if (context.electronPlatformName !== 'win32') return
  for (const f of ['dxcompiler.dll']) {
    const p = join(context.appOutDir, f)
    if (existsSync(p)) rmSync(p)
  }
}
