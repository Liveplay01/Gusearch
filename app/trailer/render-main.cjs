// Electron main for rendering an HTML composition frame by frame.
//   electron trailer/render-main.cjs <page.html> stills <t1,t2,…>   -> out/stills/<t>.jpg
//   electron trailer/render-main.cjs <page.html> video <out.mp4> [music.wav]
const { app, BrowserWindow } = require('electron')
const { spawn } = require('node:child_process')
const { readFileSync, readdirSync, writeFileSync, mkdirSync } = require('node:fs')
const { join, resolve } = require('node:path')

const [page, mode, a, b] = process.argv.slice(2)
const FPS = 60, W = 1920, H = 1080
app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.disableHardwareAcceleration() // offscreen frames are then complete and repeatable

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: W, height: H, useContentSize: true, enableLargerThanScreen: true, webPreferences: { offscreen: true, backgroundThrottling: false } })
  win.webContents.setFrameRate(FPS)
  win.webContents.on('console-message', (_e, _l, msg) => console.log('page:', msg))
  await win.loadFile(resolve(page))
  const js = (code) => win.webContents.executeJavaScript(code)
  const dbg = win.webContents.debugger
  dbg.attach()
  await dbg.sendCommand('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false })
  const dir = join(__dirname, 'out', 'shots')
  const shots = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(readFileSync(join(dir, f), 'utf8'))]))
  const duration = await js(`init(${JSON.stringify(shots)})`)
  const frame = async (t) => {
    await js(`seek(${t})`)
    const { data } = await dbg.sendCommand('Page.captureScreenshot', { format: 'jpeg', quality: 96, optimizeForSpeed: true })
    return Buffer.from(data, 'base64')
  }
  if (mode === 'stills') {
    const out = join(__dirname, 'out', 'stills')
    mkdirSync(out, { recursive: true })
    for (const t of a.split(',').map(Number)) writeFileSync(join(out, `${t}.jpg`), await frame(t))
  } else {
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      ...(b ? ['-i', b] : []),
      '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', ...(b ? ['-c:a', 'aac', '-b:a', '256k', '-shortest'] : []), '-movflags', '+faststart', a], { stdio: ['pipe', 'inherit', 'inherit'] })
    const n = Math.round(duration * FPS)
    const [from, to] = process.env.FRAMES ? process.env.FRAMES.split(',').map(Number) : [0, n]
    for (let i = from; i < to; i++) {
      if (!ff.stdin.write(await frame(i / FPS))) await new Promise((r) => ff.stdin.once('drain', r))
      if (i % 600 === 0) console.log(`frame ${i}/${n}`)
    }
    ff.stdin.end()
    const code = await new Promise((r) => ff.on('close', r))
    if (code) { console.log('ffmpeg failed', code); return app.exit(1) }
    console.log('done', a)
  }
  app.exit(0)
}).catch((e) => { console.log(e.stack); app.exit(1) })
