// In-place update: staged files in pending/<version> are copied over the running installation.
// No versioned folders, no new .exe per version.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync, copyFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { payloadFiles, type UpdateFile } from '../../src/core/versioned-update.ts'

const hash = (bytes: Uint8Array): string => {
  const { createHash } = require('node:crypto')
  return createHash('sha512').update(bytes).digest('base64')
}

test('payloadFiles lists all staged files relative to pending root', () => {
  const root = mkdtempSync(join(tmpdir(), 'gusearch-payload-'))
  const pending = join(root, 'pending', '1.2.0')
  mkdirSync(join(pending, 'resources'), { recursive: true })
  writeFileSync(join(pending, 'Gusearch.exe'), 'exe')
  writeFileSync(join(pending, 'resources', 'app.asar'), 'asar')
  try {
    const files = payloadFiles(pending)
    assert.deepEqual(files.map((f) => f.path).sort(), ['Gusearch.exe', 'resources/app.asar'])
    const exe = files.find((f) => f.path === 'Gusearch.exe')
    const asar = files.find((f) => f.path === 'resources/app.asar')
    assert.equal(exe?.size, 3)
    assert.equal(asar?.size, 4)
    assert.equal(typeof exe?.sha512, 'string')
    assert.equal(typeof asar?.sha512, 'string')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('copy staged files over current installation overwrites in place', async () => {
  const root = mkdtempSync(join(tmpdir(), 'gusearch-copy-'))
  const current = join(root, 'current')
  const pending = join(root, 'pending', '1.2.0')
  mkdirSync(join(current, 'resources'), { recursive: true })
  mkdirSync(join(pending, 'resources'), { recursive: true })
  writeFileSync(join(current, 'Gusearch.exe'), 'old exe')
  writeFileSync(join(current, 'resources', 'app.asar'), 'old asar')
  writeFileSync(join(pending, 'Gusearch.exe'), 'new exe')
  writeFileSync(join(pending, 'resources', 'app.asar'), 'new asar')
  try {
    const files = payloadFiles(pending)
    for (const file of files) {
      const source = join(pending, file.path)
      const target = join(current, ...file.path.split('/'))
      copyFileSync(source, target)
    }
    assert.equal(readFileSync(join(current, 'Gusearch.exe'), 'utf8'), 'new exe')
    assert.equal(readFileSync(join(current, 'resources', 'app.asar'), 'utf8'), 'new asar')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a pending staging directory can be detected and cleared', () => {
  const root = mkdtempSync(join(tmpdir(), 'gusearch-clear-'))
  const pending = join(root, 'pending', '1.2.0')
  mkdirSync(pending, { recursive: true })
  writeFileSync(join(pending, 'Gusearch.exe'), 'x')
  writeFileSync(join(root, 'pending-version.txt'), '1.2.0')
  try {
    assert.equal(existsSync(join(root, 'pending-version.txt')), true)
    assert.equal(existsSync(join(pending, 'Gusearch.exe')), true)
    rmSync(join(root, 'pending'), { recursive: true, force: true })
    rmSync(join(root, 'pending-version.txt'), { force: true })
    assert.equal(existsSync(join(pending, 'Gusearch.exe')), false)
    assert.equal(existsSync(join(root, 'pending-version.txt')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
