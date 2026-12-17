// New note takes typing at once, a copied list keeps its bullets, and a deleted completion stays gone.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9391 }) })
after(() => h?.close())

test('new note: type without clicking, sheet on the left, copy keeps bullets', async () => {
  await h.ui.evaluate(() => document.getElementById('btn-new-note').click()) // not in the bar by default
  await until(() => h.ui.evaluate(() => document.activeElement?.id === 'sheet-area' && document.hasFocus()), 'caret in the sheet')
  await h.ui.keyboard.type('- eins')
  await h.ui.keyboard.press('Enter')
  await h.ui.keyboard.type('zwei')
  const got = await h.ui.evaluate(() => {
    const root = document.getElementById('sheet-area')
    getSelection().selectAllChildren(root)
    const data = new DataTransfer()
    root.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true }))
    const gap = root.getBoundingClientRect().left - root.parentElement.getBoundingClientRect().left
    return { text: data.getData('text/plain'), gap }
  })
  assert.equal(got.text, '• eins\n• zwei')
  assert.ok(got.gap <= 40, `sheet starts at the left, gap ${got.gap}`)
})

test('Backspace drops the completion from the list too', async () => {
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'command'))
  await until(() => h.ui.evaluate(() => document.activeElement?.tagName === 'INPUT'), 'address field')
  await h.ui.keyboard.press('Control+a')
  await h.ui.keyboard.type('appl')
  await until(() => h.ui.evaluate(() => document.getElementById('cmd-row-0')?.textContent.includes('apple.com')), 'completion offered')
  await h.ui.keyboard.press('Backspace')
  await until(() => h.ui.evaluate(() => !document.getElementById('cmd-row-0')?.textContent.includes('apple.com')), 'first row is what was typed')
})
