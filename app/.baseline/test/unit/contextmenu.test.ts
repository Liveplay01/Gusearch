import test from 'node:test'
import assert from 'node:assert/strict'
import { planMenu, selectionKind, selectionResult, type MenuTarget } from '../../src/core/contextmenu.ts'

const none: MenuTarget = { link: false, image: false, media: null, selection: '', editable: false, misspelled: false, inFrame: false, page: true, password: false }

test('plain page: full menu, nothing folded', () => {
  const p = planMenu(none)
  assert.deepEqual(p.sections, ['nav', 'page', 'page-more', 'inspect'])
  assert.equal(p.pageInSubmenu, false)
})

test('link: its entries first, the page entries fold into one submenu', () => {
  const p = planMenu({ ...none, link: true })
  assert.equal(p.sections[0], 'link')
  assert.equal(p.pageInSubmenu, true)
})

test('link on an image: both, link first', () => {
  assert.deepEqual(planMenu({ ...none, link: true, image: true }).sections.slice(0, 2), ['link', 'image'])
})

test('selection and editable are exclusive; a password field shows neither selection nor search', () => {
  assert.equal(planMenu({ ...none, selection: 'abc' }).sections[0], 'selection')
  assert.equal(planMenu({ ...none, selection: 'abc', editable: true }).sections[0], 'edit')
  assert.ok(!planMenu({ ...none, selection: 'secret', password: true }).sections.includes('selection'))
})

test('misspelled word comes first, then the edit block', () => {
  assert.deepEqual(planMenu({ ...none, editable: true, misspelled: true }).sections.slice(0, 2), ['spelling', 'edit'])
})

test('internal page: no page extras', () => {
  const p = planMenu({ ...none, page: false })
  assert.ok(!p.sections.includes('page-more'))
})

test('frame entry only on a web page', () => {
  assert.ok(planMenu({ ...none, inFrame: true }).sections.includes('frame'))
  assert.ok(!planMenu({ ...none, inFrame: true, page: false }).sections.includes('frame'))
})

test('selection kinds', () => {
  assert.equal(selectionKind('https://example.org/a'), 'url')
  assert.equal(selectionKind('leo@example.org'), 'email')
  assert.equal(selectionKind('+49 170 1234567'), 'phone')
  assert.equal(selectionKind('hello world'), 'text')
  assert.equal(selectionKind('2024'), 'text')
})

test('selection that is a sum gets a result, words do not', () => {
  assert.equal(selectionResult('2+3*4'), '14')
  assert.equal(selectionResult('hello'), null)
  assert.equal(selectionResult('x'.repeat(200)), null)
})
