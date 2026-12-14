import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addProfile, emptyProfiles, parseProfiles, profileFromArgs, removeProfile, renameProfile, setProfileColor } from '../../src/core/profiles.ts'

test('a damaged profiles file keeps valid entries and always has a standard profile', () => {
  const p = parseProfiles({
    active: 'p2',
    list: [
      { id: 'p2', name: 'Arbeit', color: 'blue' },
      { id: 'P2', name: 'doppelt' },
      { id: '../evil', name: 'raus' },
      { id: 'p3', name: '' },
      { id: 'p4', name: '  Privat  ', color: 'nicht-erlaubt' },
    ],
  })
  assert.deepEqual(p.list, [
    { id: 'default', name: 'Standard' },
    { id: 'p2', name: 'Arbeit', color: 'blue' },
    { id: 'p4', name: 'Privat' },
  ])
  assert.equal(p.active, 'p2')
  assert.equal(parseProfiles({ active: 'fehlt', list: [] }).active, 'default')
})

test('new profiles get their own folder id and a distinct name', () => {
  const a = addProfile(emptyProfiles(), 'Arbeit')!
  assert.equal(a.id, 'p2')
  const b = addProfile(a.profiles, 'arbeit')!
  assert.equal(b.id, 'p3')
  assert.equal(b.profiles.list.find((x) => x.id === b.id)!.name, 'arbeit 2')
  assert.equal(addProfile(b.profiles, '   '), null)
})

test('renaming and colouring stay valid, default and active cannot be removed', () => {
  const p = addProfile(emptyProfiles(), 'Arbeit')!.profiles
  assert.equal(renameProfile(p, 'p2', 'Privat').list[1]!.name, 'Privat')
  assert.equal(renameProfile(p, 'p2', '').list[1]!.name, 'Arbeit')
  assert.equal(setProfileColor(p, 'p2', '#2F6FE4').list[1]!.color, '#2F6FE4')
  assert.equal(setProfileColor(p, 'p2', 'rot').list[1]!.color, undefined)
  assert.equal(removeProfile({ ...p, active: 'p2' }, 'p2'), null)
  assert.equal(removeProfile(p, 'default'), null)
  assert.deepEqual(removeProfile(p, 'p2')!.list.map((x) => x.id), ['default'])
})

test('the launch argument only selects a valid profile id', () => {
  assert.equal(profileFromArgs(['electron', '.', '--profile=arbeit']), 'arbeit')
  assert.equal(profileFromArgs(['--profile', 'p2']), 'p2')
  assert.equal(profileFromArgs(['--profile=../evil']), null)
  assert.equal(profileFromArgs(['.']), null)
})
