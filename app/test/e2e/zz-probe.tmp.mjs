import { cpSync, mkdirSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch, until, wait } from './harness.mjs'

const ID = 'fcoeoabgfenejglbffodgkkbkcdhcgfn'
const profile = mkdtempSync(join(tmpdir(), 'gus-probe-'))
mkdirSync(join(profile, 'extensions'))
cpSync(join(process.env.APPDATA, 'Gusearch', 'extensions', ID), join(profile, 'extensions', ID), { recursive: true })
writeFileSync(join(profile, 'config.toml'), readFileSync(new URL('../../defaults/config.toml', import.meta.url), 'utf8'))

const page = `<title>probe</title><body style="margin:0"><input id=i style="position:absolute;left:10px;top:10px;width:200px;height:30px">
<canvas id=c tabindex=0 width=300 height=200 style="position:absolute;left:10px;top:60px;background:#ccc"></canvas>
<script>window.log=[];for(const t of ['keydown','keyup','mousedown','click'])addEventListener(t,e=>log.push(t+':'+(e.key??e.target.id)+':'+e.isTrusted),true)</script>`
const h = await launch({ port: 9499, env: { GUS_USER_DATA: profile }, pages: { '/p': page } })
try {
  await h.go(`http://${h.origin}/p`)
  const p = await until(() => h.page('/p'), 'page')
  const ctx = h.browser.contexts()[0]
  const sw = await until(() => ctx.serviceWorkers().find((w) => w.url().includes(ID)), 'worker', 20000)
  const run = async (label) => {
    await p.evaluate(() => { log.length = 0; document.getElementById('i').value = '' })
    const r = await sw.evaluate(async () => {
      const [t] = (await chrome.tabs.query({})).filter((x) => x.url.includes('/p'))
      const tabId = t.id, out = []
      const step = async (name, f) => { try { await Promise.race([f(), new Promise((_, n) => setTimeout(() => n(new Error('timeout')), 5000))]); out.push(name + ' ok') } catch (e) { out.push(name + ' FAIL ' + e.message) } }
      const send = (m, a) => chrome.debugger.sendCommand({ tabId }, m, a)
      await step('attach', () => chrome.debugger.attach({ tabId }, '1.3'))
      await step('focusEmu', () => send('Emulation.setFocusEmulationEnabled', { enabled: true }))
      const click = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }) }
      const key = async (k) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k }) }
      await step('clickInput', () => click(50, 25))
      await step('key', () => key('a'))
      await step('insertText', () => send('Input.insertText', { text: 'bc' }))
      await step('clickCanvas', () => click(50, 100))
      await step('canvasKey', () => key('x'))
      await step('screenshot', () => send('Page.captureScreenshot', {}))
      await step('detach', () => chrome.debugger.detach({ tabId }))
      return out
    })
    await wait(300)
    console.log(label, r.join(' | '), '\n  value=', await p.inputValue('#i'), ' log=', (await p.evaluate(() => log)).join(' '))
  }
  await run('front')
} finally {
  await h.close()
}
