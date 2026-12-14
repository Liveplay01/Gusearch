// Community wishes: "@youtube", the floating new tab, match case in find, the responsive view and dark PDFs.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { launch, until } from './harness.mjs'

let h
before(async () => {
  const config = readFileSync(new URL('../../defaults/config.toml', import.meta.url), 'utf8')
    .replace(/^vpn\s*=\s*true/m, 'vpn = false').replace(/^new_tab\s*=\s*"page"/m, 'new_tab = "float"').replace(/^theme\s*=\s*"system"/m, 'theme = "dark"')
  h = await launch({ port: 9363, config, pages: { '/a': '<meta name=viewport content="width=device-width"><title>A</title>Abc abc ABC' } })
})
after(() => h?.close())

const web = () => until(() => h.page('/a'), 'page')
const run = (id) => h.ui.evaluate((c) => window.gus.invoke('cmd:run', c), id)
const count = () => h.ui.evaluate(() => document.getElementById('find-count').textContent)

test('floating new tab: the page stays selected and the address opens a second tab', async () => {
  await h.go(`${h.origin}/a`)
  await web()
  const tabs = (await h.tabs()).length
  await h.press('Ctrl+T')
  await until(async () => (await h.screen()) === 'command', 'command bar')
  assert.ok((await h.tabs()).some((t) => t.selected), 'the page is still the selected tab')
  await h.ui.fill('#cmd-input', `${h.origin}/a?two`)
  await h.ui.keyboard.press('Enter')
  await until(async () => (await h.tabs()).length === tabs + 1, 'second tab')
})

test('find with match case', async () => {
  await h.press('Ctrl+F')
  await h.ui.fill('#find-input', 'abc')
  await until(async () => /3/.test(await count()), 'three matches')
  await h.ui.click('#find-case')
  await until(async () => /1$/.test((await count()).trim()), 'one match')
  await h.ui.click('#find-close')
})

test('responsive view narrows the page and leaves again', async () => {
  const page = await web()
  const wide = await h.browser.contexts()[0].pages().find((p) => p.url().includes('two')).evaluate(() => innerWidth)
  await run('view_phone')
  const active = h.page('?two') ?? page
  await until(() => active.evaluate(() => innerWidth === 390), 'phone width')
  await run('view_reset')
  await until(() => active.evaluate((w) => innerWidth === w, wide), 'back to normal')
})

test('@youtube offers the search on YouTube', async () => {
  const rows = await h.ui.evaluate(() => window.gus.invoke('suggest', '@youtube katzen'))
  assert.match(JSON.stringify(rows), /youtube\.com\/results\?search_query=katzen/)
})

test('a PDF is darkened in the dark theme', async () => {
  const pdf = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF'
  const server = createServer((_q, r) => r.writeHead(200, { 'content-type': 'application/pdf' }).end(pdf))
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  try {
    await h.go(`127.0.0.1:${server.address().port}/dark.pdf`)
    const filter = () => h.browser.contexts()[0].pages().find((p) => p.url().endsWith('/dark.pdf')).frames()
      .find((f) => f.url().startsWith('chrome-extension://mhjf')).evaluate(() => document.querySelector('pdf-viewer').shadowRoot.querySelector('embed').style.filter)
    await until(async () => /invert/.test(await filter()), 'filter on the pages', 15000)
  } finally { server.close() }
})

// Where the pointer makes it come out is core/geometry.ts (unit test): a test must not move the person's mouse.
test('hiding the sidebar reports to main without an error', async () => {
  const state = () => h.ui.evaluate(() => document.body.dataset.sidebar ?? '')
  await run('toggle_sidebar')
  await until(async () => (await state()) === 'hidden', 'hidden')
  await run('toggle_sidebar')
  await until(async () => (await state()) === '', 'back')
  assert.deepEqual(h.errors.filter((e) => /sidebar|forbidden|channel/i.test(e)), [])
})
