import test from 'node:test'
import assert from 'node:assert/strict'
import { gestureTarget, parseGestures } from '../../src/core/gestures.ts'
import { loadConfig } from '../../src/core/config.ts'

const known = (id: string) => ['back', 'forward', 'reopen_tab', 'duplicate_tab', 'focus_bar', 'close_tab', 'reload'].includes(id)

test('defaults work without any table', () => {
  assert.equal(gestureTarget(['L'], {}, known), 'back')
  assert.equal(gestureTarget(['D', 'R'], {}, known), 'close_tab')
  assert.equal(gestureTarget(['U'], {}, known), 'scroll_top')
  assert.equal(gestureTarget(['L', 'R'], {}, known), null) // no rule: nothing happens, not "back"
})
test('own rules win, "" switches a default off, unknown ids do nothing', () => {
  assert.equal(gestureTarget(['L', 'U'], { LU: 'reopen_tab' }, known), 'reopen_tab')
  assert.equal(gestureTarget(['L'], { L: '' }, known), null)
  assert.equal(gestureTarget(['R', 'D'], { RD: 'no_such_thing' }, known), null)
})
test('three strokes fall back to the first two', () => {
  assert.equal(gestureTarget(['D', 'R', 'L'], {}, known), 'close_tab')
  assert.equal(gestureTarget(['L', 'U', 'D'], { LUD: 'duplicate_tab' }, known), 'duplicate_tab')
})
test('parseGestures: codes upper-cased, bad codes and ids reported', () => {
  const r = parseGestures({ lu: 'reopen_tab', XX: 'back', DL: 'Bad Id', R: '' })
  assert.deepEqual(r.table, { LU: 'reopen_tab', R: '' })
  assert.equal(r.problems.length, 2)
})
test('[gestures] in config.toml is read', () => {
  const l = loadConfig('[gestures]\nLU = "reopen_tab"\n')
  assert.equal(l.config.gestures.LU, 'reopen_tab')
  assert.equal(l.issues.length, 0)
})
