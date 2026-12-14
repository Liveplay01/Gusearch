// The only bridge between the UI page and main: two fixed channel lists, nothing else.
import { contextBridge, ipcRenderer } from 'electron'
import { injectBrowserAction } from 'electron-chrome-extensions/browser-action'
import { INVOKE_CHANNELS, EVENT_CHANNELS } from '../shared/types.ts'

const invokes = new Set<string>(INVOKE_CHANNELS)
const events = new Set<string>(EVENT_CHANNELS)

injectBrowserAction() // registers <browser-action-list>, the toolbar icons and popups of installed extensions

contextBridge.exposeInMainWorld('gus', {
  invoke: (channel: string, ...args: unknown[]) =>
    invokes.has(channel) ? ipcRenderer.invoke(channel, ...args) : Promise.reject(new Error(`channel not allowed: ${channel}`)),
  on: (channel: string, cb: (payload: unknown) => void) => {
    if (!events.has(channel)) throw new Error(`channel not allowed: ${channel}`)
    const h = (_e: unknown, payload: unknown) => cb(payload)
    ipcRenderer.on(channel, h)
    return () => ipcRenderer.removeListener(channel, h)
  },
})
