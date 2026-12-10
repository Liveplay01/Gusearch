// THROWAWAY SPIKE S1: Electron shell. WebContentsView per tab, UI view, overlay, sleeping, extensions, measuring.
const { app, BrowserWindow, WebContentsView, ipcMain, session } = require('electron')
const path = require('path')
const fs = require('fs')
const { ElectronChromeExtensions } = require('electron-chrome-extensions')
const { installChromeWebStore, installExtension } = require('electron-chrome-web-store')

const SIDEBAR = 248
const BITWARDEN = 'nngceckbapebfimnlniiiahkandclblb'
const SEARCH = 'https://duckduckgo.com/?q='

// Separate profile dir so the spike never touches anything else.
app.setPath('userData', path.join(app.getPath('appData'), 'gusearch-spike-s1'))

let win, ui, ext, ses
let active = null
let overlayOn = false
let nextId = 1
const tabs = new Map() // id -> { id, url, title, view|null, sleeping }

const resolveInput = (s) => {
  s = s.trim()
  if (/^[a-z]+:\/\//i.test(s)) return s
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/.test(s)) return 'https://' + s
  return SEARCH + encodeURIComponent(s)
}

function layout() {
  if (!win || win.isDestroyed()) return
  const [w, h] = win.getContentSize()
  ui.setBounds(overlayOn ? { x: 0, y: 0, width: w, height: h } : { x: 0, y: 0, width: SIDEBAR, height: h })
  const t = tabs.get(active)
  if (t && t.view) t.view.setBounds({ x: SIDEBAR, y: 0, width: Math.max(0, w - SIDEBAR), height: h })
}

function push() {
  if (!ui || ui.webContents.isDestroyed()) return
  ui.webContents.send('tabs', {
    active,
    tabs: [...tabs.values()].map((t) => ({ id: t.id, url: t.url, title: t.title, sleeping: !t.view })),
  })
}

function createView(t) {
  const view = new WebContentsView({
    webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false },
  })
  t.view = view
  t.sleeping = false
  const wc = view.webContents
  wc.setWindowOpenHandler(({ url }) => {
    newTab(url, true)
    return { action: 'deny' }
  })
  wc.on('page-title-updated', (_e, title) => { t.title = title; push() })
  wc.on('did-navigate', (_e, url) => { t.url = url; push() })
  wc.on('did-navigate-in-page', (_e, url) => { t.url = url; push() })
  wc.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown' || !input.control) return
    const k = input.key.toLowerCase()
    if (k === 'l' || k === 'k') { e.preventDefault(); setOverlay(true) }
    else if (k === 't') { e.preventDefault(); newTab('about:blank', true); setOverlay(true) }
    else if (k === 'w') { e.preventDefault(); closeTab(t.id) }
  })
  ext.addTab(wc, win)
  win.contentView.addChildView(view)
  view.setVisible(false)
  if (t.url && t.url !== 'about:blank') wc.loadURL(t.url)
  else wc.loadURL('about:blank')
  return view
}

function activate(id) {
  const t = tabs.get(id)
  if (!t) return
  const prev = tabs.get(active)
  if (prev && prev.view && prev !== t) prev.view.setVisible(false)
  active = id
  if (!t.view) createView(t)
  t.view.setVisible(true)
  ext.selectTab(t.view.webContents)
  layout()
  push()
}

function newTab(url = 'about:blank', focus = true) {
  const t = { id: nextId++, url: resolveInput(url === 'about:blank' ? 'about:blank' : url), title: '', view: null, sleeping: false }
  if (url === 'about:blank') t.url = 'about:blank'
  tabs.set(t.id, t)
  if (focus) activate(t.id)
  else push()
  return t
}

function sleepTab(id) {
  const t = tabs.get(id)
  if (!t || !t.view || id === active) return false
  win.contentView.removeChildView(t.view)
  t.view.webContents.close()
  t.view = null
  t.sleeping = true
  push()
  return true
}

function closeTab(id) {
  const t = tabs.get(id)
  if (!t) return
  if (t.view) { win.contentView.removeChildView(t.view); t.view.webContents.close() }
  tabs.delete(id)
  if (active === id) {
    const rest = [...tabs.keys()]
    active = null
    if (rest.length) activate(rest[rest.length - 1])
    else newTab('about:blank', true)
  }
  push()
}

function setOverlay(on) {
  overlayOn = on
  if (on) win.contentView.addChildView(ui) // re-adding moves the view to the top
  layout()
  if (on) ui.webContents.focus()
  ui.webContents.send('overlay', on)
}

