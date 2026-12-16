import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isUpdateVersionNewer, parseUpdateManifest, stageUpdateFiles, validUpdatePath, type UpdateFile } from '../../src/core/versioned-update.ts'

const hash = (bytes: Uint8Array): string => createHash('sha512').update(bytes).digest('base64')

test('update manifest accepts only safe paths and assets from this GitHub repository', () => {
  const content = Buffer.from('new app')
  const file = { path: 'resources/app.asar', url: 'https://github.com/Liveplay01/Gusearch/releases/download/v1.2.0/payload.bin', size: content.length, sha512: hash(content) }
  const executable = { ...file, path: 'GusearchApp.exe' }
  assert.deepEqual(parseUpdateManifest({ schema: 1, version: '1.2.0', files: [file, executable] }, '1.2.0', 'Liveplay01', 'Gusearch').files, [file, executable])
  assert.throws(() => parseUpdateManifest({ schema: 1, version: '1.1.0', files: [file, executable] }, '1.2.0', 'Liveplay01', 'Gusearch'), /Update-Manifest passt nicht zur Release-Version/)
  assert.equal(validUpdatePath('../outside'), false)
  assert.equal(validUpdatePath('C:/outside'), false)
  assert.equal(validUpdatePath('resources/CON.txt'), false)
  assert.throws(() => parseUpdateManifest({ schema: 1, version: '1.2.0', files: [{ ...file, path: '../outside' }] }, '1.2.0', 'Liveplay01', 'Gusearch'), /Dateipfad/)
  assert.throws(() => parseUpdateManifest({ schema: 1, version: '1.2.0', files: [{ ...file, url: 'https://evil.example/payload.bin' }] }, '1.2.0', 'Liveplay01', 'Gusearch'), /GitHub Releases/)
})

test('update version ordering handles stable upgrades from the same prerelease', () => {
  assert.equal(isUpdateVersionNewer('1.2.0', '1.2.0-beta.2'), true)
  assert.equal(isUpdateVersionNewer('1.2.0-beta.3', '1.2.0-beta.2'), true)
  assert.equal(isUpdateVersionNewer('1.2.0-beta.2', '1.2.0'), false)
  assert.equal(isUpdateVersionNewer('1.2.0', '1.2.0'), false)
})

test('staging reuses unchanged files, downloads changed files, and leaves the active version untouched', async () => {
  const root = mkdtempSync(join(tmpdir(), 'gusearch-update-'))
  const current = join(root, 'current')
  const target = join(root, 'versions', '1.2.0')
  const unchanged = Buffer.from('stable executable')
  const changed = Buffer.from('new application bundle')
  mkdirSync(join(current, 'resources'), { recursive: true })
  writeFileSync(join(current, 'GusearchApp.exe'), unchanged)
  writeFileSync(join(current, 'resources', 'app.asar'), 'old application bundle')
  const files: UpdateFile[] = [
    { path: 'GusearchApp.exe', url: 'https://github.com/Liveplay01/Gusearch/releases/download/v1.2.0/app.bin', size: unchanged.length, sha512: hash(unchanged) },
    { path: 'resources/app.asar', url: 'https://github.com/Liveplay01/Gusearch/releases/download/v1.2.0/app.asar', size: changed.length, sha512: hash(changed) },
  ]
  const requested: string[] = []
  try {
    await stageUpdateFiles({
      currentDir: current,
      targetDir: target,
      version: '1.2.0',
      files,
      download: async (file, temporaryPath) => {
        requested.push(file.path)
        writeFileSync(temporaryPath, changed)
      },
    })
    assert.deepEqual(requested, ['resources/app.asar'])
    assert.equal(readFileSync(join(target, 'GusearchApp.exe'), 'utf8'), unchanged.toString())
    assert.equal(readFileSync(join(target, 'resources', 'app.asar'), 'utf8'), changed.toString())
    assert.equal(readFileSync(join(current, 'resources', 'app.asar'), 'utf8'), 'old application bundle')
    assert.equal(readFileSync(join(target, '.gusearch-version'), 'utf8'), '1.2.0')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a corrupt download never produces an activatable version directory', async () => {
  const root = mkdtempSync(join(tmpdir(), 'gusearch-update-bad-'))
  const current = join(root, 'current')
  const target = join(root, 'versions', '1.2.0')
  const expected = Buffer.from('verified bytes')
  const file: UpdateFile = {
    path: 'GusearchApp.exe',
    url: 'https://github.com/Liveplay01/Gusearch/releases/download/v1.2.0/app.bin',
    size: expected.length,
    sha512: hash(expected),
  }
  try {
    await assert.rejects(stageUpdateFiles({
      currentDir: current,
      targetDir: target,
      version: '1.2.0',
      files: [file],
      download: async (_file, temporaryPath) => writeFileSync(temporaryPath, 'tampered'),
    }), /beschädigt/)
    assert.equal(existsSync(target), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
