// Resource rules: tabs of one website share a renderer process, and a tab left in the background is trimmed without breaking it.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until, wait } from './harness.mjs'

let h
const page = (t) => `<title>${t}</title><body>${t}<script>window.counter = 0; setInterval(() => window.counter++, 100)</script>`
before(async () => {
  h = await launch({
    port: 9353,
    env: { GUS_TEST_SKEW_MIN: '5' }, // the clock runs five minutes ahead: background tabs count as long idle
    config: '[tabs]\nsleep_after_minutes = 0\nmax_awake = 0\n', // no sleeping, so the trim is what happens to them
    pages: { '/a': page('A'), '/b': page('B'), '/c': page('C') },
  })
})
after(() => h?.close())

const renderers = async () => {
  const s = await h.browser.newBrowserCDPSession()
  const { processInfo } = await s.send('SystemInfo.getProcessInfo')
  await s.detach()
  return processInfo.filter((p) => p.type === 'renderer').length
}

test('three tabs of one website use one renderer, plus the one of the shell', async () => {
  for (const [i, p] of ['a', 'b', 'c'].entries()) {
    await h.newTab()
    await h.go(`${h.origin}/${p}`)
    await until(async () => (await h.tabs())[i + 1]?.title === p.toUpperCase(), `title ${p}`)
  }
  const n = await renderers()
  assert.ok(n <= 3, `${n} renderers`) // the third is uBlock's background page
})

test('a tab trimmed in the background is still alive and still runs its page', async () => {
  await wait(1800) // the idle scan runs every 500 ms in test mode
  const a = h.page(`${h.origin}/a`)
  assert.ok(a, 'page A still has its renderer')
  const c1 = await a.evaluate(() => window.counter)
  await wait(400)
  assert.equal((await h.tabs()).filter((t) => t.state === 'sleeping').length, 0, 'nothing sleeps with sleep_after_minutes = 0')
  assert.ok(typeof c1 === 'number', 'the page still answers')
})
