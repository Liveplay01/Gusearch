// Reaction budget: the things a person does all day must answer fast. Median of several runs, generous limits for a shared machine.
// If one of these fails, something got slower in a way a person would feel (a hundred milliseconds is where "instant" ends).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

let h
const page = (t) => `<title>${t}</title><h1>${t}</h1>`
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
before(async () => { h = await launch({ port: 9372, pages: { '/a': page('A'), '/b': page('B') } }) })
after(() => h?.close())

test('the command bar opens within 250 ms', async () => {
  const runs = []
  for (let i = 0; i < 5; i++) {
    runs.push(await h.ui.evaluate(async () => {
      const t0 = performance.now()
      await window.gus.invoke('test:key', 'Ctrl+L')
      while (document.body.dataset.screen !== 'command') await new Promise((r) => requestAnimationFrame(r))
      const dt = performance.now() - t0
      await window.gus.invoke('test:key', 'Escape')
      while (document.body.dataset.screen === 'command') await new Promise((r) => requestAnimationFrame(r))
      return dt
    }))
  }
  console.log('command bar open (ms):', runs.map((x) => Math.round(x)).join(' '))
  assert.ok(median(runs) < 250, `median ${median(runs)} ms`)
})

test('switching between two loaded tabs takes under 250 ms', async () => {
  await h.go(`${h.origin}/a`)
  await h.newTab()
  await h.go(`${h.origin}/b`)
  await until(async () => (await h.tabs())[1]?.title === 'B', 'title B')
  const runs = []
  for (let i = 0; i < 6; i++) {
    runs.push(await h.ui.evaluate(async (n) => {
      const tabs = [...document.querySelectorAll('.tab:not([data-closing])')]
      const t0 = performance.now()
      tabs[n].click()
      while (tabs[n].getAttribute('aria-selected') !== 'true') await new Promise((r) => requestAnimationFrame(r))
      return performance.now() - t0
    }, i % 2))
  }
  console.log('tab switch (ms):', runs.map((x) => Math.round(x)).join(' '))
  assert.ok(median(runs) < 250, `median ${median(runs)} ms`)
})
