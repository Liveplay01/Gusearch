const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('installer', {
  getSetupInfo: () => ipcRenderer.invoke('installer:setup-info'),
  chooseDirectory: () => ipcRenderer.invoke('installer:choose-directory'),
  install: (directory) => ipcRenderer.invoke('installer:start', directory),
  minimize: () => ipcRenderer.send('window:minimize'),
  close: () => ipcRenderer.send('window:close'),
  onStatus: (callback) => {
    const listener = (_event, status) => callback(status)
    ipcRenderer.on('installer:status', listener)
    return () => ipcRenderer.removeListener('installer:status', listener)
  },
})
