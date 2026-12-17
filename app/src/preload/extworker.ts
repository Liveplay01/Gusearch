// Preload of extension service workers. Electron never fires chrome.runtime.onInstalled, and Bitwarden switches its
// fill suggestions on only there ("install"): without this they stay off in Gusearch. The value is written only while
// it does not exist, so switching the suggestions off in Bitwarden stays off.
import { contextBridge } from 'electron'

contextBridge.executeInMainWorld({
  func: () => {
    if (location.host !== 'nngceckbapebfimnlniiiahkandclblb') return // the Bitwarden extension
    const KEY = 'global_autofillSettingsLocal_inlineMenuVisibility'
    setTimeout(() => { // the extension APIs are not there yet while the preload runs
      const { storage } = (globalThis as unknown as { chrome: { storage: { local: { get: (k: string) => Promise<Record<string, unknown>>; set: (v: object) => Promise<void> } } } }).chrome
      void storage.local.get(KEY).then((v) => (v[KEY] === undefined ? storage.local.set({ [KEY]: 2 /* on field focus, as in Chrome */ }) : undefined))
    })
  },
})
