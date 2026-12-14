// Tracking parameters are stripped from what is typed and from links; a page may open a window only after a click.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

const pages = {
  '/clean': '<title>Clean</title><h1>clean</h1>',
  '/link': '<title>Link</title><a id="a" href="/clean?utm_source=x&id=7&fbclid=abc">go</a>',
  '/pop': '<title>Pop</title><button id="b" onclick="window.open(\'/clean?from=click\')">open</button><script>setTimeout(() => window.open("/clean?from=script"), 300)</script>',
}
let h
before(async () => { h = await launch({ port: 9370, pages }) })
after(() => h?.close())

const awake = () => h.browser.contexts()[0].pages().map((p) => p.url())

test('a typed address loses its tracking parameters', async () => {
  await h.go(`${h.origin}/clean?utm_source=news&id=7&gclid=zzz`)
  const page = await until(() => h.page(`${h.origin}/clean`), 'page')
  assert.equal(new URL(page.url()).search, '?id=7')
})

test('a clicked link loses its tracking parameters', async () => {
  await h.go(`${h.origin}/link`)
  const page = await until(() => h.page(`${h.origin}/link`), 'link page')
  await page.click('#a')
  await until(() => awake().some((u) => u.includes('/clean?id=7')), 'cleaned address loaded')
  assert.equal(awake().some((u) => u.includes('utm_source') || u.includes('fbclid')), false)
})

test('pop-up blocker: a window opened without a click is refused, one after a click opens', async () => {
  await h.go(`${h.origin}/pop`)
  const page = await until(() => h.page(`${h.origin}/pop`), 'pop page')
  await new Promise((r) => setTimeout(r, 900)) // the script's window.open has fired by now
  assert.equal(awake().some((u) => u.includes('from=script')), false, 'no click, no window')
  await page.click('#b')
  await until(() => awake().some((u) => u.includes('from=click')), 'click opened a window')
})
