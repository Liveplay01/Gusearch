import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bump, dayKey, parseStats, roll } from '../../src/core/stats.ts'

const T = new Date(2026, 11, 11, 10).getTime()
const NEXT = new Date(2026, 11, 12, 9).getTime()

test('bump counts today and total', () => {
  let s = parseStats(null, T)
  s = bump(bump(s, T), T)
  assert.equal(s.today, 2)
  assert.equal(s.total, 2)
  assert.equal(s.since, dayKey(T))
})

test('a new day resets today and keeps the total', () => {
  const s = bump(parseStats(null, T), T)
  const n = roll(s, NEXT)
  assert.equal(n.today, 0)
  assert.equal(n.total, 1)
  assert.equal(bump(s, NEXT).today, 1)
})

test('damaged files start from zero, bad numbers are ignored', () => {
  assert.equal(parseStats('{kaputt', T).total, 0)
  assert.equal(parseStats(JSON.stringify({ day: dayKey(T), today: -4, total: 'x' }), T).total, 0)
  assert.equal(parseStats(JSON.stringify({ day: dayKey(T), today: 3, total: 9 }), T).total, 9)
})
