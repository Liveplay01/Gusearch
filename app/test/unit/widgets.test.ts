import test from 'node:test'
import assert from 'node:assert/strict'
import { daysUntil, monthGrid, parseForecast, parseGeo, parseTodos, widgetKind } from '../../src/core/widgets.ts'
import { parseBlock } from '../../src/core/blocks.ts'
import { allowedIn } from '../../src/core/layout.ts'

test('a month starts on its weekday, Monday first, and fills whole weeks', () => {
  const g = monthGrid(2026, 11) // 1 December 2026 is a Tuesday
  assert.deepEqual(g.slice(0, 3), [null, 1, 2])
  assert.equal(g.length % 7, 0)
  assert.equal(g.filter(Boolean).length, 31)
  assert.equal(monthGrid(2028, 1).filter(Boolean).length, 29)
})

test('days until a date, across the clock change, and nothing for a date that does not exist', () => {
  const now = new Date(2026, 11, 14, 23, 50)
  assert.equal(daysUntil('2026-12-15', now), 1)
  assert.equal(daysUntil('2026-12-14', now), 0)
  assert.equal(daysUntil('2026-12-01', now), -13)
  assert.equal(daysUntil('2027-04-01', now), 108)
  assert.equal(daysUntil('2027-02-30', now), null)
  assert.equal(daysUntil('bald', now), null)
})

test('damaged storage gives an empty task list', () => {
  for (const raw of [null, '{', '{"t":1}', '[1,null,{"t":2}]']) assert.deepEqual(parseTodos(raw), [], String(raw))
  assert.deepEqual(parseTodos('[{"t":"Milch","done":false}]'), [{ t: 'Milch', done: false }])
})

test('a weather answer is checked before it is shown', () => {
  assert.equal(parseGeo({}), null)
  assert.equal(parseGeo({ results: [{ name: 'Kiel', latitude: '54', longitude: 10 }] }), null)
  assert.deepEqual(parseGeo({ results: [{ name: 'Kiel', latitude: 54.3, longitude: 10.1 }] }), { name: 'Kiel', lat: 54.3, lon: 10.1 })
  assert.equal(parseForecast({ current: {} }, 'Kiel', 1), null)
  assert.equal(parseForecast(null, 'Kiel', 1), null)
  const w = parseForecast({ current: { temperature_2m: 3.6, weather_code: 61 }, daily: { time: ['2026-12-14', '2026-12-15'], weather_code: [61, 3], temperature_2m_max: [5, 4.4], temperature_2m_min: [1, -0.6] } }, 'Kiel', 7)
  assert.deepEqual(w, { place: 'Kiel', temp: 4, code: 61, days: [{ date: '2026-12-15', min: -1, max: 4, code: 3 }], at: 7 })
})

test('a widget block is named after its kind and lives on the start page only', () => {
  assert.equal(widgetKind('widget-calendar'), 'calendar')
  assert.equal(widgetKind('calendar'), undefined)
  assert.equal(parseBlock('widget-calendar', 'type = "widget"\nslot = "topbar"').block?.slot, 'start')
  assert.ok(parseBlock('my-thing', 'type = "widget"\nslot = "start"').error)
  assert.equal(allowedIn('widget-todo', 'start'), true)
  assert.equal(allowedIn('widget-todo', 'sidebar'), false)
})
