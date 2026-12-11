// Starts the real app with a temp profile, a fixture web server and a debug port; hands back the UI page.
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const electron = createRequire(import.meta.url)('electron')
const appDir = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')

export const wait = (ms) => new Promise((r) => setTimeout(r, ms))
export async function until(fn, what, ms = 8000) {
  const t = Date.now()
  for (;;) {
    try { const v = await fn(); if (v) return v } catch { /* retry */ }
    if (Date.now() - t > ms) throw new Error('timeout: ' + what)
    await wait(80)
  }
}

export async function launch({ port, env = {}, pages = {}, args = [], config = '', vpn = false }) {
  const profile = mkdtempSync(join(tmpdir(), 'gus-e2e-'))
  if (config) writeFileSync(join(profile, 'config.toml'), config) // a profile that already has a config file
  const server = createServer((req, res) => {
    const html = pages[req.url?.split('?')[0] ?? ''] ?? '<title>404</title>'
    res.writeHead(200, { 'content-type': 'text/html' }).end(html)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const origin = `127.0.0.1:${server.address().port}`
  const proc = spawn(electron, ['.', ...args], { cwd: appDir, env: { ...process.env, ...(vpn ? {} : { GUS_NO_VPN: '1' }), GUS_USER_DATA: profile, GUS_TEST_PORT: String(port), ...env }, stdio: 'ignore' })
  let browser
  let ui
  try {
    await until(async () => (await fetch(`http://127.0.0.1:${port}/json/version`)).ok, 'debug port', 20000)
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`)
    ui = await until(() => browser.contexts()[0].pages().find((p) => p.url().endsWith('/ui/index.html')), 'ui page')
  } catch (e) {
    proc.kill() // a start failure must not leave a window with an error dialog behind
    server.close()
    throw e
  }
  const errors = []
  ui.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  ui.on('pageerror', (e) => errors.push(String(e)))
  // The app opens without a tab (only "New tab" is highlighted). Wait for the shell, then open a blank tab so the tests keep their one-tab start.
  await until(() => ui.evaluate(() => !!document.querySelector('.new-tab') && !!document.body.dataset.screen), 'shell ready')
  await ui.evaluate(() => window.gus.invoke('test:blank-tab'))
  await until(() => ui.evaluate(() => document.querySelectorAll('.tab:not([data-closing])').length === 1), 'first tab')

  const h = {
    ui, browser, origin, profile, errors, pid: proc.pid,
    page: (part) => browser.contexts()[0].pages().find((p) => p.url().includes(part)),
    tabs: () => ui.evaluate(() => [...document.querySelectorAll('.tab:not([data-closing])')].map((e) => ({ title: e.querySelector('.title').textContent, selected: e.getAttribute('aria-selected') === 'true', state: e.dataset.state ?? '' }))),
    screen: () => ui.evaluate(() => document.body.dataset.screen),
    // Ctrl+T only highlights "New tab" now; tests that need a second real tab open a blank one.
    async newTab() {
      const n = (await h.tabs()).length
      await ui.evaluate(() => window.gus.invoke('test:blank-tab'))
      await until(async () => (await h.tabs()).length === n + 1, 'blank tab opened')
    },
    press: (accel) => ui.evaluate((a) => window.gus.invoke('test:key', a), accel),
    async go(text) {
      await h.press('Ctrl+L')
      await until(async () => (await h.screen()) === 'command', 'command bar open')
      await ui.fill('#cmd-input', text)
      await until(() => ui.evaluate(() => document.querySelectorAll('.cmd-row').length > 0), 'suggestions')
      await ui.keyboard.press('Enter')
      await until(async () => (await h.screen()) === 'browse', 'back to browse')
    },
    async close() {
      await browser.close().catch(() => {})
      proc.kill()
      server.close()
      await wait(300)
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }) } catch { /* Windows still holds a file of the dying app; the temp folder is cleaned later */ }
    },
  }
  return h
}
