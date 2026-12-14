// Interaction polish, the short version: empty states, wrong input, find with no hit, history on the back button, one count per thing.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9431, config: '[privacy]\nvpn = false\n', pages: { '/a': '<title>A&B</title><p>Text</p>', '/b': '<title>Seite B</title><p>Text</p>' } }) })
after(() => h?.close())

const ev = (fn, arg) => h.ui.evaluate(fn, arg)

test('commands that cannot work here say so', async () => {
  await ev(() => window.gus.invoke('cmd:run', 'copy_url'))
  await until(() => ev(() => document.getElementById('toast-text').textContent === 'Das geht nur auf einer Webseite'), 'toast')
})

test('right click on back lists the history; find without a hit is marked', async () => {
  await h.go(`http://${h.origin}/a`)
  await until(async () => (await h.tabs())[0].title === 'A&B', 'first page in')
  await h.go(`http://${h.origin}/b`)
  await until(() => ev(() => !document.getElementById('btn-back').disabled), 'can go back')
  await h.ui.click('#btn-back', { button: 'right' })
  await until(() => ev(() => [...document.querySelectorAll('.ctx-item .ctx-label')].some((e) => e.textContent === 'A&B')), 'history entry, the & kept')
  await h.ui.keyboard.press('Escape')
  await h.press('Ctrl+F')
  await h.ui.fill('#find-input', 'gibtesnicht')
  await until(() => ev(() => document.getElementById('find').hasAttribute('data-none') && document.getElementById('find-next').disabled), 'no hit marked')
  await h.ui.fill('#find-input', 'Text')
  await until(() => ev(() => !document.getElementById('find').hasAttribute('data-none')), 'mark gone')
  await h.press('Escape')
})

test('wrong input stays and is marked; an empty list says what is empty', async () => {
  await h.press('Ctrl+L')
  await until(async () => (await h.screen()) === 'command', 'command bar')
  await h.ui.fill('#cmd-input', '! ')
  await until(() => ev(() => document.getElementById('cmd-list').textContent === 'Nichts zurückgestellt.'), 'empty text')
  await h.ui.keyboard.press('Escape')
  await h.press('Ctrl+,')
  await until(async () => (await h.screen()) === 'settings', 'settings')
  await ev(() => { const i = document.getElementById('mail-tpl'); i.value = 'kein link'; i.dispatchEvent(new Event('change')) })
  await until(() => ev(() => document.getElementById('mail-tpl').getAttribute('aria-invalid') === 'true'), 'marked')
  assert.equal(await ev(() => document.getElementById('mail-tpl').value), 'kein link')
  assert.deepEqual(h.errors, [])
})
