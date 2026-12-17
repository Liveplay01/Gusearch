// The library's sorting: every entry in exactly one category, duplicates listed only while they matter.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseBlock } from '../../src/core/blocks.ts'
import { PARTS } from '../../src/core/layout.ts'
import { libraryOf, partnersOf } from '../../src/core/library.ts'
import type { BlockInfo } from '../../src/shared/types.ts'

const dir = join(import.meta.dirname, '..', '..', 'defaults', 'blocks')
const info = (o: Partial<BlockInfo> & { id: string }): BlockInfo => ({ name: o.id, description: '', slot: 'topbar', order: 0, type: 'command', label: '', category: '', icon: '', url: '', command: '', builtin: true, enabled: false, ...o }) as BlockInfo
const shipped = (): BlockInfo[] => [
  ...PARTS.map((p) => info({ id: p.id, name: p.name, type: 'part', enabled: !p.off })),
  ...readdirSync(dir).map((f) => { const b = parseBlock(f.slice(0, -5), readFileSync(join(dir, f), 'utf8')).block!; return info({ ...b }) }),
]
const flat = (list: BlockInfo[]) => libraryOf(list).flatMap((c) => c.groups.flatMap((g) => g.items.map((e) => ({ ...e, group: g.name }))))

test('as shipped: five categories with the promised counts, no entry twice, none unsorted', () => {
  const sections = libraryOf(shipped())
  assert.deepEqual(sections.map((c) => [c.id, c.groups.reduce((n, g) => n + g.items.length, 0)]), [['buttons', 34], ['areas', 6], ['widgets', 17], ['links', 13], ['looks', 16]])
  const all = flat(shipped())
  assert.equal(new Set(all.map((e) => e.b.id)).size, all.length)
  assert.deepEqual(all.filter((e) => e.cat === 'buttons' && !e.group), [])
  assert.deepEqual(all.filter((e) => (e.cat === 'widgets' || e.cat === 'looks') && !e.sample).map((e) => e.b.id), [])
})

test('a duplicate that is in use stays listed, so nobody loses it', () => {
  const list = shipped().map((b) => (b.id === 'settings-button' || b.id === 'topbar-search' ? { ...b, enabled: true } : b.id === 'ui-sidebar-toggle' ? { ...b, enabled: false } : b))
  const ids = flat(list).map((e) => e.b.id)
  for (const id of ['settings-button', 'topbar-search', 'ui-sidebar-toggle']) assert.ok(ids.includes(id), id)
})

test('own files and extensions sit with their kind', () => {
  const own = flat([info({ id: 'mine', builtin: false, type: 'link', category: 'Verknüpfungen' }), info({ id: 'ext-a', type: 'extension' }), info({ id: 'kaputt', builtin: false, type: '' as never })])
  assert.deepEqual(own.map((e) => [e.b.id, e.cat, e.group]), [['ext-a', 'buttons', 'Erweiterungen'], ['kaputt', 'buttons', 'Eigene'], ['mine', 'links', 'Eigene']])
})

test('pairs undo each other', () => {
  assert.deepEqual(partnersOf('airy-tabs'), ['dense-tabs'])
  assert.deepEqual(partnersOf('big-text'), [])
})
