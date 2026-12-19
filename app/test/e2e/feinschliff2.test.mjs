// Second interaction polish round: a hung page speaks up, quitting asks while something loads, waiting shows, less run-up.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'
import { launch, until, wait } from './harness.mjs'

let h, slow
const ev = (f, a) => h.ui.evaluate(f, a)
before(async () => {
  slow = createServer((_req, res) => { // a download that never finishes
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="gross.bin"', 'content-length': 50_000_000 })
    const t = setInterval(() => res.write(Buffer.alloc(100_000)), 500)
    res.on('close', () => clearInterval(t))
  })
  await new Promise((r) => slow.listen(0, '127.0.0.1', r))
  h = await launch({ port: 9483, pages: { '/a': '<title>Seite A</title>', '/hang': '<title>Hang</title><button id=b style="width:300px;height:200px" onclick="for(;;){}">x</button>' } })
})
after(async () => { slow?.closeAllConnections(); slow?.close(); await h?.close() })

test('a disabled button looks disabled', async () => {
  assert.equal(await ev(() => { const b = document.getElementById('sync-now'); b.disabled = true; const o = getComputedStyle(b).opacity; b.disabled = false; return o }), '0.5')
})

test('the command bar and find open without a run-up', async () => {
  await h.go(`http://${h.origin}/a`)
  await h.press('Ctrl+L')
  await until(async () => (await h.screen()) === 'command', 'command bar')
  await ev(() => { const i = document.getElementById('cmd-input'); i.value = 'a'; i.dispatchEvent(new Event('input')) })
  await until(() => ev(() => document.querySelectorAll('.cmd-row').length > 0), 'rows')
  assert.deepEqual(await ev(() => ['.cmd-list', '.cmd', '.overlay'].map((s) => getComputedStyle(document.querySelector(s)).animationName)), ['none', 'none', 'none'])
  await h.ui.keyboard.press('Escape')
  await until(async () => (await h.screen()) === 'browse', 'browse')
  await h.press('Ctrl+F')
  await until(() => ev(() => !document.querySelector('.find').closest('[hidden]')), 'find open')
  assert.equal(await ev(() => getComputedStyle(document.querySelector('.find')).animationName), 'none')
  await h.ui.keyboard.press('Escape')
})

test('the sidebar turns around where it is instead of starting over', async () => {
  await wait(400)
  await h.press('Ctrl+B')
  await wait(50) // half way out
  await h.press('Ctrl+B')
  const seen = await ev(() => Number(getComputedStyle(document.querySelector('.side')).opacity))
  assert.ok(seen > 0.02, `opacity ${seen}: it must not restart from zero`)
  await until(() => ev(() => getComputedStyle(document.querySelector('.side')).opacity === '1'), 'back in full')
})

test('the sidebar handle reaches at least 8 px that the page view does not cover', async () => {
  const reach = await ev(() => document.getElementById('stage').getBoundingClientRect().left - document.querySelector('.side-resize:not(.panel-resize)').getBoundingClientRect().left)
  assert.ok(reach >= 8, `${reach}px`)
})

test('a hung page says so, and reloading brings it back', { timeout: 120_000 }, async () => {
  await h.go(`http://${h.origin}/hang`)
  const p = await until(() => h.page('/hang'), 'page')
  await wait(800)
  p.click('#b', { noWaitAfter: true, timeout: 3000 }).catch(() => {})
  await wait(1000)
  await ev(() => window.gus.invoke('test:hung')) // Chromium stays silent about hung pages while a debugger is attached (checked without one: fires after 17 s)
  await until(() => ev(() => document.getElementById('toast-text').textContent === 'Diese Seite antwortet nicht' && !document.getElementById('toast').hidden), 'the card')
  assert.deepEqual(await ev(() => ['toast-reveal', 'toast-cancel'].map((i) => document.getElementById(i).textContent)), ['Tab neu laden', 'Warten'])
  const before = h.hits.filter((u) => u === '/hang').length
  await ev(() => document.getElementById('toast-reveal').click())
  await until(() => h.hits.filter((u) => u === '/hang').length > before, 'loaded again', 20_000)
  await wait(1000)
  assert.equal(await ev(() => document.getElementById('fail').hidden), true, 'no crash screen for a reload that was asked for')
})

test('closing while something loads asks first', { timeout: 60_000 }, async () => {
  await h.newTab()
  await h.go(`http://127.0.0.1:${slow.address().port}/gross.bin`)
  await until(() => ev(() => document.getElementById('toast-text').textContent.includes('gross.bin')), 'download running')
  execFileSync('taskkill', ['/PID', String(h.pid)]) // no /F: asks the window to close, like the X button
  await until(() => ev(() => !!document.querySelector('dialog.ask')), 'question')
  assert.equal(await ev(() => document.querySelector('dialog.ask h2').textContent), 'Ein Download läuft noch')
  await ev(() => [...document.querySelectorAll('dialog.ask button')].find((b) => b.textContent === 'Weiter laden').click())
  await wait(2000)
  assert.doesNotThrow(() => process.kill(h.pid, 0), 'still running')
})
