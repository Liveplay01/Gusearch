import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fitRect, snap, SIDEBAR_SNAPS, roundRect } from '../../src/core/geometry.ts'

const screen = { x: 0, y: 0, width: 1920, height: 1040 }

test('rounds rectangle edges together so fractional dimensions do not leave a pixel gap', () => {
  assert.deepEqual(roundRect({ x: 10.4, y: 10.4, width: 50.4, height: 50.4 }), { x: 10, y: 10, width: 51, height: 51 })
})

test('a box outside the work area is moved back in', () => {
  assert.deepEqual(fitRect({ x: 1800, y: 900, width: 400, height: 300 }, screen), { x: 1512, y: 732, width: 400, height: 300 })
  assert.deepEqual(fitRect({ x: -50, y: -20, width: 400, height: 300 }, screen), { x: 8, y: 8, width: 400, height: 300 })
})

test('a box larger than the area shrinks, also on a second monitor left of the first', () => {
  const left = { x: -1280, y: 0, width: 1280, height: 720 }
  assert.deepEqual(fitRect({ x: -200, y: 10, width: 800, height: 900 }, left), { x: -808, y: 8, width: 800, height: 704 })
})

test('a width near a common point settles on it', () => {
  assert.deepEqual(snap(204, SIDEBAR_SNAPS), { width: 196, name: 'Normal' })
  assert.deepEqual(snap(228.4, SIDEBAR_SNAPS), { width: 228, name: '' })
})
