// E2E tests for power-user & niche all-in-one browser features.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

const long = 'Dies ist ein langer Artikel über Browser-Architektur und produktive Werkzeuge. '.repeat(6)
const pages = {
  '/page-a': `<title>Startseite A</title><article><h1>Thema Alpha</h1><p>${long}</p><p>Das geheime Stichwort lautet Sternenstaub.</p></article>`,
  '/page-b': '<title>Seite B</title><h1>Seite B</h1><p>Einfacher Inhalt</p>',
}

let h
before(async () => { h = await launch({ port: 9355, pages, env: { GUS_PHONE_HOST: '127.0.0.1' } }) }) // loopback: no firewall prompt
after(() => h?.close())

test('command bar calculator and color converter show offline results', async () => {
  await h.press('Ctrl+L')
  await until(async () => (await h.screen()) === 'command', 'command open')
  await h.ui.fill('#cmd-input', '24 * 15')
  await until(() => h.ui.evaluate(() => document.querySelector('.cmd-row .t')?.textContent === '360'), 'calc 360')
  await h.ui.fill('#cmd-input', '#E8651A')
  await until(() => h.ui.evaluate(() => document.querySelector('.cmd-row .t')?.textContent === 'rgb(232, 101, 26)' && !!document.querySelector('.cmd-row .swatch-dot')), 'color rgb + swatch')
  await h.ui.keyboard.press('Escape')
  await until(async () => (await h.screen()) === 'browse', 'closed')
})

test('full-text tab search finds tab by body content and tab rename updates sidebar', async () => {
  await h.go(`${h.origin}/page-a`)
  await until(async () => (await h.tabs())[0]?.title === 'Startseite A', 'page A loaded')
  await h.press('Ctrl+T'); await h.ui.keyboard.press('Escape')
  await h.go(`${h.origin}/page-b`)
  await until(async () => (await h.tabs()).some((t) => t.title === 'Seite B'), 'page B loaded')

  // Full-text search for "Sternenstaub" (not in title or URL)
  await h.press('Ctrl+L')
  await until(async () => (await h.screen()) === 'command', 'command open')
  await h.ui.fill('#cmd-input', '? Sternenstaub')
  await until(() => h.ui.evaluate(() => document.querySelector('.cmd-row .t')?.textContent === 'Startseite A' && /Sternenstaub/.test(document.querySelector('.cmd-row .u')?.textContent ?? '')), 'full-text match with snippet')
  await h.ui.keyboard.press('Escape')
  await until(async () => (await h.screen()) === 'browse', 'closed')

  // Rename active tab via IPC
  const activeId = await h.ui.evaluate(() => Number(document.querySelector('.tab[aria-selected="true"]')?.dataset.id))
  await h.ui.evaluate((id) => window.gus.invoke('tab:rename', id, 'Mein Arbeits-Tab'), activeId)
  await until(async () => (await h.tabs()).some((t) => t.title === 'Mein Arbeits-Tab'), 'custom title rendered')
})

test('reader mode pro displays toolbar controls and reading time', async () => {
  await h.press('Ctrl+L')
  await until(async () => (await h.screen()) === 'command', 'command open')
  await h.ui.fill('#cmd-input', '? Sternenstaub')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('.cmd-row').length > 0), 'tab hit')
  await h.ui.keyboard.press('Enter')
  await until(async () => (await h.screen()) === 'browse', 'switched to page A')

  await h.press('Ctrl+L')
  await until(async () => (await h.screen()) === 'command', 'command open')
  await h.ui.fill('#cmd-input', '>lesemodus')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('.cmd-row').length > 0), 'reader cmd')
  await h.ui.keyboard.press('Enter')
  await until(async () => (await h.screen()) === 'browse', 'closed')

  const page = await until(() => h.page(`${h.origin}/page-a`), 'page A')
  await until(() => page.evaluate(() => !!document.querySelector('#gus-reader .gus-rbar')), 'reader pro toolbar')
  assert.match(await page.evaluate(() => document.querySelector('#gus-reader .gus-rbar .meta')?.textContent ?? ''), /Min\. Lesezeit/)
})

