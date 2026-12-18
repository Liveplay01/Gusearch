// Interaction polish: dialogs keep focus, keyboard reach, copy and error feedback, destructive buttons ask once.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until, wait } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9395, config: '[privacy]\nvpn = false\n', pages: { '/a': '<title>Seite A</title><h1>A</h1>', '/b': '<title>Seite B</title><h1>B</h1>', '/c': '<title>Seite C</title><h1>C</h1>' } }) })
after(() => h?.close())

const ev = (fn, arg) => h.ui.evaluate(fn, arg)
const titles = async () => (await h.tabs()).map((t) => t.title)
const activeId = () => ev(() => document.activeElement?.id || document.activeElement?.className || document.activeElement?.tagName)

test('Enter in the command bar goes to what is typed, even before the suggestions of the last keystroke arrive', async () => {
  await h.press('Ctrl+L')
  await until(async () => (await h.screen()) === 'command', 'command bar')
  await ev((url) => {
    const i = document.getElementById('cmd-input')
    i.value = url
    i.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })) // asks for suggestions, answer still on its way
    i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }))
  }, `${h.origin}/a`)
  await wait(80)
  assert.equal(await h.screen(), 'command', 'Enter used to commit an IME composition must not navigate')
  await ev(() => {
    document.getElementById('cmd-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  })
  await until(async () => (await titles())[0] === 'Seite A', 'typed address opened')
})

test('Shift+Delete forgets the picked history row; PageDown moves the pick', async () => {
  await h.go(`${h.origin}/b`)
  await h.press('Ctrl+L')
  await until(async () => (await h.screen()) === 'command', 'command bar')
  await h.ui.fill('#cmd-input', '127.0.0.1')
  await until(() => ev(() => document.querySelectorAll('.cmd-row').length >= 3), 'rows')
  const n = await ev(() => document.querySelectorAll('.cmd-row').length)
  await h.ui.keyboard.press('PageDown')
  const at = await ev(() => [...document.querySelectorAll('.cmd-row')].findIndex((r) => r.getAttribute('aria-selected') === 'true'))
  assert.ok(at > 0, 'PageDown moved the pick down')
  assert.equal(await ev(() => document.getElementById('cmd-status').textContent.length > 0), true, 'row count is announced')
  // pick a history row and forget it
  const hist = await ev(() => [...document.querySelectorAll('.cmd-row')].findIndex((r) => r.querySelector('.cmd-x')))
  if (hist >= 0) {
    for (let i = 0; i < 12; i++) {
      if (await ev((k) => document.querySelectorAll('.cmd-row')[k]?.getAttribute('aria-selected') === 'true', hist)) break
      await h.ui.keyboard.press(i < 6 ? 'ArrowDown' : 'ArrowUp')
    }
    await h.ui.keyboard.press('Shift+Delete')
    await until(() => ev((m) => document.querySelectorAll('.cmd-row').length < m, n), 'history row gone')
  }
  await h.ui.keyboard.press('Escape')
  await until(async () => (await h.screen()) === 'browse', 'closed')
})

test('a dialog takes focus, keeps Tab inside, and gives focus back on Escape', async () => {
  await h.ui.focus('#btn-site-info')
  await h.ui.click('#btn-site-info')
  await until(() => ev(() => !document.getElementById('site-info-overlay').hidden), 'site info open')
  await until(() => ev(() => document.getElementById('site-info').contains(document.activeElement)), 'focus inside the dialog')
  for (let i = 0; i < 20; i++) await h.ui.keyboard.press('Tab')
  assert.equal(await ev(() => document.getElementById('site-info').contains(document.activeElement)), true, 'Tab stays in the dialog')
  for (let i = 0; i < 20; i++) await h.ui.keyboard.press('Shift+Tab')
  assert.equal(await ev(() => document.getElementById('site-info').contains(document.activeElement)), true, 'Shift+Tab stays in the dialog')
  await h.ui.keyboard.press('Escape')
  await until(() => ev(() => document.getElementById('site-info-overlay').hidden), 'closed')
  await until(async () => (await activeId()) === 'btn-site-info', 'focus is back on the opener')
})

test('"Daten löschen" and the history button ask once, and take the question back on blur', async () => {
  await h.ui.click('#btn-site-info')
  await until(() => ev(() => !document.getElementById('site-info-overlay').hidden), 'site info open')
  const label = await ev(() => document.getElementById('si-clear').innerHTML)
  await h.ui.click('#si-clear')
  assert.equal(await ev(() => document.getElementById('si-clear').textContent), 'Wirklich löschen?')
  assert.equal(await ev(() => document.getElementById('site-info-overlay').hidden), false, 'nothing was cleared or closed')
  await h.ui.focus('#si-close')
  assert.equal(await ev(() => document.getElementById('si-clear').innerHTML), label, 'icon and label are back')
  await h.ui.keyboard.press('Escape')
  await h.ui.click('#btn-settings')
  await h.ui.click('[data-page-go="datenschutz"]')
  await h.ui.click('#hist-clear')
  assert.equal(await ev(() => document.getElementById('hist-clear').textContent), 'Wirklich löschen?')
  await h.ui.click('#hist-clear') // second click acts
  await until(() => ev(async () => (await window.gus.invoke('lib:list', 'history', '')).length === 0), 'history cleared after the second click')
})

test('the words of a switch flip it; Escape in an empty search leaves the field first; Enter adds a space', async () => {
  const sw = '[data-set="privacy.https_upgrade"]'
  const before = await ev((s) => document.querySelector(s).getAttribute('aria-checked'), sw)
  await h.ui.click(`.row:has(${sw}) .lbl b >> visible=true`)
  await until(() => ev(([s, b]) => document.querySelector(s).getAttribute('aria-checked') !== b, [sw, before]), 'label click flipped the switch')
  await h.ui.click(`${sw} >> visible=true`) // put it back
  await h.ui.click('#s-search')
  await h.ui.keyboard.press('Escape')
  assert.equal(await h.screen(), 'settings', 'first Escape only leaves the search field')
  assert.notEqual(await activeId(), 's-search')
  await h.ui.click('[data-page-go="tabs"]')
  const spaces = () => ev(() => document.querySelectorAll('#space-list input[aria-label^="Name von"]').length) // each space also has a search-engine field
  const n = await spaces()
  await h.ui.click('#space-add') // empty: focus goes to the field, nothing is added
  assert.equal(await activeId(), 'space-new')
  await h.ui.fill('#space-new', 'Testraum')
  await h.ui.keyboard.press('Enter')
  await until(async () => (await spaces()) === n + 1, 'Enter added the space')
  await ev(() => [...document.querySelectorAll('#space-list .row')].find((r) => r.querySelector('input.field')?.value === 'Testraum')?.querySelector('button:last-of-type')?.click()) // tidy up: Entfernen
  await until(async () => (await spaces()) === n, 'space removed again')
  await ev(() => window.gus.invoke('screen:set', 'browse'))
  await until(async () => (await h.screen()) === 'browse', 'back to browse')
})

test('tabs: Home/End, Alt+arrow moves with focus kept, a dragged-in link opens a tab, double click opens one, active tab scrolls into view', async () => {
  const keep = await ev(() => { const ids = [...document.querySelectorAll('.tab:not([data-closing])')].map((e) => Number(e.dataset.id)); ids.slice(1).forEach((i) => window.gus.invoke('tab:close', i)); return ids[0] })
  await until(async () => (await h.tabs()).length === 1, 'one tab left')
  await h.go(`${h.origin}/a`)
  await h.press('Ctrl+T'); await h.go(`${h.origin}/b`)
  await h.press('Ctrl+T'); await h.go(`${h.origin}/c`)
  await until(async () => (await titles()).slice(-3).join() === 'Seite A,Seite B,Seite C', 'three tabs')
  await ev(() => [...document.querySelectorAll('.tab')].find((t) => t.querySelector('.title').textContent === 'Seite A').focus())
  await h.ui.keyboard.press('Home')
  assert.equal(await ev(() => document.activeElement === document.querySelector('.tab')), true, 'Home reaches the first tab')
  await ev(() => [...document.querySelectorAll('.tab')].find((t) => t.querySelector('.title').textContent === 'Seite A').focus())
  await h.ui.keyboard.press('Alt+ArrowDown')
  await until(async () => (await titles()).slice(-3).join() === 'Seite B,Seite A,Seite C', 'first tab moved down')
  await until(() => ev(() => document.activeElement?.querySelector?.('.title')?.textContent === 'Seite A'), 'the moved tab keeps focus')
  await h.ui.keyboard.press('Alt+ArrowUp')
  await until(async () => (await titles()).slice(-3).join() === 'Seite A,Seite B,Seite C', 'moved back')
  await until(() => ev(() => document.activeElement?.querySelector?.('.title')?.textContent === 'Seite A'), 'focus followed the tab back')
  await h.ui.keyboard.press('End')
  assert.equal(await ev(() => document.activeElement?.classList.contains('tab')), true)

  const count = async () => (await h.tabs()).length
  const n = await count()
  await ev(() => { // a link dropped on the list
    const dt = new DataTransfer(); dt.setData('text/uri-list', 'http://127.0.0.1:1/dropped')
    const list = document.getElementById('tabs')
    list.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }))
    window.__over = list.hasAttribute('data-over')
    list.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
  })
  assert.equal(await ev(() => window.__over), true, 'the list shows that it takes the link')
  await until(async () => (await count()) === n + 1, 'dropped link opened a new tab')
  await until(() => ev(() => !document.getElementById('tabs').hasAttribute('data-over')), 'highlight gone')

  const box = await ev(() => { const r = document.getElementById('tabs').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
  await h.ui.mouse.dblclick(box.x + box.w / 2, box.y + box.h - 6)
  await until(async () => (await h.screen()) === 'command', 'double click on the empty list is "New tab": the bar opens') // same as the button: a tab appears with the first address
  await h.ui.keyboard.press('Escape')
  await until(async () => (await h.screen()) === 'browse', 'closed again')

  for (let i = 0; i < 18; i++) await ev(() => window.gus.invoke('test:blank-tab'))
  await until(async () => (await count()) >= 22, 'many tabs')
  const ids = await ev(() => [...document.querySelectorAll('.tab:not([data-closing])')].map((e) => Number(e.dataset.id)))
  const visible = (id) => ev((i) => { const t = document.querySelector(`.tab[data-id="${i}"]`).getBoundingClientRect(); const l = document.getElementById('tabs').getBoundingClientRect(); return t.top >= l.top - 1 && t.bottom <= l.bottom + 1 }, id)
  await ev((i) => window.gus.invoke('tab:activate', i), ids[0])
  await until(() => visible(ids[0]), 'first tab in view')
  await ev((i) => window.gus.invoke('tab:activate', i), ids[ids.length - 3])
  await until(() => visible(ids[ids.length - 3]), 'activated tab scrolled into view')
})

