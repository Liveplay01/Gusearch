import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { PARTS } from '../../src/core/layout.ts'
import { parseBlock } from '../../src/core/blocks.ts'
import { PREVIEW_EN, SCENES, previewOf } from '../../src/core/preview.ts'

const dir = new URL('../../defaults/blocks/', import.meta.url)
const shipped = readdirSync(dir).map((f) => {
  const r = parseBlock(f.replace(/\.toml$/, ''), readFileSync(new URL(f, dir), 'utf8'))
  assert.ok(r.block, f)
  return r.block
})
const parts = PARTS.map((p) => ({ id: p.id, type: 'part', command: '', slot: p.slot, description: p.description }))

test('every element and shipped block explains itself in both languages', () => {
  for (const b of [...parts, ...shipped]) {
    const p = previewOf(b)
    assert.notEqual(p.text, b.description, `${b.id} needs its own explanation`)
    assert.ok(PREVIEW_EN[p.text], `${b.id} needs an English text`)
    assert.ok(SCENES.includes(p.scene), `${b.id}: ${p.scene}`)
  }
})

test('a block of your own shows its description and where it sits', () => {
  const p = previewOf({ id: 'mine', type: 'link', command: '', slot: 'start', description: 'Mein Link' })
  assert.deepEqual(p, { scene: 'site', at: 'start', text: 'Mein Link' })
  assert.equal(previewOf({ id: 'x', type: 'command', command: 'unknown', slot: 'topbar', description: '' }).scene, 'press')
})

test('a moved element is shown at its new place', () => {
  assert.equal(previewOf({ id: 'ui-back', type: 'part', command: '', slot: 'topbar', description: '' }).at, 'back')
  assert.equal(previewOf({ id: 'ui-back', type: 'part', command: '', slot: 'sidetop', description: '' }).at, 'side')
})
