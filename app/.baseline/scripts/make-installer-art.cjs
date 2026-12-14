// Renders the installer artwork (NSIS wants 24-bit BMP) in the Gusearch look: Inter, warm dark, accent orange.
//   build/installerSidebar.bmp    164 x 314   welcome + finish page of the installer
//   build/uninstallerSidebar.bmp  164 x 314   same for the uninstaller (grey disc instead of orange)
//   build/installerHeader.bmp     150 x 57    top strip of the inner pages
// Run: npm run installer:art   (Electron draws the HTML, so the font and anti-aliasing match the app)
const { app, BrowserWindow } = require('electron')
const { readFileSync, writeFileSync, mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { pathToFileURL } = require('node:url')

const root = resolve(__dirname, '..')
const font = pathToFileURL(join(root, 'src/ui/fonts/inter-latin.woff2')).href
const icon = (name) => 'data:image/png;base64,' + readFileSync(join(root, 'build/icons', name)).toString('base64')
const SCALE = 2 // drawn at 2x, scaled down with the best filter. Higher would exceed the screen height: the hidden window is clamped and the bottom is cut off

const base = `
@font-face { font-family: Inter; src: url('${font}') format('woff2'); font-weight: 100 900 }
* { margin: 0; box-sizing: border-box }
html { zoom: ${SCALE} }
body { font-family: Inter, 'Segoe UI', sans-serif; -webkit-font-smoothing: antialiased; overflow: hidden }
`

const sidebar = (disc, accent) => `<style>${base}
body { width: 164px; height: 314px; background: #1C1916; position: relative; color: #F3EFEA }
.glow { position: absolute; left: -60px; top: -70px; width: 220px; height: 220px; border-radius: 50%; background: radial-gradient(closest-side, ${accent}55, transparent) }
img { position: absolute; left: 18px; top: 30px; width: 56px; height: 56px }
h1 { position: absolute; left: 18px; top: 102px; font-size: 21px; font-weight: 700; letter-spacing: -.02em }
p { position: absolute; left: 18px; top: 132px; width: 130px; font-size: 10.5px; line-height: 1.45; color: #B9B1A7 }
.rule { position: absolute; left: 18px; bottom: 36px; width: 28px; height: 3px; border-radius: 2px; background: ${accent} }
small { position: absolute; left: 18px; bottom: 16px; font-size: 9px; color: #8A8279; letter-spacing: .02em }
</style><div class="glow"></div><img src="${disc}"><h1>Gusearch</h1><p>Leise, schnell und umbaubar. Ein Browser, der dir gehört.</p><div class="rule"></div><small>gustaff.dev</small>`

const header = `<style>${base}
body { width: 150px; height: 57px; background: #fff; position: relative }
img { position: absolute; right: 12px; top: 9px; width: 39px; height: 39px }
</style><img src="${icon('gusearch-orange.png')}">`

// BGRA from Electron -> bottom-up 24-bit BMP, rows padded to 4 bytes.
function bmp(bitmap, w, h) {
  const rowSize = Math.ceil((w * 3) / 4) * 4
  const out = Buffer.alloc(54 + rowSize * h)
  out.write('BM', 0)
  out.writeUInt32LE(out.length, 2)
  out.writeUInt32LE(54, 10)
  out.writeUInt32LE(40, 14)
  out.writeInt32LE(w, 18)
  out.writeInt32LE(h, 22)
  out.writeUInt16LE(1, 26)
  out.writeUInt16LE(24, 28)
  out.writeUInt32LE(rowSize * h, 34)
  for (let y = 0; y < h; y++) {
    const dst = 54 + (h - 1 - y) * rowSize
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4
      out[dst + x * 3] = bitmap[s]
      out[dst + x * 3 + 1] = bitmap[s + 1]
      out[dst + x * 3 + 2] = bitmap[s + 2]
    }
  }
  return out
}

const tmp = mkdtempSync(join(tmpdir(), 'gus-art-'))
async function render(html, w, h, file) {
  const win = new BrowserWindow({ show: false, width: w * SCALE, height: h * SCALE, useContentSize: true, frame: false })
  const page = join(tmp, file + '.html') // a file, not a data: URL: data pages may not load the local font and cap their size
  writeFileSync(page, '<meta charset="utf-8">' + html)
  await win.loadFile(page)
  await win.webContents.executeJavaScript('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 150)))')
  const shot = await win.webContents.capturePage({ x: 0, y: 0, width: w * SCALE, height: h * SCALE })
  const small = shot.resize({ width: w, height: h, quality: 'best' })
  writeFileSync(join(root, 'build', file), bmp(small.toBitmap(), w, h))
  win.destroy()
  console.log('wrote build/' + file)
}

app.on('window-all-closed', () => {}) // between two renders no window is open; Electron must not quit then
app.whenReady().then(async () => {
  await render(sidebar(icon('gusearch-orange.png'), '#E8651A'), 164, 314, 'installerSidebar.bmp')
  await render(sidebar(icon('gusearch-black.png'), '#8A8279'), 164, 314, 'uninstallerSidebar.bmp')
  await render(header, 150, 57, 'installerHeader.bmp')
  rmSync(tmp, { recursive: true, force: true })
  app.quit()
})
