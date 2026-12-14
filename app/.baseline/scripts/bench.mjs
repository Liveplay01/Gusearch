// Gusearch against the installed Chrome: same pages, same machine, same way of measuring. `npm run bench` (all) or `npm run bench -- start load`.
// Each browser gets a fresh temp profile and only the processes started here are stopped. CHROME=<path> picks another Chrome.
import { execFileSync, spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const appDir = fileURLToPath(new URL('..', import.meta.url))
const electron = createRequire(import.meta.url)('electron')
const chrome = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const wanted = process.argv.slice(2).filter((a) => !a.startsWith('-'))
const does = (name) => !wanted.length || wanted.includes(name)
const RUNS = Number(process.env.RUNS || 7)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]

// ── fixture server ──
const AD_HOSTS = ['pagead2.googlesyndication.com/pagead/js/adsbygoogle.js', 'securepubads.g.doubleclick.net/tag/js/gpt.js', 'sb.scorecardresearch.com/beacon.js', 'static.criteo.net/js/ld/ld.js', 'c.amazon-adsystem.com/aax2/apstag.js', 'cdn.taboola.com/libtrc/x/loader.js', 'widgets.outbrain.com/outbrain.js', 'www.googletagservices.com/tag/js/gpt.js']
const AD_DELAY = 200 // ms an ad server takes to answer
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
let beacons = [], adHits = 0
const html = (body, head = '') => `<!doctype html><meta charset="utf-8"><title>bench</title>${head}<body>${body}`
function serve(req, res) {
  const url = new URL(req.url, 'http://x')
  const send = (type, body) => res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }).end(body)
  const run = url.searchParams.get('r') ?? '0'
  if (req.headers.host.startsWith('site')) return send('text/html', html('<script>window.keep=Array.from({length:150000},(_,i)=>({i,s:String(i)}))</script>' + '<div><p>Inhalt</p></div>'.repeat(3000)))
  if (!req.headers.host.startsWith('127.0.0.1')) { adHits++; setTimeout(() => send('text/javascript', 'window.ad=1'), AD_DELAY); return }
  if (url.pathname === '/beacon') { beacons.push(Date.now()); return send('text/plain', 'ok') }
  if (url.pathname.startsWith('/img')) return send('image/png', png)
  if (url.pathname.startsWith('/js')) return send('text/javascript', `window.n=(window.n||0)+1`)
  if (url.pathname.startsWith('/css')) return send('text/css', `.c${url.searchParams.get('i')}{margin:0}`)
  if (url.pathname === '/first') return send('text/html', html('first'))
  if (url.pathname === '/start')return send('text/html', html('start<script>addEventListener("load",()=>fetch("/beacon"))</script>'))
  if (url.pathname === '/heavy') {
    let b = ''
    for (let i = 0; i < 40; i++) b += `<link rel="stylesheet" href="/css?i=${i}&r=${run}">`
    for (let i = 0; i < 200; i++) b += `<img src="/img?i=${i}&r=${run}" width="8" height="8">`
    for (let i = 0; i < 100; i++) b += `<script src="/js?i=${i}&r=${run}"></script>`
    return send('text/html', html(b))
  }
  if (url.pathname === '/ads') {
    let b = ''
    for (let i = 0; i < 1500; i++) b += `<div class="row r${i % 50}"><p>Absatz ${i} mit etwas Text für das Layout.</p></div>`
    const tags = AD_HOSTS.map((h) => `<script src="http://${h}?r=${run}"></script>`).join('')
    return send('text/html', html(b + tags + '<img src="/img?ads" width="8">'))
  }
  if (url.pathname === '/back1' || url.pathname === '/back2') return send('text/html', html(`${url.pathname}<script>addEventListener("pageshow",e=>window.restored=e.persisted)</script>`))
  if (url.pathname === '/cpu') return send('text/html', html(`<div id="o"></div><script>window.work=()=>{const t=performance.now();for(let k=0;k<12;k++){const a=[];for(let i=0;i<60000;i++)a.push({i,s:'x'+(i*7919%60000)});a.sort((x,y)=>x.s<y.s?-1:1);JSON.parse(JSON.stringify(a.slice(0,8000)));const o=document.getElementById('o');o.innerHTML='';for(let i=0;i<1500;i++){const d=document.createElement('div');d.textContent=a[i].s;o.append(d)}o.offsetHeight}return performance.now()-t}</script>`))
  res.writeHead(404).end()
}
const server = createServer(serve)
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const PORT = server.address().port
const origin = `http://127.0.0.1:${PORT}`
const SITES = Array.from({ length: 10 }, (_, i) => `site${i}.test`)
const resolver = `--host-resolver-rules=${[...AD_HOSTS.map((h) => h.split('/')[0]), ...SITES].map((h) => `MAP ${h} 127.0.0.1:${PORT}`).join(',')}`

