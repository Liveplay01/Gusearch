// Registered as a frame preload on every session while "Fingerprint-Schutz" is on. It asks main for this run's seed and,
// when given one, puts the shield into the page's own world before the page's scripts start.
import { ipcRenderer, webFrame } from 'electron'
import { shieldPage } from './shieldpage.ts'

const seed: unknown = ipcRenderer.sendSync('shield:seed')
if (typeof seed === 'number') void webFrame.executeJavaScript(`(${shieldPage.toString()})(${seed >>> 0})`)
