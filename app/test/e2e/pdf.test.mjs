// A PDF: our view at the PDF's own address, the notebook and its notes beside it, marked passages and links.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { createServer } from 'node:http'
import { launch, until, wait } from './harness.mjs'

// Two pages written by hand: text on both, on the first a link to the web.
function makePdf() {
  const content = (s) => `<< /Length ${s.length} >>\nstream\n${s}\nendstream`
  const page = (c, extra = '') => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents ${c} 0 R ${extra}>>`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    page(6, '/Annots [8 0 R] '),
    page(7),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    // a headline, one long paragraph, a gap, a second paragraph
    content(['BT /F1 24 Tf 60 760 Td (Der schnelle braune Fuchs) Tj ET', ...Array.from({ length: 16 }, (_, i) => `BT /F1 18 Tf 60 ${660 - i * 24} Td (Zeile ${i + 1} des langen Absatzes mit vielen Worten) Tj ET`), 'BT /F1 18 Tf 60 120 Td (Der naechste Absatz bleibt frei) Tj ET'].join('\n')),
    content('BT /F1 24 Tf 60 760 Td (Zweite Seite hier) Tj ET'),
    '<< /Type /Annot /Subtype /Link /Rect [60 700 260 730] /Border [0 0 0] /A << /S /URI /URI (https://example.org/) >> >>',
  ]
  let out = '%PDF-1.7\n'
  const at = objects.map((o, i) => { const n = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return n })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`
  return `${out}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
}

let h, url, page
before(async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'gus-pdf-')), 'fuchs.pdf')
  writeFileSync(file, makePdf())
  url = pathToFileURL(file).href
  h = await launch({ port: 9397 })
  await h.ui.evaluate((u) => window.gus.invoke('nav:go', u, true), url)
  page = await until(() => h.page(url), 'the PDF tab')
})
after(() => h?.close())

const stored = () => { try { return JSON.parse(readFileSync(join(h.profile, 'notes.json'), 'utf8')).notes } catch { return [] } }

test('the PDF shows in our view, with its text and link, at its own address', async () => {
  await page.waitForSelector('#gus-pdf .textLayer span')
  await until(() => page.evaluate(() => document.querySelectorAll('.gus-page').length === 2 && document.body.textContent.includes('Zweite Seite hier')), 'text of both pages')
  await until(() => page.evaluate(() => document.querySelector('.gus-page canvas').width > 0), 'first page painted')
  assert.equal(await page.evaluate(() => document.querySelector('.gus-page > a').href), 'https://example.org/')
  assert.equal(page.url(), url)
})

test("nothing of Chromium's viewer is left in the page", async () => {
  await wait(1500) // it may attach late
  const cdp = await page.context().newCDPSession(page)
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true }) // it hides in a closed shadow root
  const names = []
  const walk = (n) => { names.push(n.nodeName); for (const c of [...(n.shadowRoots ?? []), ...(n.children ?? [])]) walk(c) }
  walk(root)
  assert.deepEqual(names.filter((n) => n === 'IFRAME' || n === 'EMBED'), [])
})

test('the notebook stands beside it and the notes of the file open', async () => {
  await until(() => h.ui.evaluate(() => document.getElementById('note-screen').hasAttribute('data-beside') && !document.getElementById('notes-drawer').hidden), 'notebook and notes beside the PDF')
})

test('the pages fit the room left between notebook and notes', async () => {
  await until(() => page.evaluate(() => document.querySelector('.gus-page').offsetWidth <= document.documentElement.clientWidth - 30), 'fits')
})

test('a note typed beside the PDF belongs to the file and stays on this device', async () => {
  await h.ui.click('#notes-page')
  await h.ui.keyboard.type('Zum Fuchs')
  await until(() => stored()[0]?.text === 'Zum Fuchs', 'saved')
  assert.deepEqual([stored()[0].url, stored()[0].local], [url, true])
  await until(() => h.ui.evaluate(() => document.querySelector('.nb-row[aria-current] b')?.textContent === 'Zum Fuchs'), 'listed in the notebook')
})

test('a marked passage is found again after reloading', async () => {
  const n = { id: 'npdf1', text: '', url, quote: 'braune Fuchs', ts: 1, updated: 1 }
  await h.ui.evaluate(() => window.gus.invoke('tab:new'))
  await h.close()
  h = await launch({ port: 9398, files: { 'notes.json': JSON.stringify({ notes: [n] }) } })
  await h.ui.evaluate((u) => window.gus.invoke('nav:go', u, true), url)
  page = await until(() => h.page(url), 'the PDF tab')
  await page.waitForSelector('#gus-pdf mark[data-gus-hl="npdf1"]')
  assert.equal(await page.evaluate(() => document.querySelector('mark[data-gus-hl]').textContent), 'braune Fuchs')
})

test('a picture for the eye: light beside the notes', { skip: !process.env.GUS_SHOT }, async () => {
  await h.ui.screenshot({ path: process.env.GUS_SHOT + '-ui.png', scale: 'css' })
  await page.screenshot({ path: process.env.GUS_SHOT + '-page.png', scale: 'css' })
})

const squash = (s) => s.replace(/\s+/g, '')
const marked = (id) => page.evaluate((i) => [...document.querySelectorAll(`mark[data-gus-hl${i ? `="${i}"` : ''}]`)].map((m) => m.textContent).join(''), id)
const line = (text) => page.evaluate((t) => { const r = [...document.querySelectorAll('.textLayer span')].find((s) => s.textContent.startsWith(t)).getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, h: r.height } }, text)

test('dragging into the gap below a paragraph selects no further than the paragraph', async () => {
  const from = await line('Zeile 1 '), to = await line('Zeile 16 ')
  await page.mouse.move(from.x + 1, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x + 150, to.y + to.h * 1.6, { steps: 15 })
  await page.mouse.up()
  const sel = await page.evaluate(() => getSelection().toString())
  assert.ok(sel.startsWith('Zeile 1 ') && sel.includes('Zeile 15 '), sel.slice(-120))
  assert.ok(!sel.includes('naechste'), 'the next paragraph stays out')
})

test('a long selection is marked whole, a click opens its note, deleting it takes the mark away', async () => {
  const sel = await page.evaluate(() => getSelection().toString())
  assert.ok(sel.length > 600, `long enough to have been cut before: ${sel.length}`)
  await h.ui.evaluate((t) => window.gus.invoke('test:highlight', t), sel)
  const note = await until(() => stored().find((n) => n.id !== 'npdf1' && n.quote), 'saved')
  await until(async () => squash(await marked(note.id)) === squash(sel), 'every selected character is marked')
  assert.equal(await page.evaluate(() => getSelection().toString()), '', 'the mark shows, not the selection over it')

  await h.ui.evaluate(() => document.getElementById('notes-close').click())
  await until(() => h.ui.evaluate(() => document.getElementById('notes-drawer').hidden), 'notes closed')
  await until(() => page.evaluate(() => document.querySelector('.gus-page').offsetWidth <= document.documentElement.clientWidth - 30), 'refitted')
  await wait(500)
  const at = await page.evaluate((i) => { const r = document.querySelector(`mark[data-gus-hl="${i}"]`).getBoundingClientRect(); return { x: r.x + 20, y: r.y + r.height / 2 } }, note.id)
  await h.ui.evaluate(([x, y]) => window.gus.invoke('test:page-click', x, y), [at.x, at.y])
  await until(() => h.ui.evaluate((i) => !document.getElementById('notes-drawer').hidden && !!document.querySelector(`.note-card[data-id="${i}"]`), note.id), 'its note is open')

  await h.ui.evaluate((i) => window.gus.invoke('notes:remove', i), note.id)
  await until(async () => (await marked(note.id)) === '', 'mark gone')
  assert.equal(await marked('npdf1'), 'braune Fuchs', 'the other one stays')
})

test('a selection across two pages is marked on both', async () => {
  await page.evaluate(() => {
    const spans = [...document.querySelectorAll('.textLayer span')]
    const r = document.createRange()
    r.setStart(spans.find((s) => s.textContent.startsWith('Der naechste')).firstChild, 0)
    r.setEnd(spans.find((s) => s.textContent.startsWith('Zweite')).firstChild, 6)
    getSelection().removeAllRanges()
    getSelection().addRange(r)
  })
  await h.ui.evaluate((t) => window.gus.invoke('test:highlight', t), await page.evaluate(() => getSelection().toString()))
  await until(() => page.evaluate(() => new Set([...document.querySelectorAll('mark[data-gus-hl]')].map((m) => m.closest('.gus-page').dataset.page)).size === 2), 'marked on both pages')
  assert.ok(squash(await marked()).includes('bleibtfreiZweite'))
})

test('"Original" brings back the Chromium viewer', async () => {
  await page.click('.gus-bar button:last-child')
  await until(() => page.evaluate(() => location.hash === '#gus-original' && !document.getElementById('gus-pdf')), 'original viewer')
  await until(() => h.ui.evaluate(() => !document.getElementById('note-screen').hasAttribute('data-beside')), 'notebook gone')
})

test('a PDF from the web: same view, the place is kept, back and forward keep the notebook right', async () => {
  const pdf = makePdf()
  const server = createServer((req, res) => {
    if (req.url === '/b.pdf') res.writeHead(200, { 'content-type': 'application/pdf' }).end(pdf)
    else res.writeHead(200, { 'content-type': 'text/html' }).end('<title>Seite</title><p>Webseite</p>')
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const web = `http://127.0.0.1:${server.address().port}`
  const beside = () => h.ui.evaluate(() => document.getElementById('note-screen').hasAttribute('data-beside'))
  const go = (u) => h.ui.evaluate((a) => window.gus.invoke('nav:go', a, false), u)
  try {
    await h.ui.evaluate((u) => window.gus.invoke('nav:go', u, true), `${web}/b.pdf`)
    const tab = await until(() => h.page(`${web}/b.pdf`), 'the web PDF')
    await tab.waitForSelector('#gus-pdf .textLayer span')
    await until(beside, 'notebook beside')
    await tab.fill('.gus-bar input', '2')
    await tab.press('.gus-bar input', 'Enter')
    await until(() => tab.evaluate(() => scrollY > 200 && !!localStorage.getItem('gus-pdf:/b.pdf')?.includes('"p":2')), 'page 2 kept')
    await go(`${web}/seite`)
    await until(async () => !(await beside()), 'no notebook beside a web page')
    await h.ui.evaluate(() => window.gus.invoke('nav:back'))
    await until(beside, 'notebook again after back')
    await until(() => tab.evaluate(() => !!document.getElementById('gus-pdf') && scrollY > 200), 'our view at page 2')
    await h.ui.evaluate(() => window.gus.invoke('nav:forward'))
    await until(async () => !(await beside()), 'gone again after forward')
  } finally { server.close() }
})
