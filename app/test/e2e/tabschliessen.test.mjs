// Closing background tabs keeps the tab in front; a link that comes to the front ends full screen.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { launch, until, wait } from './harness.mjs'

const stub = { 'extensions/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/1.0_0/manifest.json': JSON.stringify({ manifest_version: 3, name: 'Attrappe', version: '1.0' }) }
const pages = {
  '/a': '<title>A</title>a', '/b': '<title>B</title>b', '/neu': '<title>Neu</title>neu', '/aussen': '<title>Aussen</title>x',
  '/film': '<title>Film</title><button onclick="document.documentElement.requestFullscreen()">voll</button><a href="/neu" target="_blank">link</a>',
}

test('closing a sleeping background tab does not switch to it (with an extension installed)', async () => {
  const h = await launch({ port: 9481, files: stub, pages })
  try {
    for (const p of ['/a', '/b']) { await h.go(`http://${h.origin}${p}`); await until(async () => (await h.tabs()).some((t) => t.title === p.slice(1).toUpperCase()), p); await h.newTab() }
    const rows = () => h.ui.evaluate(() => [...document.querySelectorAll('.tab:not([data-closing])')].map((e) => ({ id: Number(e.dataset.id), title: e.querySelector('.title').textContent, selected: e.getAttribute('aria-selected') === 'true' })))
    for (const r of await rows()) if (!r.selected) await h.ui.evaluate((id) => window.gus.invoke('perf:sleep', id), r.id)
    await wait(600) // the pages' processes are gone
    const front = (await rows()).find((r) => r.selected).id
    for (const title of ['A', 'B']) {
      const row = h.ui.locator('.tab:not([data-closing])').filter({ has: h.ui.locator('.title', { hasText: new RegExp(`^${title}$`) }) })
      await row.hover()
      await row.locator('.close').click()
      await until(async () => !(await rows()).some((r) => r.title === title), 'closed ' + title)
      await wait(300)
      assert.equal((await rows()).find((r) => r.selected)?.id, front, `closing ${title} kept the tab in front`)
    }
  } finally {
    await h.close()
  }
})

test('a link that comes to the front ends full screen', async () => {
  const env = { GUS_TEST_LOCK: '1' }
  const h = await launch({ port: 9482, pages, env })
  const full = () => h.ui.evaluate(() => document.body.hasAttribute('data-fullscreen'))
  try {
    await h.go(`http://${h.origin}/film`)
    const film = await until(() => h.page('/film'), 'film')
    const openLink = async (how) => {
      await until(full, how + ': in full screen')
      await wait(500) // Windows finishes the switch
      await film.click('a')
      await until(async () => (await h.tabs()).some((t) => t.selected && t.title === 'Neu'), how + ': link open')
      await until(async () => !(await full()), how + ': full screen ended')
    }
    const backToFilm = async () => {
      await h.ui.evaluate(() => window.gus.invoke('test:key', 'Ctrl+W'))
      await until(async () => (await h.tabs()).some((t) => t.selected && t.title === 'Film'), 'back on the film')
    }

    await film.click('button') // a video's full screen
    await openLink('video')
    await backToFilm()
    // A hidden page finishes leaving full screen with its next frame, so this is checked once it is back.
    await until(() => film.evaluate(() => !document.fullscreenElement), 'the page left its full screen too')
    assert.equal(await full(), false, 'and it stays out')

    await h.press('F11')
    await openLink('F11')
    await backToFilm()

    await h.press('F11') // a link from another program
    await until(full, 'outside: in full screen')
    await wait(500)
    const electron = createRequire(import.meta.url)('electron')
    spawn(electron, ['.', `http://${h.origin}/aussen`], { cwd: new URL('../../', import.meta.url), env: { ...process.env, ...env, GUS_USER_DATA: h.profile, GUS_TEST_PORT: '9482' }, stdio: 'ignore' })
    await until(async () => (await h.tabs()).some((t) => t.selected && t.title === 'Aussen'), 'outside: link open', 20000)
    await until(async () => !(await full()), 'outside: full screen ended')
  } finally {
    await h.close()
  }
})
