// The bridge of a note tab's own page (main/notepage.ts). Claude for Chrome can run scripts in that page, so it gets
// the notebook's channels and nothing else of the shell. Main checks the same list again.
import { contextBridge, ipcRenderer } from 'electron'
import { NOTE_PAGE } from '../core/address.ts'
import { NOTE_INVOKE, NOTE_EVENTS } from '../shared/types.ts'

const invokes = new Set<string>(NOTE_INVOKE)
const events = new Set<string>(NOTE_EVENTS)

if (location.href.startsWith(NOTE_PAGE)) contextBridge.exposeInMainWorld('gus', {
  invoke: (channel: string, ...args: unknown[]) =>
    invokes.has(channel) ? ipcRenderer.invoke(channel, ...args) : Promise.reject(new Error(`channel not allowed: ${channel}`)),
  on: (channel: string, cb: (payload: unknown) => void) => {
    if (!events.has(channel)) throw new Error(`channel not allowed: ${channel}`)
    const h = (_e: unknown, payload: unknown) => cb(payload)
    ipcRenderer.on(channel, h)
    return () => ipcRenderer.removeListener(channel, h)
  },
})