test('qr code modal, site info inspector, and notes drawer work', async () => {
  await h.ui.click('#btn-site-info')
  await until(() => h.ui.evaluate(() => !document.getElementById('site-info-overlay').hidden), 'site info open')
  assert.ok(await h.ui.evaluate(() => /127\.0\.0\.1/.test(document.getElementById('si-host')?.textContent ?? '')))
  assert.match(await h.ui.locator('#site-info').innerText(), /einzelne Filterregel/)
  assert.ok(await h.ui.locator('#si-hide').isVisible())
  assert.equal(await h.ui.locator('#si-blocker').getAttribute('aria-label'), 'Tracker und Werbung auf dieser Website blockieren')
  await h.ui.selectOption('#si-zoom', '125')
  await until(() => {
    try { return /127\.0\.0\.1/.test(readFileSync(join(h.profile, 'sitezoom.json'), 'utf8')) } catch { return false }
  }, 'site zoom saved')
  await h.ui.click('#si-awake')
  await until(() => {
    try { return /127\.0\.0\.1/.test(readFileSync(join(h.profile, 'awake.json'), 'utf8')) } catch { return false }
  }, 'site sleep exception saved')
  await h.ui.click('#si-history')
  await until(() => {
    try { return /127\.0\.0\.1/.test(readFileSync(join(h.profile, 'nohistory.json'), 'utf8')) } catch { return false }
  }, 'site history exception saved')
  assert.equal(await h.ui.locator('#si-history').getAttribute('aria-checked'), 'false')
  await h.ui.click('#si-qr')
  await until(() => h.ui.evaluate(() => !document.getElementById('qr-overlay').hidden && !!document.querySelector('#qr-box svg')), 'qr svg rendered')
  await h.ui.click('#qr-close')
  await until(() => h.ui.evaluate(() => document.getElementById('qr-overlay').hidden), 'qr closed')

  await h.ui.evaluate(() => document.getElementById('btn-notes').click()) // not in the bar by default
  await until(() => h.ui.evaluate(() => !document.getElementById('notes-drawer').hidden), 'notes drawer open')
  await h.ui.fill('#notes-page', 'Wichtige Erkenntnis')
  await until(() => {
    try { return /Wichtige Erkenntnis/.test(readFileSync(join(h.profile, 'notes.json'), 'utf8')) } catch { return false }
  }, 'notes saved to disk')
  await h.ui.click('#notes-close')
})

test('split view shows draggable handle and session snapshot saves tabs', async () => {
  await h.press('Ctrl+L')
  await h.ui.fill('#cmd-input', '>geteilte')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('.cmd-row').length > 0), 'split cmd')
  await h.ui.keyboard.press('Enter')
  await until(() => h.ui.evaluate(() => !document.getElementById('split-handle').hidden), 'split handle visible')
  await h.press('Ctrl+L')
  await h.ui.fill('#cmd-input', '>geteilte')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('.cmd-row').length > 0), 'split cmd off')
  await h.ui.keyboard.press('Enter')

  const snaps = await h.ui.evaluate(() => window.gus.invoke('snap:save', 'Test-Sitzung'))
  assert.ok(Array.isArray(snaps) && snaps[0]?.name === 'Test-Sitzung' && snaps[0]?.tabs.length >= 2)
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'settings'))
  await h.ui.click('[data-page-go="daten"]')
  await h.ui.click('#lib-kind [data-v="snapshot"]')
  await until(() => h.ui.evaluate(() => !document.getElementById('snap-hint').hidden && document.querySelector('#lib-list .lib-open b')?.textContent === 'Test-Sitzung'), 'session preview is available in the archive')
  assert.match(await h.ui.locator('#lib-list').innerText(), /Tabs/)
  assert.deepEqual(h.errors, [])
})

test('connect a phone: QR dialog, page lists tabs without private ones, a sent link arrives', async () => {
  await h.ui.evaluate(() => window.gus.invoke('tab:new-private'))
  const priv = await until(() => h.browser.contexts()[0].pages().find((p) => p !== h.ui && p.url().endsWith('/ui/index.html')), 'private window')
  await until(() => priv.evaluate(() => !!document.querySelector('.priv-note')), 'marked as private')
  await priv.evaluate((url) => window.gus.invoke('nav:go', url, true), `http://${h.origin}/page-b?geheim`)
  await until(() => h.page('?geheim'), 'private tab loaded')

  await priv.evaluate(() => window.gus.invoke('cmd:run', 'phone')) // asked in the private window: the list is still the normal one
  await until(() => priv.evaluate(() => !document.getElementById('qr-overlay').hidden && !document.getElementById('qr-phone').hidden), 'phone dialog')
  const url = await priv.evaluate(() => document.getElementById('qr-url').textContent)
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/[\w-]{22}$/)

  const page = await (await fetch(url)).text()
  assert.match(page, /Mein Arbeits-Tab/) // the renamed tab under its own name
  assert.doesNotMatch(page, /geheim/) // the private tab stays on the PC

  const before = (await h.tabs()).length
  const res = await fetch(url, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ url: `http://${h.origin}/page-b` }) })
  assert.equal(res.status, 303)
  await until(async () => (await h.tabs()).length === before + 1, 'tab from phone')

  await priv.click('#qr-stop')
  await until(() => fetch(url).then(() => false, () => true), 'server stopped')
  await priv.evaluate(() => window.gus.invoke('win:close')).catch(() => {}) // the next tests work in the normal window
})
