import { test } from 'node:test'
import assert from 'node:assert/strict'
import { msToNextMinute, scheduleDark, validTime } from '../../src/core/schedule.ts'
import { pageAccent } from '../../src/core/color.ts'
import { addSpace, emptyWorkspace, parseWorkspace, setSpaceColor } from '../../src/core/spaces.ts'
import { loadConfig } from '../../src/core/config.ts'

const at = (h: number, m = 0) => new Date(2026, 0, 1, h, m)

test('validTime accepts HH:MM only', () => {
  for (const ok of ['00:00', '07:05', '23:59']) assert.ok(validTime(ok), ok)
  for (const bad of ['7:00', '24:00', '12:60', '12:5', '', 'abc', 5]) assert.ok(!validTime(bad), String(bad))
})

test('schedule wraps over midnight and handles a same-day window', () => {
  assert.equal(scheduleDark(at(21), '20:00', '07:00'), true)
  assert.equal(scheduleDark(at(3), '20:00', '07:00'), true)
  assert.equal(scheduleDark(at(7), '20:00', '07:00'), false) // until is exclusive
  assert.equal(scheduleDark(at(12), '20:00', '07:00'), false)
  assert.equal(scheduleDark(at(20, 0), '20:00', '07:00'), true) // from is inclusive
  assert.equal(scheduleDark(at(13), '12:00', '14:00'), true)
  assert.equal(scheduleDark(at(15), '12:00', '14:00'), false)
  assert.equal(scheduleDark(at(10), '08:00', '08:00'), false) // empty window
  assert.equal(scheduleDark(at(10), 'x', '08:00'), false)
})

test('timer lands just after the next full minute', () => {
  const d = new Date(2026, 0, 1, 10, 0, 30, 0)
  assert.equal(msToNextMinute(d), 30_050)
})

test('pageAccent keeps brand colours, drops greys, caps saturation', () => {
  assert.equal(pageAccent('#2F6FE4'), '#2F6FE4')
  assert.equal(pageAccent('#26e'), pageAccent('#2266ee'))
  assert.equal(pageAccent('rgb(47, 111, 228)'), '#2F6FE4')
  for (const none of ['#ffffff', '#000000', '#808080', '#0a0a0a', 'red', '', '#12345', 'rgb(300, 0, 0)']) assert.equal(pageAccent(none), null, none)
  assert.notEqual(pageAccent('#FF0000'), '#FF0000') // fully saturated gets toned down
})

test('space colour: set, clear, reject junk, survives parsing', () => {
  const { w: w0, id: s2 } = addSpace(emptyWorkspace(), 'Schule')!
  const w1 = setSpaceColor(w0, s2, '#12AB34')
  assert.equal(w1.spaces[1]!.color, '#12AB34')
  assert.equal(setSpaceColor(w1, s2, 'blue').spaces[1]!.color, 'blue')
  assert.equal(setSpaceColor(w1, s2, 'javascript:1').spaces[1]!.color, '#12AB34')
  assert.equal(setSpaceColor(w1, s2, '').spaces[1]!.color, undefined)
  assert.equal(parseWorkspace(JSON.parse(JSON.stringify(w1))).spaces[1]!.color, '#12AB34')
  const bad = JSON.parse(JSON.stringify(w1)); bad.spaces[1].color = 'url(x)'
  assert.equal(parseWorkspace(bad).spaces[1]!.color, undefined)
})

test('config: schedule theme, times, radius number, tint, accent_from_page', () => {
  const ok = loadConfig('[appearance]\ntheme = "schedule"\ndark_from = "21:30"\ndark_until = "06:15"\ntab_radius = 14\nsidebar_tint = "soft"\naccent_from_page = true\n')
  assert.deepEqual(ok.issues, [])
  const a = ok.config.appearance
  assert.deepEqual([a.theme, a.dark_from, a.dark_until, a.tab_radius, a.sidebar_tint, a.accent_from_page], ['schedule', '21:30', '06:15', 14, 'soft', true])
  const bad = loadConfig('[appearance]\ndark_from = "25:00"\ntab_radius = 99\nsidebar_tint = "huge"\n')
  assert.equal(bad.issues.length, 3)
  assert.equal(bad.config.appearance.dark_from, '20:00')
  assert.equal(bad.config.appearance.tab_radius, 'round')
  assert.equal(loadConfig('[appearance]\ntab_radius = "pill"\n').config.appearance.tab_radius, 'pill')
})
