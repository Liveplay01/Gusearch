import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseWorkspace, setSpaceSearchEngine } from '../../src/core/spaces.ts'

test('setSpaceSearchEngine sets and clears a per-space template', () => {
  const ws = { spaces: [{ id: 's1', name: 'Alltag' }, { id: 's2', name: 'Arbeit' }], pins: [] }
  const set = setSpaceSearchEngine(ws, 's2', 'https://kagi.com/search?q=%s')
  assert.equal(set.spaces[1]?.searchEngine, 'https://kagi.com/search?q=%s')
  assert.equal(set.spaces[0]?.searchEngine, undefined)
  const cleared = setSpaceSearchEngine(set, 's2', '')
  assert.equal(cleared.spaces[1]?.searchEngine, undefined)
})

test('setSpaceSearchEngine ignores invalid templates', () => {
  const ws = { spaces: [{ id: 's1', name: 'Alltag' }], pins: [] }
  assert.equal(setSpaceSearchEngine(ws, 's1', 'javascript:alert(1)').spaces[0]?.searchEngine, undefined)
  assert.equal(setSpaceSearchEngine(ws, 's1', 'not a url').spaces[0]?.searchEngine, undefined)
})

test('parseWorkspace keeps valid searchEngine and drops invalid', () => {
  const ws = parseWorkspace({
    spaces: [
      { id: 's1', name: 'A', searchEngine: 'https://search.example/?q=%s' },
      { id: 's2', name: 'B', searchEngine: 'ftp://nope/%s' },
      { id: 's3', name: 'C', searchEngine: 42 },
    ],
    pins: [],
  })
  assert.equal(ws.spaces[0]?.searchEngine, 'https://search.example/?q=%s')
  assert.equal(ws.spaces[1]?.searchEngine, undefined)
  assert.equal(ws.spaces[2]?.searchEngine, undefined)
})
