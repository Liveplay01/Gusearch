// Icons keep one meaning (docs/18-bedienkonzept.md): every name that blocks, parts or the library can pick must exist in the sprite.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { ICONS, parseBlock } from '../../src/core/blocks.ts'
import { PARTS } from '../../src/core/layout.ts'

const html = readFileSync(new URL('../../src/ui/index.html', import.meta.url), 'utf8')
const sprite = new Set([...html.matchAll(/<symbol id="i-([a-z-]+)"/g)].map((m) => m[1]))
const used = (re: RegExp): string[] => [...html.matchAll(re)].map((m) => m[1]!)

test('every pickable icon is drawn in the sprite', () => {
  for (const i of ICONS) assert.ok(sprite.has(i), `icon "${i}" is allowed for blocks but missing in index.html`)
})
test('every part icon and every <use> in the page exists', () => {
  for (const p of PARTS) assert.ok(sprite.has(p.icon), `${p.id}: icon "${p.icon}"`)
  for (const u of used(/<use href="#i-([a-z-]+)"/g)) assert.ok(sprite.has(u), `index.html uses i-${u}`)
})
test('default blocks use valid icons, and no two meanings share one picture by accident', () => {
  const dir = new URL('../../defaults/blocks/', import.meta.url)
  const byIcon = new Map<string, string[]>()
  for (const f of readdirSync(dir)) {
    const id = f.replace(/\.toml$/, '')
    const r = parseBlock(id, readFileSync(new URL(f, dir), 'utf8'))
    assert.ok(!r.error, `${f}: ${r.error}`)
    const icon = r.block?.icon
    if (icon) byIcon.set(icon, [...(byIcon.get(icon) ?? []), id])
  }
  // the old problem: lock for "private", moon for "clear history", book for six different things
  assert.ok(!byIcon.get('moon'), 'moon means dark, not sleep or delete')
  assert.ok(!byIcon.get('lock')?.some((id) => id.includes('private') || id.includes('bitwarden')), 'lock means "secure connection", not private or passwords')
  assert.ok((byIcon.get('book') ?? []).length <= 3, `book is overloaded: ${byIcon.get('book')?.join(', ')}`)
  assert.ok((byIcon.get('go') ?? []).length <= 1, `an arrow means "go", not every link: ${byIcon.get('go')?.join(', ')}`)
})
