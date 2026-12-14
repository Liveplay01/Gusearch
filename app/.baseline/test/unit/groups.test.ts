import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanGroupName, groupAfterDrop, nextGroupColor, nextGroupId, parseGroups, placeInGroup, type TabGroup } from '../../src/core/groups.ts'

const g = (id: string, color = 'blue'): TabGroup => ({ id, name: id, color, spaceId: 's1' })

test('ids count up and never repeat after a removal', () => {
  assert.equal(nextGroupId([]), 'g1')
  assert.equal(nextGroupId([g('g1'), g('g4')]), 'g5')
})

test('colour: the least used preset comes first', () => {
  assert.equal(nextGroupColor([]), 'blue')
  assert.equal(nextGroupColor([g('g1', 'blue')]), 'green')
  assert.equal(nextGroupColor([g('g1', 'blue'), g('g2', 'green'), g('g3', 'violet'), g('g4', 'rose'), g('g5', 'orange')]), 'blue')
})

test('name: trimmed, collapsed whitespace, capped', () => {
  assert.equal(cleanGroupName('  Arbeit   heute '), 'Arbeit heute')
  assert.equal(cleanGroupName('x'.repeat(50)).length, 24)
})

test('placeInGroup moves the tab behind the last member', () => {
  const of = (id: number) => (id === 2 || id === 3 ? 'g1' : undefined)
  assert.deepEqual(placeInGroup([1, 2, 3, 4, 5], 5, of, 'g1'), [1, 2, 3, 5, 4])
  assert.deepEqual(placeInGroup([1, 2, 3, 4, 5], 1, of, 'g1'), [2, 3, 1, 4, 5])
})

test('placeInGroup keeps the place when the group is still empty', () => {
  assert.deepEqual(placeInGroup([1, 2, 3], 2, () => undefined, 'g1'), [1, 2, 3])
})

test('groupAfterDrop: only inside the run', () => {
  const of = (id: number) => (id === 2 || id === 3 || id === 4 ? 'g1' : undefined)
  const rest = [1, 2, 3, 4, 5]
  assert.equal(groupAfterDrop(rest, 3, of), 'g1') // between 2 and 3
  assert.equal(groupAfterDrop(rest, 2, of), undefined) // above the first member
  assert.equal(groupAfterDrop(rest, 5, of), undefined) // below the last member
  assert.equal(groupAfterDrop(rest, null, of), undefined) // at the end
  assert.equal(groupAfterDrop(rest, 1, of), undefined) // at the very top
})

test('parseGroups keeps valid entries and drops the rest', () => {
  const raw = [
    { id: 'g1', name: ' Arbeit ', color: 'rose', collapsed: true, spaceId: 's1' },
    { id: 'g1', name: 'doppelt', color: 'blue', spaceId: 's1' },
    { id: 'x2', name: 'falsche Id', color: 'blue', spaceId: 's1' },
    { id: 'g3', name: 'ohne Space', color: 'blue', spaceId: 'nope' },
    { id: 'g4', name: 'Farbe kaputt', color: 'javascript:1', spaceId: 's1' },
    null, 7,
  ]
  assert.deepEqual(parseGroups(raw, ['s1']), [
    { id: 'g1', name: 'Arbeit', color: 'rose', collapsed: true, spaceId: 's1' },
    { id: 'g4', name: 'Farbe kaputt', color: 'blue', spaceId: 's1' },
  ])
  assert.deepEqual(parseGroups('kaputt', ['s1']), [])
})

test('moveRun: run jumps over a single tab or a whole other group', async () => {
  const { moveRun } = await import('../../src/core/groups.ts')
  const of = (id: number) => (id === 2 || id === 3 ? 'g1' : id === 5 || id === 6 ? 'g2' : undefined)
  const all = () => true
  assert.deepEqual(moveRun([1, 2, 3, 4, 5, 6], [2, 3], -1, of, all), [2, 3, 1, 4, 5, 6])
  assert.deepEqual(moveRun([1, 2, 3, 4, 5, 6], [2, 3], 1, of, all), [1, 4, 2, 3, 5, 6])
  assert.deepEqual(moveRun([1, 4, 2, 3, 5, 6], [2, 3], 1, of, all), [1, 4, 5, 6, 2, 3]) // over group g2 as a whole
  assert.deepEqual(moveRun([1, 2, 3, 4, 5, 6], [5, 6], -1, of, all), [1, 2, 3, 5, 6, 4])
  assert.deepEqual(moveRun([2, 3, 1], [2, 3], -1, of, all), [2, 3, 1], 'already first')
  assert.deepEqual(moveRun([1, 2, 3], [2, 3], 1, of, all), [1, 2, 3], 'already last')
  assert.deepEqual(moveRun([9, 1, 2, 3], [2, 3], -1, of, (x) => x !== 9), [9, 2, 3, 1], 'pinned tab 9 is not a neighbour')
  assert.deepEqual(moveRun([1, 2, 3], [2, 3], -1, of, (x) => x !== 1), [1, 2, 3], 'only ineligible neighbours: stays')
})
