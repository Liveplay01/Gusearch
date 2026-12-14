import test from 'node:test'
import assert from 'node:assert/strict'
import { tryTimezone, evaluateCommandBar } from '../../src/core/calc.ts'

const winter = new Date('2026-01-15T12:00:00Z') // Berlin UTC+1, Tokyo UTC+9, New York UTC-5
test('"zeit in tokio": the clock there now', () => {
  const r = tryTimezone('zeit in tokio', winter)
  assert.match(r!.value, /21:00/)
  assert.equal(r!.detail, 'Jetzt in Tokio')
})
test('"14:30 berlin in tokio" converts a wall-clock time', () => {
  const r = tryTimezone('14:30 berlin in tokio', winter)
  assert.match(r!.value, /22:30/)
})
test('"9 uhr new york in berlin": hour only, two-word city', () => {
  const r = tryTimezone('9 uhr new york in berlin', winter)
  assert.match(r!.value, /15:00/)
})
test('unknown places and wrong times are no result; the calculator is not hijacked', () => {
  assert.equal(tryTimezone('zeit in nirgendwo', winter), null)
  assert.equal(tryTimezone('25:00 berlin in tokio', winter), null)
  assert.equal(evaluateCommandBar('2+3')?.value, '5')
})
