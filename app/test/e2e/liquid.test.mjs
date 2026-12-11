// Liquid motion: on by default, off with its own setting and with fast mode; scheme change spreads as a circle; markers stretch.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until, wait } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9377 }) })
after(() => h?.close())

const set = (k, v) => h.ui.evaluate(([a, b]) => window.gus.invoke('config:set', 'appearance', a, b), [k, v])
const has = (attr) => h.ui.evaluate((a) => document.documentElement.hasAttribute(a), attr)
const dataset = (k) => h.ui.evaluate((a) => document.documentElement.dataset[a], k)
const reveal = () => h.ui.evaluate(() => document.documentElement.classList.contains('vt-reveal'))

test('liquid is on by default and has a switch under the fast mode', async () => {
  assert.equal(await has('data-liquid'), true)
  const order = await h.ui.evaluate(() => [...document.querySelectorAll('[data-set="appearance.fast_mode"], [data-set="appearance.liquid"]')].map((e) => e.dataset.set))
  assert.deepEqual(order, ['appearance.fast_mode', 'appearance.liquid'])
})

test('the switch turns it off, fast mode overrides it', async () => {
  assert.equal((await set('liquid', false)).ok, true)
  await until(async () => !(await has('data-liquid')), 'liquid off')
  assert.equal((await set('liquid', true)).ok, true)
  await until(() => has('data-liquid'), 'liquid on')
  assert.equal((await set('fast_mode', true)).ok, true)
  await until(async () => !(await has('data-liquid')), 'fast mode wins')
  assert.equal((await set('fast_mode', false)).ok, true)
  await until(() => has('data-liquid'), 'back on')
})

test('a new scheme spreads as a circle, and plainly when liquid is off', async () => {
  assert.equal((await set('liquid', true)).ok, true)
  assert.equal((await h.ui.evaluate(() => window.gus.invoke('config:set', 'appearance', 'theme', 'light'))).ok, true)
  await until(async () => (await dataset('theme')) === 'light', 'light')
  await wait(900)
  assert.equal((await h.ui.evaluate(() => window.gus.invoke('config:set', 'appearance', 'theme', 'dark'))).ok, true)
  await until(reveal, 'circle runs')
  await until(async () => (await dataset('theme')) === 'dark', 'dark')
  await until(async () => !(await reveal()), 'circle done', 4000)
  assert.equal((await set('liquid', false)).ok, true)
  await until(async () => !(await has('data-liquid')), 'liquid off')
  assert.equal((await h.ui.evaluate(() => window.gus.invoke('config:set', 'appearance', 'theme', 'light'))).ok, true)
  await until(async () => (await dataset('theme')) === 'light', 'light again')
  assert.equal(await reveal(), false, 'no circle without liquid')
  assert.equal((await set('liquid', true)).ok, true)
})

test('ink carries the interface: an enabled switch is not the accent', async () => {
  const c = await h.ui.evaluate(() => {
    const sw = document.querySelector('.switch[aria-checked="true"]')
    const probe = Object.assign(document.createElement('i'), { style: 'color: var(--accent)' })
    document.body.append(probe)
    const accent = getComputedStyle(probe).color
    probe.remove()
    return { accent, swBg: sw ? getComputedStyle(sw).backgroundColor : null }
  })
  if (c.swBg) assert.notEqual(c.swBg, c.accent)
})

test('the space marker stretches while it moves and is a crisp pill at rest', async () => {
  await h.ui.evaluate(() => window.gus.invoke('space:add', 'Code'))
  await until(() => h.ui.evaluate(() => document.querySelectorAll('#spaces button').length === 2), 'two spaces')
  await wait(300)
  await h.ui.evaluate(() => document.querySelector('#spaces button').click())
  await until(() => h.ui.evaluate(() => document.querySelector('#spaces .mark').hasAttribute('data-flow')), 'flowing')
  await until(() => h.ui.evaluate(() => !document.querySelector('#spaces .mark').hasAttribute('data-flow')), 'settled', 3000)
  assert.deepEqual(h.errors, [])
})
