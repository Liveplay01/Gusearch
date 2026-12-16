import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ensureShortcutIcon, shortcutsIconPath } from '../../src/main/shortcuts.ts'

test('ensureShortcutIcon writes the icon, reuses identical bytes, and updates changed bytes', () => {
  const root = mkdtempSync(join(tmpdir(), 'gus-shortcut-icon-'))
  try {
    const source = join(root, 'source.ico')
    const target = shortcutsIconPath(join(root, 'local'))
    writeFileSync(source, Buffer.from([1, 2, 3]))

    assert.equal(ensureShortcutIcon(join(root, 'local'), source), 'written')
    assert.deepEqual(readFileSync(target), Buffer.from([1, 2, 3]))
    assert.equal(ensureShortcutIcon(join(root, 'local'), source), 'unchanged')

    writeFileSync(source, Buffer.from([4, 5, 6]))
    assert.equal(ensureShortcutIcon(join(root, 'local'), source), 'written')
    assert.deepEqual(readFileSync(target), Buffer.from([4, 5, 6]))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('ensureShortcutIcon reports a missing source without creating a target', () => {
  const root = mkdtempSync(join(tmpdir(), 'gus-shortcut-icon-'))
  try {
    const local = join(root, 'local')
    assert.equal(ensureShortcutIcon(local, join(root, 'missing.ico')), 'missing')
    assert.throws(() => readFileSync(shortcutsIconPath(local)))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
