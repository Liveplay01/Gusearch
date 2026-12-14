// With Claude for Chrome a note tab is a page of its own (main/notepage.ts), so the extension can read and write it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

test('a note tab is a real page that saves, and gets the notebook but not the shell', async () => {
  const h = await launch({ port: 9478, env: { GUS_TEST_NOTEPAGE: '1' } })
  const stored = () => readFileSync(join(h.profile, 'notes.json'), 'utf8')
  try {
    await h.ui.evaluate(() => window.gus.invoke('notes:new'))
    const note = await until(() => h.page('notes.gusearch.invalid'), 'note page')
    const area = note.locator('#sheet-area[contenteditable="true"], #sheet-area [contenteditable="true"]').first()
    await area.click()
    await note.keyboard.type('Einkauf für morgen')
    await until(() => /Einkauf für morgen/.test(stored()), 'typed text saved')
    await until(async () => (await note.locator('#nb-list').textContent()).includes('Einkauf'), 'listed in the notebook')

    assert.match(await note.evaluate(() => window.gus.invoke('config:set', 'appearance', 'ui_scale', 150).catch((e) => e.message)), /not allowed/)
    assert.match(await note.evaluate(() => window.gus.invoke('nav:go', 'gusearch://settings', true).catch((e) => e.message)), /forbidden/)
    assert.ok(await note.evaluate(() => [...document.fonts].length > 0 && document.documentElement.dataset.theme), 'styled')

    // another tab in front, then back: the same page, the same text
    await h.newTab()
    await h.ui.locator('.tab:not([data-closing])', { hasText: 'Einkauf' }).click()
    assert.match(await area.textContent(), /Einkauf für morgen/)
    await note.screenshot({ path: process.env.GUS_SHOT ?? join(h.profile, 'note.png') })
    assert.deepEqual(h.errors, [])
  } finally {
    await h.close()
  }
})
