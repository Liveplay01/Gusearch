import { test } from 'node:test'
import assert from 'node:assert/strict'
import { maxAwakeFor, needsTrim, sleepMinutesFor, TRIM_AFTER_MS, underPressure } from '../../src/core/tabs.ts'

test('pressure: under 1 GB or 12 % free', () => {
  assert.equal(underPressure(900_000, 16_000_000), true)
  assert.equal(underPressure(600_000, 5_800_000), true)
  assert.equal(underPressure(2_000_000, 5_800_000), false)
  assert.equal(underPressure(1_900_000, 16_000_000), true)
  assert.equal(underPressure(4_000_000, 16_000_000), false)
  assert.equal(underPressure(0, 0), false, 'unknown totals never count as pressure')
})

test('pressure tightens limits that exist and leaves "never" alone', () => {
  assert.equal(sleepMinutesFor(10, true), 3)
  assert.equal(sleepMinutesFor(2, true), 2, 'a shorter setting stays')
  assert.equal(sleepMinutesFor(10, false), 10)
  assert.equal(sleepMinutesFor(0, true), 0, '0 = the person never wants sleep')
  assert.equal(maxAwakeFor(8, true), 5)
  assert.equal(maxAwakeFor(3, true), 3)
  assert.equal(maxAwakeFor(0, true), 0, '0 = no cap stays no cap')
  assert.equal(maxAwakeFor(8, false), 8)
})

test('a background tab is trimmed once per stay in the background, only under memory pressure', () => {
  const t = { active: false, awake: true, lastActive: 1_000, trimmedFor: undefined as number | undefined }
  assert.equal(needsTrim(t, 1_000 + TRIM_AFTER_MS - 1, true), false, 'not yet')
  assert.equal(needsTrim(t, 1_000 + TRIM_AFTER_MS, false), false, 'no memory pressure')
  assert.equal(needsTrim(t, 1_000 + TRIM_AFTER_MS, true), true)
  assert.equal(needsTrim({ ...t, trimmedFor: 1_000 }, 999_999, true), false, 'already trimmed this stay')
  assert.equal(needsTrim({ ...t, trimmedFor: 1_000, lastActive: 5_000 }, 5_000 + TRIM_AFTER_MS, true), true, 'in front again, then back: once more')
  assert.equal(needsTrim({ ...t, active: true }, 999_999, true), false)
  assert.equal(needsTrim({ ...t, awake: false }, 999_999, true), false, 'sleeping tabs own nothing to trim')
})
