// THROWAWAY S4: engine-level request blocking via @ghostery/adblocker-electron, with and without.
const { app, BrowserWindow, session } = require('electron')
const path = require('path')
const fs = require('fs')
const { ElectronBlocker } = require('@ghostery/adblocker-electron')

app.setPath('userData', path.join(app.getPath('appData'), 'gusearch-spike-s4'))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const PAGES = ['https://www.cnn.com', 'https://www.spiegel.de', 'https://www.theguardian.com/international']

async function run(url, blocker) {
  const ses = session.fromPartition('mem:s4-' + Math.random())
  let requests = 0, blocked = 0
  ses.webRequest.onCompleted(() => { requests++ })
  if (blocker) {
    blocker.on('request-blocked', () => { blocked++ })
    blocker.enableBlockingInSession(ses)
  }
  const w = new BrowserWindow({ show: false, width: 1280, height: 800, webPreferences: { session: ses, sandbox: true, backgroundThrottling: false } })
  const t0 = Date.now()
  let load = null
  w.webContents.once('did-finish-load', () => { load = Date.now() - t0 })
  w.loadURL(url).catch(() => {})
  await wait(15000)
  const m = app.getAppMetrics()
  const ws = Math.round(m.reduce((a, p) => a + p.memory.workingSetSize, 0) / 1024)
  const res = { url, blocker: !!blocker, loadMs: load, requestsCompleted: requests, blocked, workingSetMB: ws }
  w.destroy()
  if (blocker) blocker.disableBlockingInSession(ses)
  await wait(1500)
  return res
}

app.on('window-all-closed', () => {})
process.on('unhandledRejection', (e) => { fs.writeFileSync(path.join(__dirname, 'blocker-error.txt'), String((e && e.stack) || e)); app.exit(1) })
app.whenReady().then(async () => {
  const out = { electron: process.versions.electron }
  const t = Date.now()
  const blocker = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch)
  out.listLoadMs = Date.now() - t
  out.runs = []
  for (const u of PAGES) {
    out.runs.push(await run(u, null))
    out.runs.push(await run(u, blocker))
  }
  fs.writeFileSync(path.join(__dirname, 'blocker-results.json'), JSON.stringify(out, null, 2))
  app.quit()
})
