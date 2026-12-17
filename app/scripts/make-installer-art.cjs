// Renders the pictures of the installer pages (NSIS wants 24-bit BMP): white, Inter, accent orange.
// Every picture comes in the four common Windows scalings, so text stays sharp (build/installer-art/).
// Run: npm run installer:art   (Electron draws the HTML, so the font and anti-aliasing match the app)
const { app, BrowserWindow } = require('electron')
const { mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { pathToFileURL } = require('node:url')

const root = resolve(__dirname, '..')
const font = pathToFileURL(join(root, 'src/ui/fonts/inter-latin.woff2')).href
const icon = (name) => 'data:image/png;base64,' + readFileSync(join(root, 'build/icons', name)).toString('base64')
const SCALE = 2 // drawn at 2x, scaled down with the best filter. Higher would exceed the screen height: the hidden window is clamped and the bottom is cut off
const SCALINGS = [100, 125, 150, 200]
const out = join(root, 'build/installer-art')

const base = `
@font-face { font-family: Inter; src: url('${font}') format('woff2'); font-weight: 100 900 }
* { margin: 0; box-sizing: border-box }
html { zoom: ${SCALE} }
body { font-family: Inter, 'Segoe UI', sans-serif; -webkit-font-smoothing: antialiased; overflow: hidden; background: #fff; color: #1D1D1F;
  display: flex; flex-direction: column; align-items: center }
`

// 320 x 200: logo, title, at most one line below. Every page has it at the same place, so nothing jumps.
const hero = (logo, title, line = '') => `<style>${base}
body { width: 320px; height: 200px; padding-top: 34px }
img { width: 80px; height: 80px }
h1 { margin-top: 22px; font-size: 24px; line-height: 30px; font-weight: 650; letter-spacing: -.025em }
p { margin-top: 6px; font-size: 12px; color: #6E6A66 }
</style><img src="${icon(logo)}"><h1>${title}</h1><p>${line}</p>`

// 220 x 44 pill.
const button = (label, fill, ink) => `<style>${base}
body { width: 220px; height: 44px }
div { width: 220px; height: 44px; border-radius: 22px; background: ${fill}; color: ${ink}; font-size: 14px; font-weight: 600; line-height: 44px; text-align: center }
</style><div>${label}</div>`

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
async function render(html, w, h, name) {
  const win = new BrowserWindow({ show: false, width: w * SCALE, height: h * SCALE, useContentSize: true, frame: false })
  const page = join(tmp, name + '.html') // a file, not a data: URL: data pages may not load the local font and cap their size
  writeFileSync(page, '<meta charset="utf-8">' + html)
  await win.loadFile(page)
  await win.webContents.executeJavaScript('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 150)))')
  const shot = await win.webContents.capturePage({ x: 0, y: 0, width: w * SCALE, height: h * SCALE })
  for (const scaling of SCALINGS) {
    // the same rounding as the integer division in installer-ui.nsh
    const width = Math.floor((w * scaling) / 100)
    const height = Math.floor((h * scaling) / 100)
    const small = shot.resize({ width, height, quality: 'best' })
    writeFileSync(join(out, `${name}@${scaling}.bmp`), bmp(small.toBitmap(), width, height))
  }
  win.destroy()
  console.log('wrote build/installer-art/' + name)
}

app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.on('window-all-closed', () => {}) // between two renders no window is open; Electron must not quit then
app.whenReady().then(async () => {
  mkdirSync(out, { recursive: true })
  const orange = 'gusearch-orange.png'
  const black = 'gusearch-black.png'
  const heroes = {
    'hero-start': hero(orange, 'Gusearch', 'Leise, schnell und umbaubar.'),
    'hero-installing': hero(orange, 'Wird installiert'),
    'hero-update': hero(orange, 'Wird aktualisiert', 'Die neue Version öffnet sich gleich von selbst.'),
    'hero-done': hero(orange, 'Alles bereit', 'Updates lädt Gusearch von selbst.'),
    'hero-remove': hero(black, 'Gusearch entfernen'),
    'hero-removing': hero(black, 'Wird entfernt'),
    'hero-removed': hero(black, 'Gusearch ist entfernt'),
  }
  const buttons = {
    'button-install': button('Installieren', '#E8651A', '#1D1D1F'),
    'button-start': button('Gusearch starten', '#E8651A', '#1D1D1F'),
    'button-remove': button('Entfernen', '#1D1D1F', '#fff'),
    'button-close': button('Schließen', '#1D1D1F', '#fff'),
  }
  for (const [name, html] of Object.entries(heroes)) await render(html, 320, 200, name)
  for (const [name, html] of Object.entries(buttons)) await render(html, 220, 44, name)
  rmSync(tmp, { recursive: true, force: true })
  app.quit()
})
