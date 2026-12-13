// Ctrl+N: the second window has its own tabs, its keys and clicks act on itself, and it is part of the session.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

let h
let second
before(async () => { h = await launch({ port: 9361, pages: { '/one': '<title>One</title>one', '/two': '<title>Two</title>two' } }) })
after(async () => { await h?.close() })

const titles = (ui) => ui.evaluate(() => [...document.querySelectorAll('.tab:not([data-closing]) .title')].map((e) => e.textContent))
const session = () => JSON.parse(readFileSync(join(h.profile, 'session.json'), 'utf8'))

test('a second window opens its own page and leaves the first alone', async () => {
  await h.go(`http://${h.origin}/one`)
  await until(async () => (await titles(h.ui)).includes('One'), 'first window shows One')
  await h.press('Ctrl+N')
  second = await until(() => h.browser.contexts()[0].pages().find((p) => p !== h.ui && p.url().endsWith('/ui/index.html')), 'second shell')
  await until(() => second.evaluate(() => !!document.body.dataset.screen), 'second shell ready')
  await second.evaluate((u) => window.gus.invoke('nav:go', u, true), `http://${h.origin}/two`)
  await until(async () => (await titles(second)).includes('Two'), 'second window shows Two')
  assert.ok(!(await titles(h.ui)).includes('Two'))
  assert.ok(!(await titles(second)).includes('One'))
})

test('the session holds both windows', async () => {
  const s = await until(() => { const v = session(); return v.windows?.length === 1 && v.windows[0].tabs.some((t) => t.url.endsWith('/two')) ? v : null }, 'session with two windows')
  assert.ok(s.tabs.some((t) => t.url.endsWith('/one')))
  assert.ok(!s.tabs.some((t) => t.url.endsWith('/two')))
})

test('Ctrl+W in the second window closes its tab only', async () => {
  await second.evaluate(() => window.gus.invoke('test:key', 'Ctrl+W'))
  await until(async () => (await titles(second)).length === 0, 'second window is empty')
  assert.ok((await titles(h.ui)).includes('One'))
})

test('a closed second window drops out of the session and the first keeps working', async () => {
  await second.evaluate(() => window.gus.invoke('win:close')).catch(() => {})
  await until(() => session().windows?.length === 0, 'session with one window')
  await h.newTab()
  assert.deepEqual(h.errors, [])
})
