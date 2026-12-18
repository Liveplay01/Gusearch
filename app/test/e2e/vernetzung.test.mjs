// Things that are linked: pictures, PDFs, videos, tasks, downloads and the notes they share (docs/30-vernetzung.md).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { createServer } from 'node:http'
import { launch, until, wait } from './harness.mjs'

const dir = mkdtempSync(join(tmpdir(), 'gus-link-'))
const downloads = mkdtempSync(join(tmpdir(), 'gus-dl-'))
const picture = readFileSync(new URL('../../../docs/bilder/notizen.png', import.meta.url))
const config = readFileSync(new URL('../../defaults/config.toml', import.meta.url), 'utf8')
  .replace(/(\[api\][\s\S]*?)enabled = false/, '$1enabled = true').replace('port = 7788', 'port = 7793').replace('notes = false ', 'notes = true ')
  .replace('dir = ""', `dir = '${downloads}'`)

let h, site, base, pdfBytes
const ui = (channel, ...args) => h.ui.evaluate(([c, a]) => window.gus.invoke(c, ...a), [channel, args])
const stored = () => { try { return JSON.parse(readFileSync(join(h.profile, 'notes.json'), 'utf8')).notes } catch { return [] } }
async function open(url, ready) {
  await ui('nav:go', url, true)
  const page = await until(() => h.page(url), `tab ${url}`)
  await page.waitForSelector(ready, { timeout: 30000 })
  return page
}

// One page that is nothing but a picture of text, as a scanner makes it.
function scannedPdf(jpeg, width, height) {
  const content = `q 595 0 0 ${Math.round(595 * height / width)} 0 200 cm /Im0 Do Q`
  const objects = [
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
    Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>'),
    Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`), jpeg, Buffer.from('\nendstream')]),
    Buffer.from(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`),
  ]
  const parts = [Buffer.from('%PDF-1.7\n')]
  let at = parts[0].length
  const offsets = objects.map((o, i) => { const chunk = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), o, Buffer.from('\nendobj\n')]); const here = at; at += chunk.length; parts.push(chunk); return here })
  parts.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${at}\n%%EOF\n`))
  return Buffer.concat(parts)
}
const textPdf = () => {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>']
  const content = 'BT /F1 24 Tf 60 760 Td (Der schnelle braune Fuchs) Tj ET'
  objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
  let out = '%PDF-1.7\n'
  const at = objects.map((o, i) => { const n = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return n })
  const xref = out.length
  return Buffer.from(`${out}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
}

