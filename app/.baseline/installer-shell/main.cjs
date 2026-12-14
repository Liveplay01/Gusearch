const { app, BrowserWindow, dialog, ipcMain } = require('electron')
const { spawn } = require('node:child_process')
const { join } = require('node:path')
const { existsSync } = require('node:fs')
const { version } = require('./package.json')
const { withAppFolder, installTarget, setupOptions } = require('./target.cjs')

let window
let installStarted = false
let installing = false // closing now would kill the setup and leave half an install

function status(phase, message) {
  if (!window || window.isDestroyed()) return
  window.webContents.send('installer:status', { phase, message })
}

function defaultInstallDirectory() {
  const base = process.env.LOCALAPPDATA || app.getPath('userData')
  return join(base, 'Programs', 'Gusearch')
}

function createWindow() {
  window = new BrowserWindow({
    width: 440,
    height: 460,
    resizable: false,
    maximizable: false,
    show: false,
    frame: false,
    backgroundColor: '#F6F6F7',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  window.loadFile(join(__dirname, 'index.html'))
  window.once('ready-to-show', () => window.show())
  window.on('close', (event) => {
    if (installing) event.preventDefault()
  })
}

ipcMain.handle('installer:setup-info', () => ({
  defaultDirectory: defaultInstallDirectory(),
  version,
}))

ipcMain.handle('installer:choose-directory', async () => {
  const result = await dialog.showOpenDialog(window, {
    title: 'Installationsordner auswählen',
    defaultPath: defaultInstallDirectory(),
    properties: ['openDirectory', 'createDirectory'],
  })
  return result.canceled ? null : withAppFolder(result.filePaths[0])
})

ipcMain.handle('installer:start', async (_event, directory) => {
  if (installStarted) throw new Error('Die Installation wurde bereits gestartet.')
  const target = installTarget(directory)

  const setupPath = join(process.resourcesPath, 'setup.exe')
  if (!existsSync(setupPath)) throw new Error('Die Installationsdatei fehlt. Bitte lade das Setup erneut herunter.')

  installStarted = true
  installing = true
  status('installing', 'Das kann einen Moment dauern.')

  const { args, options } = setupOptions(setupPath, target)
  const setup = spawn(setupPath, args, options)
  setup.once('error', (error) => {
    installStarted = false
    installing = false
    status('error', `Der Installer konnte nicht gestartet werden: ${error.message}`)
  })
  setup.once('close', (code) => {
    installing = false
    if (code === 0) {
      status('done', 'Gusearch startet gerade.')
      return
    }
    installStarted = false
    status('error', `Die Installation wurde mit Fehlercode ${code ?? 'unbekannt'} beendet.`)
  })

  return true
})

ipcMain.on('window:minimize', () => window?.minimize())
ipcMain.on('window:close', () => window?.close())

app.whenReady().then(createWindow)
app.on('window-all-closed', () => app.quit())
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})
