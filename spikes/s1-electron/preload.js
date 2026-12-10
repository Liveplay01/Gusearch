// Bundled with esbuild into preload.bundle.js (sandboxed preloads cannot require node_modules).
const { contextBridge, ipcRenderer } = require('electron')
const { injectBrowserAction } = require('electron-chrome-extensions/browser-action')

injectBrowserAction()

contextBridge.exposeInMainWorld('gus', {
  getTabs: () => ipcRenderer.invoke('tabs:get'),
  onTabs: (cb) => ipcRenderer.on('tabs', (_e, s) => cb(s)),
  onOverlay: (cb) => ipcRenderer.on('overlay', (_e, on) => cb(on)),
  newTab: () => ipcRenderer.send('tab:new'),
  activate: (id) => ipcRenderer.send('tab:activate', id),
  close: (id) => ipcRenderer.send('tab:close', id),
  sleep: (id) => ipcRenderer.send('tab:sleep', id),
  nav: (s) => ipcRenderer.send('nav', s),
  overlay: (on) => ipcRenderer.send('overlay', on),
  metrics: () => ipcRenderer.invoke('metrics'),
  installBitwarden: () => ipcRenderer.invoke('install-bitwarden'),
})