function metrics() {
  const m = app.getAppMetrics()
  const sum = (f) => m.reduce((a, p) => a + (f(p) || 0), 0)
  return {
    processes: m.length,
    types: m.reduce((o, p) => ((o[p.type] = (o[p.type] || 0) + 1), o), {}),
    workingSetMB: Math.round(sum((p) => p.memory.workingSetSize) / 1024),
    privateMB: Math.round(sum((p) => p.memory.privateBytes) / 1024),
    cpuPct: +sum((p) => p.cpu.percentCPUUsage).toFixed(2),
    tabsAwake: [...tabs.values()].filter((t) => t.view).length,
    tabsTotal: tabs.size,
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function autotest() {
  const out = { electron: process.versions.electron, chromium: process.versions.chrome, steps: [] }
  const snap = async (name, settle = 6000) => {
    await wait(settle)
    await wait(1000) // CPU sample window
    out.steps.push({ name, ...metrics() })
  }
  await snap('1 tab about:blank, idle', 4000)
  const urls = [
    'https://en.wikipedia.org/wiki/Web_browser', 'https://news.ycombinator.com', 'https://github.com',
    'https://developer.mozilla.org', 'https://example.com', 'https://example.org', 'https://www.iana.org',
    'https://www.python.org', 'https://nodejs.org', 'https://www.electronjs.org',
  ]
  tabs.get(active) && (tabs.get(active).url = urls[0], tabs.get(active).view.webContents.loadURL(urls[0]))
  for (const u of urls.slice(1)) newTab(u, true)
  await snap('10 tabs awake (loaded)', 15000)
  const ids = [...tabs.keys()]
  activate(ids[0])
  for (const id of ids.slice(1)) sleepTab(id)
  await snap('10 tabs, 9 sleeping', 8000)
  out.overlayTest = { note: 'run interactively: Ctrl+L, dropdown must be above page' }
  fs.writeFileSync(process.env.S1_OUT || path.join(__dirname, 'results.json'), JSON.stringify(out, null, 2))
  app.quit()
}

// Real screen grab of the window rect (desktopCapturer missed child views).
async function shot(file, keepFocus = false) {
  if (!keepFocus) { win.show(); win.focus(); win.setAlwaysOnTop(true) }
  await wait(400)
  const b = win.getBounds()
  const ps = `Add-Type -AssemblyName System.Drawing,System.Windows.Forms;` +
    `$bmp=New-Object System.Drawing.Bitmap ${b.width},${b.height};` +
    `$g=[System.Drawing.Graphics]::FromImage($bmp);$g.CopyFromScreen(${b.x},${b.y},0,0,$bmp.Size);` +
    `$bmp.Save('${file.replace(/\\/g, '/')}');$g.Dispose();$bmp.Dispose()`
  require('child_process').execFileSync('powershell', ['-NoProfile', '-Command', ps])
  if (!keepFocus) win.setAlwaysOnTop(false)
  return true
}

async function demo() {
  const out = {}
  try {
    await installChromeWebStore({ session: ses, autoUpdate: false, allowlist: [BITWARDEN] })
    const e = await installExtension(BITWARDEN, { session: ses })
    out.bitwarden = { id: e.id, name: e.name, version: e.version, manifest: e.manifest && e.manifest.manifest_version }
  } catch (err) { out.bitwardenError = String((err && err.stack) || err) }
  ext.on('browser-action-popup-created', (p) => {
    out.popupCreated = true
    setTimeout(async () => {
      out.popupInfo = { hidden: p.hidden, destroyed: p.destroyed, anchorRect: p.anchorRect, parentIsWin: p.parent === win, preferred: p.usingPreferredSize, ext: p.extensionId }
      try { await shot(path.join(__dirname, 'shot-popup-early.png'), true) } catch (e) { out.popupShotErr = String(e) }
    }, 1000)
  })
  const t = tabs.get(active)
  t.url = 'https://example.com'
  t.view.webContents.loadURL(t.url)
  await wait(6000)
  out.extensions = ses.extensions.getAllExtensions().map((x) => x.name + ' ' + x.version)
  out.shotNormal = await shot(path.join(__dirname, 'shot-normal.png'))
  const img = await ui.webContents.capturePage()
  fs.writeFileSync(path.join(__dirname, 'shot-ui-direct.png'), img.toPNG())
  out.uiBounds = ui.getBounds()
  out.uiTitle = await ui.webContents.executeJavaScript('document.body.innerText.slice(0,120)')
  out.uiGus = await ui.webContents.executeJavaScript('typeof window.gus')
  setOverlay(true)
  await wait(500)
  await ui.webContents.executeJavaScript(`const i=document.querySelector('#in');i.value='example';i.dispatchEvent(new Event('input'))`)
  await wait(600)
  out.shotOverlay = await shot(path.join(__dirname, 'shot-overlay.png'))
  setOverlay(false)
  await wait(500)
  out.actionButtons = await ui.webContents.executeJavaScript(`(()=>{const l=document.querySelector('browser-action-list');const r=l&&l.shadowRoot;return r?r.querySelectorAll('[part=action]').length:-1})()`)
  await ui.webContents.executeJavaScript(`(()=>{const l=document.querySelector('browser-action-list');const b=l&&l.shadowRoot&&l.shadowRoot.querySelector('[part=action]');if(b)b.click()})()`)
  await wait(2500)
  out.shotPopup = await shot(path.join(__dirname, 'shot-popup.png'), true)
  fs.writeFileSync(path.join(__dirname, 'demo-results.json'), JSON.stringify(out, null, 2))
  app.quit()
}

app.whenReady().then(async () => {
  ses = session.fromPartition('persist:gusearch')
  ElectronChromeExtensions.handleCRXProtocol(ses)

  ext = new ElectronChromeExtensions({
    session: ses,
    createTab: async (details) => {
      const t = newTab(details.url || 'about:blank', details.active !== false)
      if (!t.view) createView(t)
      return [t.view.webContents, win]
    },
    selectTab: (wc) => { for (const t of tabs.values()) if (t.view && t.view.webContents === wc) activate(t.id) },
    removeTab: (wc) => { for (const t of tabs.values()) if (t.view && t.view.webContents === wc) closeTab(t.id) },
  })

  win = new BrowserWindow({ width: 1280, height: 820, backgroundColor: '#F6F6F7', title: 'Gusearch spike S1' })
  win.setMenuBarVisibility(false)

  ui = new WebContentsView({
    webPreferences: {
      session: ses,
      sandbox: true,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.bundle.js'),
    },
  })
  ui.setBackgroundColor('#00000000')
  ui.webContents.on('console-message', (e) => console.log('UI console:', e.level, e.message))
  ui.webContents.on('preload-error', (_e, p, err) => console.log('UI preload-error:', p, err))
  win.contentView.addChildView(ui)
  ui.webContents.loadFile(path.join(__dirname, 'ui.html'))
  win.on('resize', layout)

  ipcMain.handle('tabs:get', () => ({ active, tabs: [...tabs.values()].map((t) => ({ id: t.id, url: t.url, title: t.title, sleeping: !t.view })) }))
  ipcMain.on('tab:new', () => { newTab('about:blank', true); setOverlay(true) })
  ipcMain.on('tab:activate', (_e, id) => activate(id))
  ipcMain.on('tab:close', (_e, id) => closeTab(id))
  ipcMain.on('tab:sleep', (_e, id) => sleepTab(id))
  ipcMain.on('nav', (_e, input) => {
    const t = tabs.get(active)
    if (!t) return
    t.url = resolveInput(input)
    if (!t.view) createView(t)
    else t.view.webContents.loadURL(t.url)
    setOverlay(false)
  })
  ipcMain.on('overlay', (_e, on) => setOverlay(!!on))
  ipcMain.handle('metrics', () => metrics())
  ipcMain.handle('install-bitwarden', async () => {
    await installChromeWebStore({ session: ses, autoUpdate: false, allowlist: [BITWARDEN] })
    const e = await installExtension(BITWARDEN, { session: ses })
    return { id: e.id, name: e.name, version: e.version }
  })

  ui.webContents.once('did-finish-load', async () => {
    newTab('about:blank', true)
    if (process.env.S1_AUTOTEST) autotest()
    if (process.env.S1_DEMO) demo()
    if (process.env.S1_BITWARDEN) {
      try {
        await installChromeWebStore({ session: ses, autoUpdate: false, allowlist: [BITWARDEN] })
        const e = await installExtension(BITWARDEN, { session: ses })
        console.log('BITWARDEN_OK', e.id, e.name, e.version)
      } catch (err) {
        console.log('BITWARDEN_FAIL', String(err && err.stack || err))
      }
    }
  })
  layout()
})

app.on('window-all-closed', () => app.quit())
