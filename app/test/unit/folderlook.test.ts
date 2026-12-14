// A folder's symbol and colour live on its pins: they must follow the folder through every move and rename.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { folderLook, moveFolder, placePin, renameFolder, setFolderLook } from '../../src/core/pins.ts'
import { parseWorkspace } from '../../src/core/spaces.ts'

const pin = (id: string, folder?: string[]) => ({ id, spaceId: 's1', url: `https://${id}.example/`, title: id, ...(folder ? { folder } : {}) })
const base = { spaces: [{ id: 's1', name: 'A' }], pins: [pin('p1', ['X']), pin('p2', ['X', 'Y']), pin('p3', ['Z']), pin('p4')] }
const look = (w: typeof base, path: string[]) => folderLook(w.pins, 's1', path)

test('set, rename, move and drop into a folder keep its look', () => {
  let w = setFolderLook(base, 's1', ['X'], { icon: 'star', color: 'blue' }) as typeof base
  w = setFolderLook(w, 's1', ['X', 'Y'], { color: 'green' }) as typeof base
  assert.deepEqual(look(w, ['X']), { icon: 'star', color: 'blue' })
  assert.deepEqual(look(renameFolder(w, 's1', ['X'], 'W') as typeof base, ['W', 'Y']), { color: 'green' })
  const moved = moveFolder(w, 's1', ['X'], ['Z']) as typeof base
  assert.deepEqual(look(moved, ['Z', 'X']), { icon: 'star', color: 'blue' })
  assert.deepEqual(look(moved, ['Z', 'X', 'Y']), { color: 'green' })
  assert.deepEqual(look(moved, ['Z']), {})
  const joined = placePin(w, 'p4', { spaceId: 's1', folder: ['X'], before: 'p1' })!
  assert.deepEqual(joined.pins.find((p) => p.id === 'p4')!.looks, [{ icon: 'star', color: 'blue' }])
  assert.equal(placePin(joined, 'p4', { spaceId: 's1' })!.pins.find((p) => p.id === 'p4')!.looks, undefined)
  assert.deepEqual(parseWorkspace(JSON.parse(JSON.stringify(w))).pins[0]!.looks, [{ icon: 'star', color: 'blue' }])
})

test('unknown symbols and colours are dropped', () => {
  const w = setFolderLook(base, 's1', ['X'], { icon: '<svg>', color: 'url(x)' })
  assert.deepEqual(folderLook(w.pins, 's1', ['X']), {})
})
