// Resource rules: pages cannot play sound without a click, and only idle time puts tabs to sleep.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until, wait } from './harness.mjs'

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

test('the number of open tabs puts none to sleep', async () => {
  for (const [i, p] of ['a', 'b', 'c', 'd'].entries()) {
    await h.newTab()
    await h.go(`${h.origin}/${p}`)
    await until(async () => (await h.tabs())[i + 1]?.title === p.toUpperCase(), `title ${p}`)
  }
  await wait(1500) // the sleep scan runs every 500 ms in tests
  assert.equal((await h.tabs()).filter((t) => t.state === 'sleeping').length, 0)
})
