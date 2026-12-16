// electron-builder afterPack: drops one unused runtime file. No separate launcher is built anymore -
// Gusearch.exe is the application itself, started directly. Flat layout, no versioned folders.
const { existsSync, rmSync } = require('node:fs')
const { join } = require('node:path')

exports.default = async (context) => {
  if (context.electronPlatformName !== 'win32') return
  for (const f of ['dxcompiler.dll']) {
    const p = join(context.appOutDir, f)
    if (existsSync(p)) rmSync(p)
  }
}
