// "Weniger, aber besser" in the real app: pause, quiet title, intent, path, keep, stop point, held-back notifications, performance page, today.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until, wait } from './harness.mjs'

const tall = '<title>(3) Feed</title><div style="height:12000px">Feed</div>'
let h
before(async () => {
  h = await launch({
    port: 9477,
    config: '[privacy]\nvpn = false\n[focus]\nbreathe = "app.localhost"\nbreathe_seconds = 3\nnotifications = "bundled"\n',
    pages: { '/a': '<title>(12) Posteingang</title><p>Text</p><a id="l" href="/b" target="_blank">weiter</a>', '/b': '<title>Seite B</title><p>Text</p>', '/feed': tall },
  })
})
after(() => h?.close())

const at = (path) => `http://app.localhost:${h.origin.split(':')[1]}${path}`
const ev = (fn, arg) => h.ui.evaluate(fn, arg)
const page = (part) => until(() => h.page(part), `page ${part}`)
const toastText = () => ev(() => document.getElementById('toast-text').textContent)

test('a listed site pauses first; „Weiter“ opens after the breath', async () => {
  await h.go(at('/a'))
  await until(() => ev(() => !document.getElementById('breathe').hidden && document.getElementById('fail-title').textContent === 'Kurz durchatmen'), 'pause screen')
  assert.equal(await ev(() => document.getElementById('breathe-go').disabled), true)
  assert.equal(await ev(() => getComputedStyle(document.getElementById('fail-retry').parentElement).display), 'none')
  await until(() => ev(() => !document.getElementById('breathe-go').disabled), 'unlocked', 8000)
  await h.ui.click('#breathe-go')
  await until(async () => (await h.tabs())[0].title === 'Posteingang', 'page in, counter gone')
})

test('a link opened from it remembers the way; the visit needs no second pause', async () => {
  await (await page(`${h.origin.split(':')[1]}/a`)).click('#l')
  await until(async () => (await h.tabs()).some((t) => t.title === 'Seite B'), 'second tab')
  await h.press('Alt+H')
  await until(() => ev(() => [...document.querySelectorAll('.ctx-item .ctx-label')].some((e) => e.textContent === 'Posteingang' || e.textContent === '(12) Posteingang')), 'path lists the first page')
  await h.ui.keyboard.press('Escape')
})

test('Strg+D keeps the page and offers to show it again later', async () => {
  await h.press('Ctrl+D')
  await until(async () => (await toastText()) === 'Behalten', 'kept toast')
  assert.match(await ev(() => document.getElementById('toast').textContent), /Später zeigen/)
})

test('„wozu:“ gathers new tabs under one name, „fertig“ puts them away', async () => {
  await h.go('wozu: Steuer')
  await until(() => ev(() => document.querySelector('#tabs').textContent.includes('Steuer')), 'group header')
  await h.newTab()
  await h.go(at('/b'))
  await ev(() => window.gus.invoke('cmd:run', 'intent_done'))
  await until(async () => /„Steuer“ abgelegt/.test(await toastText()), 'put away')
  const snaps = await ev(() => window.gus.invoke('snap:list'))
  assert.equal(snaps[0].name, 'Steuer')
  await ev(() => window.gus.invoke('nav:go', 'wozu: Reise', false)) // Enter before the suggestions arrive
  await until(() => ev(() => document.querySelector('#tabs').textContent.includes('Reise')), 'started without a search')
  assert.ok(!(await h.tabs()).some((t) => /wozu/i.test(t.url)))
  await ev(() => window.gus.invoke('cmd:run', 'intent_done'))
})

test('a listed feed ends after some screens', async () => {
  await ev(() => window.gus.invoke('config:set', 'focus', 'breathe', ''))
  await ev(() => window.gus.invoke('config:set', 'focus', 'stop_sites', 'app.localhost'))
  await ev(() => window.gus.invoke('config:set', 'focus', 'stop_screens', 2))
  await h.newTab()
  await h.go(at('/feed'))
  const p = await page('/feed')
  await p.waitForLoadState('load')
  await wait(300)
  await p.evaluate(() => scrollTo(0, innerHeight * 3))
  await until(() => p.evaluate(() => !!document.querySelector('gus-stop')), 'stop point')
})

test('notifications are held back while bundled', async () => {
  const p = await page('/feed')
  await p.evaluate(() => { Object.defineProperty(window.Notification, 'permission', { get: () => 'granted', configurable: true }); new Notification('Neue Nachricht') })
  await until(async () => (await ev(() => window.gus.invoke('lib:list', 'today', ''))).held.some((x) => x.title === 'app.localhost: Neue Nachricht'), 'held')
})

test('Performance page lists processes, tabs can be put to sleep', async () => {
  await ev(() => window.gus.invoke('cmd:run', 'performance'))
  await until(() => ev(() => document.querySelectorAll('#perf-list .perf-row').length >= 3), 'process rows', 10000)
  const labels = await ev(() => [...document.querySelectorAll('#perf-list .perf-name b')].map((e) => e.textContent))
  assert.ok(labels.includes('Gusearch selbst'), labels.join(', '))
  assert.match(await ev(() => document.getElementById('perf-mb').textContent), /MB|GB/)
  const before = await ev(() => document.querySelectorAll('.tab[data-state="sleeping"]').length)
  await ev(() => [...document.querySelectorAll('#perf-list .perf-act button')].find((b) => b.textContent === 'Schlafen').click())
  await until(async () => (await ev(() => document.querySelectorAll('.tab[data-state="sleeping"]').length)) > before, 'one asleep')
})

test('Ruhe page shows the settings; „Heute“ lists what was kept', async () => {
  await ev(() => document.querySelector('[data-page-go="ruhe"]').click())
  await until(() => ev(() => document.getElementById('breathe-sites').offsetParent !== null), 'calm page')
  await ev(() => window.gus.invoke('cmd:run', 'today'))
  await until(() => ev(() => [...document.querySelectorAll('#lib-list .lib-day')].some((e) => e.textContent === 'Behalten')), 'today view')
  assert.deepEqual(h.errors, [])
})