test('the tab overview: empty state, Enter opens the first hit, arrows move, Close all asks once', async () => {
  await h.ui.keyboard.press('Control+Shift+A')
  await until(() => ev(() => !document.getElementById('tab-overlay').hidden), 'overview open')
  assert.equal(await activeId(), 'tab-overlay-input')
  await h.ui.fill('#tab-overlay-input', 'zzzzzz-gibt-es-nicht')
  await until(() => ev(() => document.querySelector('#tab-overlay-list .lib-empty')?.textContent.startsWith('Kein Tab gefunden')), 'empty state')
  await h.ui.fill('#tab-overlay-input', 'Seite C')
  await until(() => ev(() => document.querySelectorAll('.tab-grid-row').length === 1), 'filtered')
  await h.ui.keyboard.press('ArrowDown')
  assert.equal(await ev(() => document.activeElement?.classList.contains('tab-grid-row')), true, 'ArrowDown reaches the list')
  await h.ui.keyboard.press('ArrowUp')
  assert.equal(await activeId(), 'tab-overlay-input', 'ArrowUp from the first row returns to the field')
  await h.ui.keyboard.press('Enter')
  await until(() => ev(() => document.getElementById('tab-overlay').hidden), 'Enter opened the first hit and closed the overview')
  await until(async () => (await h.tabs()).find((t) => t.selected)?.title === 'Seite C', 'Seite C is active')

  await h.ui.keyboard.press('Control+Shift+A')
  await until(() => ev(() => !document.getElementById('tab-overlay').hidden), 'overview open again')
  const before = await ev(() => document.querySelectorAll('.tab-grid-row').length)
  await ev(() => document.querySelector('.tab-grid-row .close').click()) // closing from the overview updates the list
  await until(() => ev((n) => document.querySelectorAll('.tab-grid-row').length === n - 1, before), 'row left the list')
  await h.ui.click('#tab-overlay-close-all')
  assert.equal(await ev(() => document.getElementById('tab-overlay-close-all').textContent), 'Wirklich alle schließen?')
  assert.equal(await ev(() => document.querySelectorAll('.tab-grid-row').length), before - 1, 'the first click closed nothing')
  await h.ui.click('#tab-overlay-close-all')
  await until(async () => (await h.tabs()).length === 0, 'second click closed them')
})

