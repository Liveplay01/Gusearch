import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseArcSidebar, summarizeArcImport } from '../../src/core/arcimport.ts'

const tab = (id: string, parentID: string, url: string, title = '') => ({ id, parentID, title, data: { tab: { savedURL: url, savedTitle: title } } })
const sidebar = (spaces: unknown[], items: unknown[]) => JSON.stringify({ sidebar: { containers: [{ global: {} }, { spaces, items }] } })

test('pinned, folder and open tabs land in the right space', () => {
  const text = sidebar(
    ['sp1', { id: 'sp1', title: 'Arbeit', containerIDs: ['pinned', 'P1', 'unpinned', 'U1'] }, 'sp2', { id: 'sp2', title: 'Privat', containerIDs: ['pinned', 'P2', 'unpinned', 'U2'] }],
    ['a', tab('a', 'P1', 'https://github.com/', 'GitHub'), 'f', { id: 'f', parentID: 'P1', title: 'Ordner', data: { list: {} } },
      'b', tab('b', 'f', 'https://docs.example.com/x', 'Docs'), 'c', tab('c', 'U1', 'https://news.example.com/'), 'd', tab('d', 'P2', 'https://mail.example.org/')])
  const r = parseArcSidebar(text)
  assert.equal(r.length, 2)
  assert.deepEqual(r[0]!.pinned.map((p) => p.url), ['https://github.com/', 'https://docs.example.com/x'])
  assert.deepEqual(r[0]!.open.map((p) => p.url), ['https://news.example.com/'])
  assert.equal(r[0]!.name, 'Arbeit')
  assert.deepEqual(r[1]!.pinned.map((p) => p.url), ['https://mail.example.org/'])
})

test('non-web addresses, duplicates and unknown containers are dropped; empty spaces vanish', () => {
  const text = sidebar(
    ['s', { id: 's', title: ' ', containerIDs: ['pinned', 'P', 'unpinned', 'U'] }, 'e', { id: 'e', title: 'Leer', containerIDs: ['pinned', 'PE', 'unpinned', 'UE'] }],
    ['a', tab('a', 'P', 'chrome://settings'), 'b', tab('b', 'P', 'https://a.example.com/'), 'c', tab('c', 'P', 'https://a.example.com/'), 'd', tab('d', 'X', 'https://other.example.com/')])
  const r = parseArcSidebar(text)
  assert.equal(r.length, 1)
  assert.equal(r[0]!.name, 'Arc 1')
  assert.equal(r[0]!.pinned.length, 1)
})

test('a parent cycle does not hang and junk input throws or yields nothing', () => {
  const cyc = sidebar(['s', { id: 's', title: 'Z', containerIDs: ['pinned', 'P'] }], ['x', { id: 'x', parentID: 'y', data: { tab: { savedURL: 'https://c.example.com/' } } }, 'y', { id: 'y', parentID: 'x' }])
  assert.deepEqual(parseArcSidebar(cyc), [])
  assert.deepEqual(parseArcSidebar('{}'), [])
  assert.throws(() => parseArcSidebar('nope'))
})

import { applyArc } from '../../src/core/arcimport.ts'
import { addPin, emptyWorkspace } from '../../src/core/spaces.ts'

test('applyArc reuses a space by name, adds new ones, skips pins that exist', () => {
  let w = emptyWorkspace()
  w = addPin(w, 's1', 'https://github.com/', 'GitHub')!.w
  const r = applyArc(w, [
    { name: 'alltag', pinned: [{ url: 'https://github.com/', title: 'x' }, { url: 'https://a.example.com/', title: 'A' }], open: [{ url: 'https://o.example.com/', title: 'O' }] },
    { name: 'Neu', pinned: [{ url: 'https://n.example.com/', title: 'N' }], open: [] },
  ])
  assert.equal(r.spaces, 1)
  assert.equal(r.pins, 2)
  assert.equal(r.w.spaces.length, 2)
  assert.deepEqual(r.open.map((o) => o.url), ['https://o.example.com/'])
})

test('Arc import preview summarizes only the parsed spaces, pins, and open tabs', () => {
  const summary = summarizeArcImport([
    { name: 'Arbeit', pinned: [{ url: 'https://a.example/', title: 'A' }], open: [{ url: 'https://b.example/', title: 'B' }, { url: 'https://c.example/', title: 'C' }] },
    { name: 'Privat', pinned: [], open: [] },
  ])
  assert.deepEqual(summary, { spaces: 2, pins: 1, openTabs: 2 })
})
