// Motion II: dialogs, the notes drawer and list rows arrive and leave with motion; fast mode silences all of it.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until, wait } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9391 }) })
after(() => h?.close())

const anim = (sel) => h.ui.evaluate((s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).animationName : null }, sel)
const hidden = (id) => h.ui.evaluate((i) => document.getElementById(i).hidden, id)
const attr = (id, a) => h.ui.evaluate(([i, n]) => document.getElementById(i).hasAttribute(n), [id, a])

test('the site dialog drops in, then leaves with an exit before it is hidden', async () => {
  await h.go(`${h.origin}/a`)
  await h.ui.evaluate(() => document.getElementById('btn-site-info').click())
  await until(async () => !(await hidden('site-info-overlay')), 'dialog open')
  assert.match(await anim('#site-info'), /modal-(in|drop)/)
  assert.equal(await anim('#site-info-overlay'), 'fade-in')
  await h.ui.evaluate(() => document.getElementById('si-close').click())
  await until(() => attr('site-info-overlay', 'data-leaving'), 'exit runs')
  assert.equal(await hidden('site-info-overlay'), false)
  await until(() => hidden('site-info-overlay'), 'hidden after the exit')
  assert.equal(await attr('site-info-overlay', 'data-leaving'), false)
})

test('the notes drawer slides in and out', async () => {
  await h.ui.evaluate(() => document.getElementById('btn-notes').click())
  await until(async () => !(await hidden('notes-drawer')), 'drawer open')
  assert.match(await anim('#notes-drawer'), /drawer-in/)
  await h.ui.evaluate(() => document.getElementById('notes-close').click())
  await until(() => attr('notes-drawer', 'data-leaving'), 'drawer exit runs')
  await until(() => hidden('notes-drawer'), 'drawer hidden')
})

test('settings rows stand still on arrival, a removed row shrinks away first', async () => {
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'settings'))
  await until(() => h.ui.evaluate(() => !!document.querySelector('.s-main .row')), 'rows')
  assert.equal(await anim('.s-main section:not([hidden]) .row'), 'none')
  const r = await h.ui.evaluate(async () => {
    const row = document.createElement('div')
    row.className = 'lib-row'
    document.getElementById('lib-list').append(row)
    row.setAttribute('data-closing', '')
    return getComputedStyle(row).animationName
  })
  assert.equal(r, 'row-out')
})

test('fast mode silences every new animation', async () => {
  assert.equal((await h.ui.evaluate(() => window.gus.invoke('config:set', 'appearance', 'fast_mode', true))).ok, true)
  await until(() => h.ui.evaluate(() => document.documentElement.hasAttribute('data-fast')), 'fast on')
  await wait(100)
  assert.equal(await anim('.popover-card'), 'none')
  assert.equal(await anim('.s-main .row'), 'none')
  assert.equal((await h.ui.evaluate(() => window.gus.invoke('config:set', 'appearance', 'fast_mode', false))).ok, true)
})

test('no console errors', () => { assert.deepEqual(h.errors, []) })