// Windows open on the second monitor if there is one.
function secondScreen() {
  try {
    const ps = "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Screen]::AllScreens | Where-Object { -not $_.Primary } | Select-Object -First 1 | ForEach-Object { '{0},{1}' -f $_.Bounds.X, $_.Bounds.Y }"
    const [x, y] = execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' }).trim().split(',').map(Number)
    return Number.isFinite(y) ? { x: x + 40, y: y + 40 } : null
  } catch { return null }
}
const screen = secondScreen()

// ── browsers ──
// A covered window must not be throttled, or the browser in front wins the CPU rows.
const FAIR = ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling']
function start(name, more = [], debugPort = 0, kept = '') {
  const extra = [...FAIR, ...(name === 'Gusearch' && process.env.ARGS ? process.env.ARGS.split(' ') : []), ...more] // ARGS tries Chromium switches
  const profile = kept || mkdtempSync(join(tmpdir(), 'gus-bench-'))
  let proc
  if (name === 'Chrome') {
    proc = spawn(chrome, [`--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--window-size=1280,800', ...(screen ? [`--window-position=${screen.x},${screen.y}`] : []), ...(debugPort ? [`--remote-debugging-port=${debugPort}`] : []), resolver, ...extra], { stdio: 'ignore' })
  } else {
    // OFF=blocker switches a setting off in the throwaway profile only, to see what it costs.
    let config = readFileSync(join(appDir, 'defaults', 'config.toml'), 'utf8')
    for (const key of (process.env.OFF ?? '').split(',').filter(Boolean)) config = config.replace(new RegExp(`^${key}\\s*=\\s*true`, 'm'), `${key} = false`)
    if (process.env.ALLAWAKE) config = config.replace(/^max_awake\s*=\s*\d+/m, 'max_awake = 0')
    writeFileSync(join(profile, 'config.toml'), config)
    writeFileSync(join(profile, 'welcome.done'), '1')
    writeFileSync(join(profile, 'session.json'), JSON.stringify({ bounds: { x: screen?.x ?? 40, y: screen?.y ?? 40, width: 1280, height: 800 }, tabs: [] }))
    const env = { ...process.env, GUS_USER_DATA: profile, ...(debugPort ? { GUS_TEST_PORT: String(debugPort) } : {}) }
    if (!debugPort) delete env.GUS_TEST_PORT
    // GUS_EXE=<path> measures a packaged build instead of the development run.
    proc = process.env.GUS_EXE ? spawn(process.env.GUS_EXE, [resolver, ...extra], { env, stdio: 'ignore' }) : spawn(electron, ['.', resolver, ...extra], { cwd: appDir, env, stdio: 'ignore' })
  }
  const stop = async () => {
    // Only the tree started here.
    try { execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }) } catch { /* already gone */ }
    await wait(1200)
    try { if (!kept) rmSync(profile, { recursive: true, force: true }) } catch { /* still locked: the temp folder is cleaned by Windows */ }
  }
  // Private memory and process count of everything started here, and per process type (DETAIL=1 prints them).
  const usage = () => {
    const ps = `$all = Get-CimInstance Win32_Process; $ids = @(${proc.pid}); do { $n = $ids.Count; $ids += @($all | Where-Object { $ids -contains $_.ParentProcessId -and $ids -notcontains $_.ProcessId } | ForEach-Object ProcessId) } while ($ids.Count -ne $n); $all | Where-Object { $ids -contains $_.ProcessId } | ForEach-Object { $p = Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue; if ($p) { $t = 'browser'; if ($_.CommandLine -match '--type=([a-z-]+)') { $t = $Matches[1] }; if ($_.CommandLine -match '--utility-sub-type=([A-Za-z_.]+)') { $t = $Matches[1] }; '{0} {1}' -f $t, [int]($p.PrivateMemorySize64 / 1MB) } }`
    const rows = execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' }).trim().split(/\r?\n/).map((l) => l.split(' '))
    const by = {}
    for (const [type, mb] of rows) { by[type] ??= { n: 0, mb: 0 }; by[type].n++; by[type].mb += Number(mb) }
    if (process.env.DETAIL) console.log(name, JSON.stringify(by))
    return { mb: rows.reduce((t, r) => t + Number(r[1]), 0), n: rows.length }
  }
  return { stop, usage }
}

async function until(fn, what, ms = 30000) {
  const t = Date.now()
  for (;;) {
    try { const v = await fn(); if (v) return v } catch { /* retry */ }
    if (Date.now() - t > ms) throw new Error('timeout: ' + what)
    await wait(20)
  }
}

// One page to drive, the same way in both browsers.
async function withPage(name, port, fn) {
  const b = start(name, [`${origin}/first`], port)
  let browser
  try {
    await until(async () => (await fetch(`http://127.0.0.1:${port}/json/version`)).ok, 'debug port')
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`)
    const page = await until(() => browser.contexts()[0].pages().find((p) => p.url().endsWith('/first')), 'first tab')
    await wait(1500) // let the start settle
    return await fn(page, b, browser)
  } finally {
    await browser?.close().catch(() => {})
    await b.stop()
  }
}

const loadTime = async (page, url) => {
  await page.goto(url, { waitUntil: 'load', timeout: 60000 })
  return page.evaluate(() => performance.getEntriesByType('navigation')[0].loadEventEnd)
}

// Real websites, as a person would meet them: the network is the same for both, taking turns.
const WEB = ['https://www.spiegel.de/', 'https://www.bild.de/', 'https://www.chip.de/', 'https://www.wetter.com/', 'https://www.theverge.com/', 'https://de.wikipedia.org/wiki/Webbrowser']

const results = {}
const put = (row, name, value) => { (results[row] ??= {})[name] = value }
const browsers = ['Chrome', 'Gusearch'].filter((n) => n !== 'Chrome' || existsSync(chrome))
let port = 9460

if (does('start')) {
  // Twice: the very first start of a new profile, and the everyday start of a profile that has been used before.
  for (const [row, keep] of [['Erster Start, neues Profil (ms)', false], ['Normaler Start (ms)', true]]) {
    const times = Object.fromEntries(browsers.map((n) => [n, []]))
    const used = {}
    const profiles = Object.fromEntries(browsers.map((n) => [n, keep ? mkdtempSync(join(tmpdir(), 'gus-bench-')) : '']))
    for (let i = keep ? -1 : 0; i < RUNS; i++) { // -1 fills the kept profile and is not counted
      for (const n of browsers) { // alternating, so a busy machine hits both
        beacons = []
        const t = Date.now()
        const b = start(n, [`${origin}/start`], 0, profiles[n])
        try {
          await until(() => beacons.length, 'beacon')
          if (i >= 0) times[n].push(beacons[0] - t)
          if (i < 0) await wait(10000) // downloads of a first start finish here
          if (keep && i === RUNS - 1) { await wait(8000); used[n] = b.usage() }
        } finally { await b.stop() }
      }
    }
    for (const n of browsers) {
      put(row, n, median(times[n]))
      if (keep) { put('Speicher mit 1 Tab, privat (MB)', n, used[n].mb); put('Prozesse', n, used[n].n) }
      if (profiles[n]) try { rmSync(profiles[n], { recursive: true, force: true }) } catch { /* the temp folder is cleaned by Windows */ }
    }
  }
}

for (const n of browsers) {
  if (!['load', 'ads', 'back', 'cpu'].some(does)) break
  await withPage(n, port++, async (page) => {
    if (does('load')) {
      const t = []
      for (let i = 0; i < RUNS; i++) t.push(await loadTime(page, `${origin}/heavy?r=${i}`))
      put('Seite mit 340 Dateien (ms)', n, Math.round(median(t)))
    }
    if (does('ads')) {
      const t = []
      adHits = 0
      for (let i = 0; i < RUNS; i++) t.push(await loadTime(page, `${origin}/ads?r=${i}`))
      put('Seite mit Werbung, geladen (ms)', n, Math.round(median(t)))
      put('Werbeanfragen am Server', n, adHits)
    }
    if (does('back')) {
      await page.goto(`${origin}/back1`); await page.goto(`${origin}/back2`)
      await page.evaluate(() => history.back()); await wait(800) // a page from the cache fires no load event
      put('Zurueck aus dem Cache (bfcache)', n, await page.evaluate(() => (window.restored ? 'ja' : 'nein')))
    }
    if (does('cpu')) {
      await page.goto(`${origin}/cpu`)
      const t = []
      for (let i = 0; i < 5; i++) t.push(await page.evaluate(() => window.work()))
      put('JavaScript und DOM (ms)', n, Math.round(median(t)))
    }
  })
}

if (does('tabs')) {
  process.env.OFF = [process.env.OFF, 'block_popups', 'https_upgrade'].filter(Boolean).join(',') // a script has no click to offer
  for (const n of browsers) {
    await withPage(n, port++, async (page, b, browser) => {
      await page.goto(`http://${SITES[0]}/`)
      let current = page // a browser may put older tabs to sleep, so the newest one opens the next
      for (const site of SITES.slice(1)) {
        await current.evaluate((u) => { window.open(u, '_blank') }, `http://${site}/`)
        current = await until(() => browser.contexts()[0].pages().find((p) => p.url() === `http://${site}/`), site).catch((e) => { throw new Error(`${n}: ${e.message}; open: ${browser.contexts()[0].pages().map((p) => p.url()).join(' ')}`) })
        await current.waitForLoadState('load')
        await wait(700)
      }
      await wait(Number(process.env.SETTLE || 90) * 1000) // background tabs get trimmed after a minute
      const used = b.usage()
      put('Speicher mit 10 Tabs, privat (MB)', n, used.mb)
      put('Prozesse bei 10 Tabs', n, used.n)
      put('davon wirklich geladen', n, browser.contexts()[0].pages().filter((p) => p.url().includes('.test/')).length)
    })
  }
}

if (does('web')) {
  if (process.env.WEB) WEB.splice(0, WEB.length, ...process.env.WEB.split(','))
  const rounds = Number(process.env.ROUNDS || 3)
  const times = Object.fromEntries(browsers.map((n) => [n, WEB.map(() => [])]))
  for (let i = 0; i < rounds; i++) {
    for (const n of browsers) { // a fresh profile per round, so nothing comes from the cache
      await withPage(n, port++, async (page) => {
        for (const [k, url] of WEB.entries()) {
          try { times[n][k].push(await loadTime(page, url)) } catch { times[n][k].push(60000) }
          await wait(500)
        }
      })
    }
  }
  for (const [k, url] of WEB.entries()) for (const n of browsers) put(new URL(url).hostname + ' geladen (ms)', n, Math.round(median(times[n][k])))
}

server.close()
console.table(results)
