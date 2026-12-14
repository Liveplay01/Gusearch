import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorkspace, addSpace, renameSpace, removeSpace, addPin, removePin, neighbourSpace, parseWorkspace, setSpaceSleepAfter } from '../../src/core/spaces.ts'

test('add and rename spaces, names are trimmed and limited, empty names are refused', () => {
  const w0 = emptyWorkspace()
  assert.equal(addSpace(w0, '   '), null)
  const a = addSpace(w0, '  Code   Projekte ')!
  assert.equal(a.w.spaces[1]!.name, 'Code Projekte')
  const s2 = a.id
  assert.match(s2, /^s[a-z0-9]+$/)
  assert.equal(renameSpace(a.w, s2, 'x'.repeat(40)).spaces[1]!.name.length, 24)
  assert.deepEqual(renameSpace(a.w, s2, '  '), a.w)
})

test('removing a space moves its pins to the first one; the last space stays', () => {
  const added = addSpace(emptyWorkspace(), 'Code')!
  const s2 = added.id
  let w = added.w
  w = addPin(w, s2, 'https://github.com/', 'GitHub')!.w
  const r = removeSpace(w, s2)!
  assert.equal(r.moveTo, 's1')
  assert.equal(r.w.pins[0]!.spaceId, 's1')
  assert.equal(removeSpace(r.w, 's1'), null)
})

test('pins: http(s) only, no duplicates per space, ids stay unique after removal', () => {
  const w0 = emptyWorkspace()
  assert.equal(addPin(w0, 's1', 'about:blank', ''), null)
  assert.equal(addPin(w0, 's9', 'https://a.example/', ''), null)
  const a = addPin(w0, 's1', 'https://a.example/', 'A')!
  assert.equal(addPin(a.w, 's1', 'https://a.example/', 'A')!.w.pins.length, 1)
  const b = addPin(a.w, 's1', 'https://b.example/', 'B')!
  const c = addPin(removePin(b.w, a.pin.id), 's1', 'https://c.example/', 'C')!
  assert.equal(new Set(c.w.pins.map((p) => p.id)).size, c.w.pins.length)
})

test('space cycling wraps', () => {
  const { w, id: s2 } = addSpace(emptyWorkspace(), 'B')!
  assert.equal(neighbourSpace(w, 's1', 1), s2)
  assert.equal(neighbourSpace(w, s2, 1), 's1')
  assert.equal(neighbourSpace(w, 's1', -1), s2)
})

test('parseWorkspace survives garbage and drops pins of unknown spaces', () => {
  assert.deepEqual(parseWorkspace(null), emptyWorkspace())
  assert.deepEqual(parseWorkspace({ spaces: 'x' }), emptyWorkspace())
  const w = parseWorkspace({ spaces: [{ id: 'a', name: 'A' }, { id: 5 }], pins: [{ id: 'p1', spaceId: 'a', url: 'https://x/', title: 't' }, { id: 'p2', spaceId: 'zz', url: 'https://y/' }, { id: 'p3', spaceId: 'a', url: 'javascript:1' }] })
  assert.equal(w.spaces.length, 1)
  assert.deepEqual(w.pins.map((p) => p.id), ['p1'])
})

test('space sleep rules inherit, persist valid overrides, and reject invalid values', () => {
  const { w, id: s2 } = addSpace(emptyWorkspace(), 'Arbeit')!
  const timed = setSpaceSleepAfter(w, s2, 15)
  assert.equal(timed.spaces[1]!.sleepAfterMinutes, 15)
  assert.equal(parseWorkspace(JSON.parse(JSON.stringify(timed))).spaces[1]!.sleepAfterMinutes, 15)
  assert.equal(setSpaceSleepAfter(timed, s2, null).spaces[1]!.sleepAfterMinutes, undefined)
  assert.equal(setSpaceSleepAfter(w, s2, 1441), w)
  assert.equal(setSpaceSleepAfter(w, s2, 2.5), w)
  assert.equal(setSpaceSleepAfter(w, 'missing', 5), w)
  assert.equal(parseWorkspace({ spaces: [{ id: 's1', name: 'Arbeit', sleepAfterMinutes: -1 }] }).spaces[0]!.sleepAfterMinutes, undefined)
})

import { addSplitPin, setPinUrl } from '../../src/core/spaces.ts'
test('split pin: the second address is kept, survives a read, bad second address is refused', () => {
  const w = emptyWorkspace()
  const r = addSplitPin(w, 's1', 'https://a.example/', 'A', 'https://b.example/')
  assert.equal(r?.pin.url2, 'https://b.example/')
  assert.equal(parseWorkspace(JSON.parse(JSON.stringify(r!.w))).pins[0]?.url2, 'https://b.example/')
  assert.equal(addSplitPin(w, 's1', 'https://a.example/', 'A', 'javascript:alert(1)'), null)
})
test('setPinUrl: moves a pin to a new page, refuses non-web addresses and unknown pins', () => {
  const r = addSplitPin(emptyWorkspace(), 's1', 'https://a.example/', 'A', 'https://b.example/')!
  const moved = setPinUrl(r.w, r.pin.id, 'https://c.example/x', 'C')
  assert.equal(moved.pins[0]?.url, 'https://c.example/x')
  assert.equal(moved.pins[0]?.url2, 'https://b.example/')
  assert.equal(setPinUrl(r.w, r.pin.id, 'file:///etc/passwd', 'x'), r.w)
  assert.equal(setPinUrl(r.w, 'nope', 'https://c.example/', 'x'), r.w)
})

import { setEssential, MAX_ESSENTIALS } from '../../src/core/spaces.ts'
test('essential: flag survives a read, is limited, and is not reused by a plain pin', () => {
  const r = addPin(emptyWorkspace(), 's1', 'https://a.example/', 'A')!
  const w = setEssential(r.w, r.pin.id, true, 's1')!
  assert.equal(parseWorkspace(JSON.parse(JSON.stringify(w))).pins[0]?.essential, true)
  assert.notEqual(addPin(w, 's1', 'https://a.example/', 'A')!.pin.id, r.pin.id)
  assert.equal(setEssential(w, r.pin.id, false, 's1')!.pins[0]?.essential, undefined)
  let full = emptyWorkspace()
  for (let i = 0; i <= MAX_ESSENTIALS; i++) full = addPin(full, 's1', `https://${i}.example/`, '')!.w
  for (const p of full.pins.slice(0, MAX_ESSENTIALS)) full = setEssential(full, p.id, true, 's1')!
  assert.equal(setEssential(full, full.pins[MAX_ESSENTIALS]!.id, true, 's1'), null)
})
