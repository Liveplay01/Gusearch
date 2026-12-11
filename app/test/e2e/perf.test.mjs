// Resource rules: pages cannot play sound without a click, and the awake-tab cap puts the least recently used tabs to sleep.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

let h
const wav = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAABErAAABAAgAZGF0YQAAAAA='
const page = (t) => `<title>${t}</title>`
before(async () => {
  h = await launch({
    port: 9350,
    pages: {
      '/auto': `<title>wait</title><script>new Audio('${wav}').play().then(() => { document.title = 'played' }, (e) => { document.title = e.name })</script>`,
      '/a': page('A'), '/b': page('B'), '/c': page('C'), '/d': page('D'),
    },
  })
})
after(() => h?.close())

test('a page cannot start audio without a user gesture', async () => {
  await h.go(`${h.origin}/auto`)
  await until(async () => (await h.tabs())[0]?.title === 'NotAllowedError', 'autoplay blocked')
})

test('the awake cap sleeps the least recently used tab', async () => {
  await h.ui.evaluate(() => window.gus.invoke('config:set', 'tabs', 'max_awake', 3))
  for (const [i, p] of ['a', 'b', 'c', 'd'].entries()) {
    await h.press('Ctrl+T')
    await until(async () => (await h.tabs()).length === i + 2, `tab ${p}`)
    await h.ui.keyboard.press('Escape')
    await h.go(`${h.origin}/${p}`)
    await until(async () => (await h.tabs())[i + 1]?.title === p.toUpperCase(), `title ${p}`)
  }
  // 5 tabs, 4 loaded: the cap is 3, so the oldest idle ones sleep.
  await until(async () => (await h.tabs()).filter((t) => t.state === 'sleeping').length >= 2, 'two tabs asleep', 15000)
  const t = await h.tabs()
  assert.equal(t[t.length - 1].state, '', 'the active tab stays awake')
  assert.ok(t.filter((x) => x.state !== 'sleeping' && x.title).length <= 3, 'no more than 3 awake')
})
