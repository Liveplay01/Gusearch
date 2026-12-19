// Starts the real app with a temp profile, a fixture web server and a debug port; hands back the UI page.
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { execFileSync } from 'node:child_process'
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

// Test windows open on the second monitor, never on the one the person works on (decision of the user, 2026-12-12).
// GUS_TEST_DISPLAY="x,y,w,h" picks the area by hand, "off" leaves the window where Electron puts it. Default: the largest non-primary monitor.
let screenArea
function secondScreen() {
  if (screenArea !== undefined) return screenArea
  screenArea = null
  const env = process.env.GUS_TEST_DISPLAY
  if (env === 'off') return screenArea
  if (env) { const [x, y, w, h] = env.split(',').map(Number); return (screenArea = { x, y, w, h }) }
  try {
    const ps = "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Screen]::AllScreens | Where-Object { -not $_.Primary } | ForEach-Object { '{0},{1},{2},{3}' -f $_.Bounds.X, $_.Bounds.Y, $_.Bounds.Width, $_.Bounds.Height }"
    const areas = execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' }).trim().split(/\r?\n/).filter(Boolean).map((l) => { const [x, y, w, h] = l.split(',').map(Number); return { x, y, w, h } })
    screenArea = areas.sort((a, b) => b.w * b.h - a.w * a.h)[0] ?? null
  } catch { /* no PowerShell: the window stays where it is */ }
  return screenArea
}
function toSecondScreen(pid) {
  const a = secondScreen()
  if (!a) return
  const w = Math.min(1280, a.w - 80), hgt = Math.min(800, a.h - 80)
  // Win32 does the move: the DevTools protocol cannot place an Electron window. ShowWindow 9 = restore (a maximised window ignores SetWindowPos).
  const ps = `Add-Type 'using System; using System.Runtime.InteropServices; public class W { [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int cx, int cy, uint f); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c); }'; $h = (Get-Process -Id ${pid}).MainWindowHandle; if ($h -ne 0) { [W]::ShowWindow($h, 9) | Out-Null; [W]::SetWindowPos($h, [IntPtr]::Zero, ${a.x + 40}, ${a.y + 40}, ${w}, ${hgt}, 0x0044) | Out-Null }`
  try { execFileSync('powershell', ['-NoProfile', '-Command', ps], { stdio: 'ignore' }) } catch { /* the window stays where it is */ }
}

export async function launch({ port, env = {}, pages = {}, args = [], config = '', vpn = false, files = {} }) {
  const profile = mkdtempSync(join(tmpdir(), 'gus-e2e-'))
  // The VPN is off by default; `vpn: true` switches it on in the test profile.
  // `config: null` starts like a fresh install: the app writes the file itself.
  const base = config || readFileSync(join(appDir, 'defaults', 'config.toml'), 'utf8')
  if (config !== null) writeFileSync(join(profile, 'config.toml'), vpn ? base.replace(/^vpn\s*=\s*false/m, 'vpn = true') : base)
  for (const [name, text] of Object.entries(files)) { mkdirSync(dirname(join(profile, name)), { recursive: true }); writeFileSync(join(profile, name), text) }
  const hits = [] // every path the app asked the fixture server for
  const server = createServer((req, res) => {
    hits.push(req.url)
    const html = pages[req.url?.split('?')[0] ?? ''] ?? '<title>404</title>'
    res.writeHead(200, { 'content-type': 'text/html' }).end(html)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const origin = `127.0.0.1:${server.address().port}`
  const packaged = process.env.GUS_E2E_EXE // run against a built app instead of the sources
  const proc = spawn(packaged || electron, packaged ? args : ['.', ...args], { cwd: appDir, env: { ...process.env, GUS_USER_DATA: profile, GUS_TEST_PORT: String(port), ...env }, stdio: 'ignore' })
  let browser
  let ui
  try {
    await until(async () => (await fetch(`http://127.0.0.1:${port}/json/version`)).ok, 'debug port', 20000)
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`)
    ui = await until(() => browser.contexts()[0].pages().find((p) => p.url().endsWith('/ui/index.html')), 'ui page', 20000)
  } catch (e) {
    proc.kill() // a start failure must not leave a window with an error dialog behind
    server.close()
    throw e
  }
  toSecondScreen(proc.pid)
  const errors = []
  ui.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  ui.on('pageerror', (e) => errors.push(String(e)))
  // The app opens without a tab (only "New tab" is highlighted). Wait for the shell, then open a blank tab so the tests keep their one-tab start.
  await until(() => ui.evaluate(() => !!document.querySelector('.new-tab') && !!document.body.dataset.screen), 'shell ready')
  await ui.evaluate(() => window.gus.invoke('test:blank-tab'))
  await until(() => ui.evaluate(() => document.querySelectorAll('.tab:not([data-closing])').length === 1), 'first tab')

  // A VPN left on would send the fixture pages through Tor; a test only gets it with vpn: true. Checked, not assumed.
  if (!vpn && await ui.evaluate(() => document.getElementById('btn-vpn')?.dataset.state) !== 'off') {
    proc.kill(); server.close()
    throw new Error('VPN is not off at test start (btn-vpn data-state); tests must run without VPN')
  }

  const h = {
    ui, browser, origin, profile, errors, hits, pid: proc.pid,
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
