import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseBlock, safeCss } from '../../src/core/blocks.ts'

const ok = (extra = '') => `slot = "topbar"\ntype = "command"\nlabel = "Lesen"\ncommand = "reader"\n${extra}`

test('blocks: valid command block parses', () => {
  const r = parseBlock('lesen', ok('icon = "book"'))
  assert.equal(r.block?.command, 'reader')
  assert.equal(r.block?.name, 'lesen')
})
test('blocks: bad id, slot, type, command, icon, url are rejected with a reason', () => {
  assert.match(parseBlock('Bad Id', ok()).error!, /Dateiname/)
  assert.match(parseBlock('a', ok().replace('topbar', 'mitte')).error!, /slot/)
  assert.match(parseBlock('a', ok().replace('"command"', '"skript"')).error!, /type/)
  assert.match(parseBlock('a', ok().replace('reader', 'rm_rf')).error!, /unbekannt/)
  assert.match(parseBlock('a', ok('icon = "x"')).error!, /icon/)
  assert.match(parseBlock('a', 'slot="start"\ntype="link"\nlabel="x"\nurl="javascript:alert(1)"').error!, /url/)
  assert.match(parseBlock('a', 'kaputt = [').error!, /TOML/)
})
test('blocks: css may not reach the network', () => {
  assert.equal(safeCss('a { color: red }'), true)
  assert.equal(safeCss('@import "x.css";'), false)
  assert.equal(safeCss('a { background: url(https://evil/x.png) }'), false)
  assert.equal(safeCss('a { background: url(data:image/png;base64,AA) }'), true)
  assert.match(parseBlock('a', 'slot="sidebar"\ntype="style"\ncss="@import \'x\'"').error!, /css/)
})
test('blocks: style needs css, others need a label', () => {
  assert.match(parseBlock('a', 'slot="sidebar"\ntype="style"').error!, /css/)
  assert.equal(parseBlock('a', 'slot="sidebar"\ntype="style"\ncss="a{}"').block?.type, 'style')
  assert.match(parseBlock('a', 'slot="sidebar"\ntype="text"').error!, /label/)
})

import { placeBlock, parsePlacement } from '../../src/core/blocks.ts'
test('layout: placeBlock inserts at an index and renumbers the target slot', () => {
  const shown = [{ id: 'a', slot: 'topbar' as const }, { id: 'b', slot: 'topbar' as const }, { id: 'c', slot: 'sidebar' as const }]
  assert.deepEqual(placeBlock(shown, 'c', 'topbar', 1), { a: { slot: 'topbar', order: 0 }, c: { slot: 'topbar', order: 1 }, b: { slot: 'topbar', order: 2 } })
  assert.deepEqual(placeBlock(shown, 'a', 'topbar', 9), { b: { slot: 'topbar', order: 0 }, a: { slot: 'topbar', order: 1 } }) // index clamps, move within a slot
})
test('layout: parsePlacement drops garbage', () => {
  assert.deepEqual(parsePlacement({ ok: { slot: 'start', order: 2 }, 'Bad Id': { slot: 'start', order: 1 }, x: { slot: 'mitte', order: 1 }, y: { slot: 'start', order: 'z' } }), { ok: { slot: 'start', order: 2 } })
  assert.deepEqual(parsePlacement(null), {})
})

import { readdirSync, readFileSync } from 'node:fs'
test('library: every built-in block parses, ids are unique, there are plenty', () => {
  const dir = new URL('../../defaults/blocks/', import.meta.url)
  const files = readdirSync(dir).filter((f) => f.endsWith('.toml'))
  assert.ok(files.length >= 50, `only ${files.length} built-in blocks`)
  for (const f of files) {
    const r = parseBlock(f.slice(0, -5), readFileSync(new URL(f, dir), 'utf8'))
    assert.equal(r.error, undefined, `${f}: ${r.error}`)
  }
  const cats = new Set(files.map((f) => parseBlock(f.slice(0, -5), readFileSync(new URL(f, dir), 'utf8')).block!.category))
  assert.deepEqual([...cats].sort(), ['Info', 'Knöpfe', 'Stil', 'Verknüpfungen', 'Widgets'])
})