before(async () => {
  pdfBytes = textPdf()
  site = createServer((req, res) => {
    if (req.url === '/bild.png') return void res.writeHead(200, { 'content-type': 'image/png' }).end(picture)
    if (req.url === '/fuchs.pdf') return void res.writeHead(200, { 'content-type': 'application/pdf' }).end(pdfBytes)
    if (req.url === '/datei.pdf') return void res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="kopie.pdf"' }).end(pdfBytes)
    const body = req.url === '/video'
      ? '<title>Video</title><video style="width:400px;height:200px"></video><script>const v = document.querySelector("video"); let t = 754; Object.defineProperties(v, { readyState: { value: 4 }, duration: { value: 3000 }, currentTime: { get: () => t, set: (x) => { t = x } } })</script>'
      : '<title>Quelle</title><a id="dl" href="/datei.pdf">laden</a>'
    res.writeHead(200, { 'content-type': 'text/html' }).end(body)
  })
  await new Promise((r) => site.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${site.address().port}`
  writeFileSync(join(dir, 'a.png'), picture)
  copyFileSync(join(dir, 'a.png'), join(dir, 'b.png'))
  h = await launch({ port: 9431, config })
})
after(async () => { await h?.close(); site?.close() })

const fileUrl = (name) => pathToFileURL(join(dir, name)).href
let shot // the picture view of a.png

test('a picture opens in our view at its own address', async () => {
  shot = await open(fileUrl('a.png'), '#gus-img .gus-draw')
  assert.equal(shot.url(), fileUrl('a.png'))
  assert.equal(await shot.evaluate(() => document.querySelector('.gus-shot canvas').width > 100), true)
  await shot.screenshot({ path: join(process.env.GUS_SHOTS ?? dir, 'bildansicht.png') })
})

const beside = () => h.ui.evaluate(() => document.getElementById('note-screen').hasAttribute('data-beside'))
const shown = () => shot.evaluate(() => [...document.querySelectorAll('.gus-bar button')].filter((b) => b.offsetParent || b.getClientRects().length).map((b) => b.dataset.act))

test('the menu is folded at first; unfolding brings tools and notes, and Esc folds again', async () => {
  assert.deepEqual(await shown(), ['menu'])
  assert.equal(await beside(), false)
  const small = await shot.locator('.gus-shot').boundingBox()
  await shot.click('[data-act="menu"]')
  await until(beside, 'notebook and margin beside the picture')
  assert.ok((await shown()).length > 8)
  await shot.keyboard.press('Escape')
  await until(async () => !(await beside()), 'folded again')
  await wait(500)
  const large = await shot.locator('.gus-shot').boundingBox()
  assert.ok(large.width >= small.width - 1, `${large.width} < ${small.width}`)
  await shot.click('[data-act="menu"]')
  await until(beside, 'unfolded for the next steps')
  await wait(500) // the page narrows as the columns slide in
})

const drag = async (page, x1, y1, x2, y2) => {
  const box = await page.locator('.gus-draw').boundingBox()
  await page.mouse.move(box.x + box.width * x1, box.y + box.height * y1)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * x2, box.y + box.height * y2, { steps: 4 })
  await page.mouse.up()
}

test('a box drawn on the picture becomes a note with a mark there', async () => {
  await shot.click('[data-act="area"]')
  await drag(shot, 0.2, 0.2, 0.5, 0.4)
  const note = await until(() => stored().find((n) => n.area), 'note with an area')
  assert.equal(note.url, fileUrl('a.png'))
  assert.ok(Math.abs(note.area[0] - 0.2) < 0.02 && Math.abs(note.area[2] - 0.3) < 0.02, JSON.stringify(note.area))
  assert.match(note.print, /^[a-f0-9]{32}$/)
  await shot.waitForSelector(`.gus-shot mark[data-gus-hl="${note.id}"]`)
  await until(() => h.ui.evaluate(() => [...document.querySelectorAll('.margin-notes .note-quote')].some((q) => q.textContent === 'Bildstelle')), 'margin note beside the picture')
})

const pixel = (file, x, y) => shot.evaluate(async ([data, x, y]) => {
  const b = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' }))
  const c = Object.assign(document.createElement('canvas'), { width: b.width, height: b.height })
  c.getContext('2d').drawImage(b, 0, 0)
  return { w: b.width, h: b.height, rgb: [...c.getContext('2d').getImageData(Math.floor(b.width * x), Math.floor(b.height * y), 1, 1).data].slice(0, 3) }
}, [readFileSync(file).toString('base64'), x, y])

test('black out and crop end up in the saved copy, the original stays', async () => {
  await shot.click('[data-act="redact"]')
  await drag(shot, 0.6, 0.6, 0.8, 0.8)
  await shot.click('[data-act="crop"]')
  await drag(shot, 0.5, 0.5, 1, 1)
  await shot.click('[data-act="save"]')
  const file = await until(() => readdirSync(downloads).find((f) => f.endsWith('bearbeitet.png')), 'saved copy')
  await wait(300)
  const saved = await pixel(join(downloads, file), 0.4, 0.4)
  assert.deepEqual(saved.rgb, [0, 0, 0])
  assert.ok(Math.abs(saved.w - picture.readUInt32BE(16) / 2) < 8, `cropped width ${saved.w}`)
  assert.equal(readFileSync(join(dir, 'a.png')).equals(picture), true)
  await shot.click('[data-act="undo"]') // the crop goes, so the next action has the whole picture
})

test('"to note" puts the picture into a note, and its text is searchable', async () => {
  await shot.click('[data-act="note"]')
  const note = await until(() => stored().find((n) => n.text.includes('gusimg:')), 'note with the picture')
  const name = /gusimg:([^)]+)/.exec(note.text)[1]
  assert.ok(existsSync(join(h.profile, 'shots', name)))
  if (process.platform !== 'win32') return
  const read = await until(() => readFileSync(join(h.profile, 'shots', `${name}.txt`), 'utf8'), 'text read from the picture', 40000)
  assert.match(read, /Küste/, `read: ${read.slice(0, 400)}`)
  const rows = await ui('notes:list', 'Küste')
  assert.equal(rows.find((r) => r.id === note.id)?.hit, true)
})

test('a copy of the picture under another name shows the same notes', async () => {
  const note = stored().find((n) => n.area)
  const copy = await open(fileUrl('b.png'), '#gus-img .gus-draw')
  await copy.waitForSelector(`.gus-shot mark[data-gus-hl="${note.id}"]`)
})

test('a picture from the web gets the view as well', async () => {
  const web = await open(`${base}/bild.png`, '#gus-img .gus-draw')
  assert.equal(web.url(), `${base}/bild.png`)
})

test('a moment of a video becomes a note that leads back to it', async () => {
  const video = await open(`${base}/video`, 'video')
  await wait(500)
  await ui('cmd:run', 'video_note')
  const note = await until(() => stored().find((n) => n.time !== undefined), 'video note')
  assert.equal(note.time, 754)
  await until(() => h.ui.evaluate(() => [...document.querySelectorAll('.loose-notes .note-quote')].some((q) => q.textContent === '▶ 12:34')), 'time chip')
  await video.evaluate(() => { document.querySelector('video').currentTime = 5 })
  await ui('notes:scroll', note.id)
  await until(() => video.evaluate(() => document.querySelector('video').currentTime === 754), 'jumped back')
})

test('open boxes of notes are tasks, ticking one changes the note', async () => {
  await ui('notes:put', { id: 'aufgaben1', text: '- [ ] Milch holen' })
  const task = (await ui('widgets:data')).tasks.find((t) => t.text === 'Milch holen')
  assert.ok(task)
  await ui('widgets:task-done', task.noteId, task.line, task.text)
  await until(() => stored().find((n) => n.id === 'aufgaben1')?.text === '- [x] Milch holen', 'ticked in the note')
  assert.equal((await ui('widgets:data')).tasks.some((t) => t.text === 'Milch holen'), false)
})

test('a snoozed tab is a day in the calendar', async () => {
  await open(`${base}/schlaf`, 'a')
  await ui('cmd:run', 'snooze_tomorrow')
  const day = await until(async () => (await ui('widgets:data')).days.find((d) => d.url === `${base}/schlaf`), 'calendar entry')
  assert.match(day.date, /^\d{4}-\d{2}-\d{2}$/)
})

test('a downloaded PDF keeps its notes and knows where it came from', async () => {
  const web = await open(`${base}/fuchs.pdf`, '#gus-pdf .textLayer span')
  await wait(400)
  await ui('notes:put', { id: 'fuchsnotiz', text: 'mein Gedanke', url: `${base}/fuchs.pdf` })
  await until(() => stored().find((n) => n.id === 'fuchsnotiz')?.print, 'fingerprint on the note')
  assert.ok(web)
  const from = await open(`${base}/quelle`, '#dl')
  await from.click('#dl')
  const file = await until(() => readdirSync(downloads).find((f) => f === 'kopie.pdf'), 'download')
  const sources = await until(() => JSON.parse(readFileSync(join(h.profile, 'sources.json'), 'utf8')).find((s) => s.path.endsWith(file)), 'source kept')
  assert.equal(sources.url, `${base}/quelle`)
  const local = pathToFileURL(join(downloads, file)).href
  await open(local, '#gus-pdf .textLayer span')
  await until(() => h.ui.evaluate(() => document.querySelector('.loose-notes')?.textContent.includes('mein Gedanke')), 'the note beside the copy')
  await ui('notes:scroll', 'fuchsnotiz') // the note was made on the web address: in the copy it leads to the copy
  await wait(500)
  assert.equal((await h.tabs()).find((t) => t.selected).title, 'kopie.pdf')
  await ui('cmd:run', 'open_source')
  await until(async () => (await h.tabs()).some((t) => t.selected && t.title === 'Quelle'), 'back at the page')
})

test('a scanned PDF gets text that can be marked', { skip: process.platform !== 'win32' }, async () => {
  const b64 = await shot.evaluate(async (data) => {
    const b = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' }))
    const c = Object.assign(document.createElement('canvas'), { width: b.width, height: b.height })
    c.getContext('2d').drawImage(b, 0, 0)
    return [c.toDataURL('image/jpeg', 0.92).split(',')[1], b.width, b.height]
  }, picture.toString('base64')).catch(async () => null)
  assert.ok(b64, 'picture converted')
  writeFileSync(join(dir, 'scan.pdf'), scannedPdf(Buffer.from(b64[0], 'base64'), b64[1], b64[2]))
  const scan = await open(fileUrl('scan.pdf'), '#gus-pdf .gus-page')
  await until(() => scan.evaluate(() => document.querySelector('.textLayer')?.textContent.includes('Küste')), 'recognised text', 60000)
})

test('a picture and a selection on a page go into its note', async () => {
  const page = await open(`${base}/quelle?bild`, '#dl')
  assert.ok(page)
  await ui('test:image', 'note', `${base}/bild.png`)
  await until(() => stored().find((n) => n.url === `${base}/quelle?bild` && n.text.includes('gusimg:')), 'picture in the page note')
  const before = stored().map((n) => n.text).join()
  await ui('test:image', 'note', fileUrl('a.png')) // a web page pointing at a file on this disk gets nothing
  assert.equal(stored().map((n) => n.text).join(), before)
  await ui('test:task', 'Karten kaufen')
  await until(() => stored().find((n) => n.url === `${base}/quelle?bild`)?.text.includes('- [ ] Karten kaufen'), 'task in the same note')
})

test('clearing the history forgets where files came from', async () => {
  await ui('history:clear')
  assert.deepEqual(JSON.parse(readFileSync(join(h.profile, 'sources.json'), 'utf8')), [])
})

test('scripts read notes only when switched on, and never those of files', async () => {
  await ui('notes:put', { id: 'webnotiz', text: 'sichtbar für Skripte', url: `${base}/quelle` })
  await until(() => stored().some((n) => n.id === 'webnotiz'), 'stored')
  await until(() => fetch('http://127.0.0.1:7793/v1/notes'), 'the API listens') // the first call also writes the token
  const token = await until(() => readFileSync(join(h.profile, 'api-token'), 'utf8').trim(), 'token')
  const got = await (await fetch('http://127.0.0.1:7793/v1/notes', { headers: { authorization: `Bearer ${token}` } })).json()
  assert.ok(got.some((n) => n.id === 'webnotiz'))
  assert.equal(got.some((n) => (n.url ?? '').startsWith('file:')), false)
})
