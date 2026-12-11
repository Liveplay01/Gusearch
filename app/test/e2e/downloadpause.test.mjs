// Pausing a running download from its toast: progress stops, resuming finishes the file.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until, wait } from './harness.mjs'

const CHUNK = 64 * 1024, CHUNKS = 40
let h, slow, dir
before(async () => {
  slow = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="slow.bin"', 'content-length': CHUNK * CHUNKS })
    let n = 0
    const t = setInterval(() => { res.write(Buffer.alloc(CHUNK, 7)); if (++n === CHUNKS) { clearInterval(t); res.end() } }, 150)
    res.on('close', () => clearInterval(t))
  })
  await new Promise((r) => slow.listen(0, '127.0.0.1', r))
  h = await launch({ port: 9357, config: '[tabs]\nhome = "about:blank"\n' })
  dir = await import('node:fs').then((fs) => fs.mkdtempSync(join(h.profile, 'dl-')))
  await h.ui.evaluate((d) => window.gus.invoke('config:set', 'downloads', 'dir', d), dir)
})
after(async () => { slow?.close(); await h?.close() })

const bar = () => h.ui.evaluate(() => Number(document.getElementById('toast-fill').style.getPropertyValue('--p') || 0))
const pauseBtn = () => h.ui.evaluate(() => { const b = document.getElementById('toast-pause'); return { hidden: b.hidden, text: b.textContent } })

test('the toast of a running download offers Pausieren; paused progress stands still; Fortsetzen finishes it', async () => {
  await h.go(`127.0.0.1:${slow.address().port}/slow.bin`)
  await until(async () => { const b = await pauseBtn(); return !b.hidden && b.text === 'Pausieren' }, 'pause button')
  await until(async () => (await bar()) > 0, 'first bytes arrived')
  await h.ui.click('#toast-pause')
  await until(async () => (await pauseBtn()).text === 'Fortsetzen', 'paused state')
  await wait(500) // in-flight data may still land
  const p1 = await bar()
  await wait(1200)
  assert.equal(await bar(), p1, 'no progress while paused')
  assert.ok(p1 > 0 && p1 < 1, `partway (${p1})`)
  await h.ui.click('#toast-pause')
  await until(async () => (await pauseBtn()).text === 'Pausieren', 'running again')
  await until(() => existsSync(join(dir, 'slow.bin')) && statSync(join(dir, 'slow.bin')).size === CHUNK * CHUNKS, 'file complete', 15000)
  await until(async () => (await pauseBtn()).hidden, 'button gone when done')
})
