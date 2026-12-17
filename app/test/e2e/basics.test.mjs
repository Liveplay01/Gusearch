// Things every browser does that Electron leaves out: window.prompt, "not asked yet" for permissions, saving into a file.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { launch, until, wait } from './harness.mjs'

const page = `<title>basics</title><body style="height:100vh"><script>
addEventListener('dragover', (e) => e.preventDefault())
addEventListener('drop', async (e) => {
  e.preventDefault()
  try {
    const h = await e.dataTransfer.items[0].getAsFileSystemHandle()
    window.before = await h.queryPermission({ mode: 'readwrite' }) // then write straight away, as after a save dialog
    const w = await h.createWritable(); await w.write('new'); await w.close(); window.wrote = 'ok'
  } catch (x) { window.wrote = x.name }
})
</script>`

test('prompt(), permission states and file saving work as in other browsers', async () => {
  // Not in the temp profile: Chromium itself keeps pages out of AppData.
  const file = fileURLToPath(new URL('../../dist/basics-drop.txt', import.meta.url))
  const h = await launch({ port: 9394, pages: { '/': page } })
  try {
    await h.go('http://' + h.origin + '/')
    const tab = await until(() => h.page(h.origin), 'tab')
    await until(() => tab.evaluate(() => document.title === 'basics'), 'page loaded')
    const dialog = () => h.browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().startsWith('data:text/html'))
    const ask = () => tab.evaluate(() => { window.answer = undefined; setTimeout(() => { window.answer = prompt('Dein <Name>?', 'Vorgabe') }) })
    const answer = () => until(() => tab.evaluate(() => window.answer !== undefined && { v: window.answer }), 'answer')

    await ask()
    const first = await until(dialog, 'prompt window')
    await until(() => first.evaluate(() => document.querySelector('.msg').textContent === 'Dein <Name>?'), 'message shown as text')
    await first.fill('input', 'Gustaff')
    await first.evaluate(() => setTimeout(() => document.querySelector('button').click()))
    assert.equal((await answer()).v, 'Gustaff')
    await until(() => !dialog(), 'prompt window closed')

    await ask()
    const second = await until(dialog, 'second prompt window')
    await until(() => second.evaluate(() => !!document.querySelector('a')), 'cancel link')
    await second.evaluate(() => setTimeout(() => document.querySelector('a').click()))
    assert.equal((await answer()).v, null)

    for (const name of ['geolocation', 'camera', 'microphone', 'notifications']) {
      assert.equal(await tab.evaluate((n) => navigator.permissions.query({ name: n }).then((s) => s.state), name), 'prompt', name)
    }

    writeFileSync(file, 'old')
    const cdp = await tab.context().newCDPSession(tab)
    const data = { items: [], files: [file], dragOperationsMask: 1 }
    for (const type of ['dragEnter', 'dragOver', 'drop']) await cdp.send('Input.dispatchDragEvent', { type, x: 100, y: 100, data })
    await until(() => h.ui.evaluate(() => !document.getElementById('perm').hidden), 'write question')
    assert.match(await h.ui.textContent('#perm-text'), /Dateien/)
    assert.equal(readFileSync(file, 'utf8'), 'old', 'nothing is written before the answer')
    await wait(600)
    await h.ui.click('#perm-allow')
    assert.equal(await until(() => tab.evaluate(() => window.wrote), 'write'), 'ok')
    assert.equal(readFileSync(file, 'utf8'), 'new')
    assert.equal(await tab.evaluate(() => window.before), 'prompt')
  } finally { rmSync(file, { force: true }); await h.close() }
})