test('failed load: the retry button answers at once; offline and online say so; the toast waits while it is hovered', async () => {
  await ev(() => window.gus.invoke('test:blank-tab'))
  await until(async () => (await h.tabs()).length === 1, 'one tab')
  await h.go('http://127.0.0.1:59999/nope')
  await until(() => ev(() => !document.getElementById('fail').hidden), 'error panel')
  // read in the same moment as the click: a refused port fails again within a few dozen milliseconds
  assert.equal(await ev(() => { const b = document.getElementById('fail-retry'); b.click(); return b.textContent }), 'Lädt …')
  await until(() => ev(() => document.getElementById('fail-retry').textContent === 'Erneut versuchen'), 'button back')
  await ev(() => window.dispatchEvent(new Event('offline')))
  assert.match(await ev(() => document.getElementById('toast-text').textContent), /Netzwerk meldet offline/)
  assert.equal(await ev(() => document.getElementById('toast').getAttribute('role')), 'status')
  await ev(() => window.dispatchEvent(new Event('online')))
  assert.equal(await ev(() => document.getElementById('toast-text').textContent), 'Netzwerk meldet wieder Verbindung')
  await ev(() => window.gus.invoke('clipboard:copy', 'x'))
  await until(() => ev(() => document.getElementById('toast-text').textContent === 'Kopiert'), 'toast')
  const r = await ev(() => { const b = document.getElementById('toast').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } })
  await h.ui.mouse.move(r.x, r.y)
  await wait(11000) // longer than the 10 s a finished toast stays
  assert.equal(await ev(() => document.getElementById('toast').hidden), false, 'still there while hovered')
  await h.ui.mouse.move(r.x + 400, r.y)
  await until(() => ev(() => document.getElementById('toast').hidden), 'gone a few seconds after the pointer left', 7000)
})

test('QR copy confirms after the clipboard write succeeds', async () => {
  await h.go(`${h.origin}/a`)
  await h.ui.click('#btn-site-info')
  await until(() => ev(() => !document.getElementById('site-info-overlay').hidden), 'site information')
  await h.ui.click('#si-qr')
  await until(() => ev(() => !document.getElementById('qr-overlay').hidden), 'QR dialog')
  await h.ui.click('#qr-copy')
  await until(() => ev(() => document.getElementById('qr-copy').textContent === 'Kopiert'), 'copy success feedback')
})

test('reduced motion removes decorative shell animation', async () => {
  await h.ui.emulateMedia({ reducedMotion: 'reduce' })
  await ev(() => window.gus.invoke('clipboard:copy', 'motion'))
  await until(() => ev(() => !document.getElementById('toast').hidden), 'toast visible')
  assert.deepEqual(await ev(() => ({
    requested: matchMedia('(prefers-reduced-motion: reduce)').matches,
    animation: getComputedStyle(document.getElementById('toast')).animationName,
  })), { requested: true, animation: 'none' })
  await h.ui.emulateMedia({ reducedMotion: 'no-preference' })
})

test('no console errors', () => assert.deepEqual(h.errors, []))
