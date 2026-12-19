// Drives the real app for the trailer and saves every view of a window as its own 2x layer.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until, wait } from '../test/e2e/harness.mjs'

export { until, wait }
export const appDir = new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
export const shotsDir = join(appDir, 'trailer', 'out', 'shots')
mkdirSync(shotsDir, { recursive: true })

async function inspector(port) {
  const [target] = await until(async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()), 'inspector', 20000)
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
  let id = 0
  const open = new Map()
  ws.onmessage = (m) => { const d = JSON.parse(m.data); open.get(d.id)?.(d); open.delete(d.id) }
  return {
    close: () => ws.close(),
    async eval(expression) {
      const n = ++id
      const res = new Promise((r) => open.set(n, r))
      ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true, includeCommandLineAPI: true } }))
      const d = await res
      if (d.result.exceptionDetails) throw new Error(d.result.exceptionDetails.exception?.description ?? 'eval failed')
      return d.result.result.value
    },
  }
}

export async function start({ port = 9460, set = {}, ...opts } = {}) {
  let config = readFileSync(join(appDir, 'defaults', 'config.toml'), 'utf8')
  const values = { theme: '"dark"', ui_scale: '100', sidebar_width: '220', ...set }
  for (const [k, v] of Object.entries(values)) config = config.replace(new RegExp(`^${k}\\s*=\\s*("[^"]*"|\\S+)`, 'm'), `${k} = ${v}`)
  const h = await launch({ port, args: [`--inspect=${port + 100}`, '--disable-features=CalculateNativeWinOcclusion', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'], config, ...opts })
  const main = await inspector(port + 100)
  const views = () => main.eval(`(() => { const e = process.mainModule.require('electron'); return e.BaseWindow.getAllWindows().filter(w => w.isVisible()).map(w => ({ size: w.getContentSize(), views: w.contentView.children.filter(v => v.getVisible?.() !== false && v.webContents).map(v => ({ b: v.getBounds(), url: v.webContents.getURL(), id: v.webContents.id })) })) })()`)

  const session = new Map()
  async function pageFor(v) {
    for (const p of h.browser.contexts().flatMap((c) => c.pages())) {
      if (p.url() !== v.url) continue
      if (!session.has(p)) session.set(p, await p.context().newCDPSession(p))
      return session.get(p)
    }
    return null
  }

  // One layer per view, bottom to top; `win` picks the window by the URL of one of its views.
  async function snap(name, win = '/ui/index.html', settle = 700) {
    await wait(settle)
    const w = (await views()).find((x) => x.views.some((v) => v.url.includes(win)))
    if (!w) throw new Error('no window ' + win)
    const [W, H] = w.size
    await main.eval(`process.mainModule.require('electron').BaseWindow.getAllWindows().filter(w => w.isVisible()).forEach(w => w.moveTop())`)
    const layers = []
    let i = 0
    for (const v of w.views) {
      const s = await pageFor(v)
      if (!s || v.url.includes("corner.html") || v.url.includes("toast.html") || v.b.x >= W || v.b.width < 20 || v.b.height < 20) continue
      await s.send('Emulation.setDeviceMetricsOverride', { width: v.b.width, height: v.b.height, deviceScaleFactor: 2, mobile: false })
      await wait(350)
      const file = `${name}-${i++}.png`
      const { data } = await Promise.race([s.send('Page.captureScreenshot', { format: 'png' }), wait(20000).then(() => { throw new Error('screenshot timeout ' + v.url) })])
      writeFileSync(join(shotsDir, file), Buffer.from(data, 'base64'))
      layers.push({ file, x: v.b.x, y: v.b.y, w: v.b.width, h: v.b.height, ui: v.url.includes('/ui/') })
    }
    writeFileSync(join(shotsDir, `${name}.json`), JSON.stringify({ w: W, h: H, layers }))
    console.log('shot', name, `${W}x${H}`, layers.length)
  }

  const inv = (...a) => h.ui.evaluate((a) => window.gus.invoke(...a), a)
  async function open(url, { newTab = true, settle = 4500 } = {}) {
    await inv('nav:go', url, newTab)
    const host = new URL(url).host
    const page = await until(() => h.browser.contexts()[0].pages().find((p) => p.url().includes(host)), 'page ' + host, 30000)
    await page.waitForLoadState('load', { timeout: 30000 }).catch(() => {})
    await wait(settle)
    return page
  }
  return { ...h, main, views, snap, inv, open, async stop() { main.close(); await h.close() } }
}
