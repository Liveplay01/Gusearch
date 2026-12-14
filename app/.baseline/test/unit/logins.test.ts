import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { applyStaged, readStorage, safePath, stageStorage } from '../../src/main/logins.ts'

const put = (root: string, path: string, body: string): void => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), body) }
const read = (root: string, path: string): string => readFileSync(join(root, path), 'utf8')

test('a file from elsewhere writes only into the two storage folders', () => {
  assert.equal(safePath('Local Storage/leveldb/000003.log'), true)
  assert.equal(safePath('IndexedDB/https_example.org_0.indexeddb.blob/1/00/a'), true)
  for (const bad of ['Preferences', '../Preferences', 'Local Storage/leveldb/..', 'IndexedDB/https_a_0.indexeddb.leveldb/../../x', 'IndexedDB/file__0.indexeddb.leveldb/CURRENT', 'Local Storage/leveldb/a\\b']) assert.equal(safePath(bad), false, bad)
})

test('storage moves to another profile: localStorage as a whole, IndexedDB per site, large sites stay behind', () => {
  const from = mkdtempSync(join(tmpdir(), 'gus-lg-a-'))
  put(from, 'Local Storage/leveldb/000003.log', 'token')
  put(from, 'Local Storage/leveldb/LOCK', '')
  put(from, 'IndexedDB/https_small.test_0.indexeddb.leveldb/CURRENT', 'new')
  put(from, 'IndexedDB/https_big.test_0.indexeddb.leveldb/000003.log', 'x'.repeat(2000))
  const got = readStorage(from, 10_000, 1000)
  assert.deepEqual(Object.keys(got.files).sort(), ['IndexedDB/https_small.test_0.indexeddb.leveldb/CURRENT', 'Local Storage/leveldb/000003.log'])
  assert.equal(got.skipped, 1)

  const userData = mkdtempSync(join(tmpdir(), 'gus-lg-b-'))
  const main = join(userData, 'Partitions', 'main')
  put(main, 'Local Storage/leveldb/000001.log', 'old')
  put(main, 'IndexedDB/https_small.test_0.indexeddb.leveldb/CURRENT', 'old')
  put(main, 'IndexedDB/https_other.test_0.indexeddb.leveldb/CURRENT', 'kept')
  assert.equal(stageStorage(userData, [{ partition: 'main', files: got.files }, { partition: '../x', files: got.files }]), 1)
  applyStaged(userData)
  assert.equal(read(main, 'Local Storage/leveldb/000003.log'), 'token')
  assert.equal(existsSync(join(main, 'Local Storage/leveldb/000001.log')), false)
  assert.equal(read(main, 'Local Storage.bak/leveldb/000001.log'), 'old')
  assert.equal(read(main, 'IndexedDB/https_small.test_0.indexeddb.leveldb/CURRENT'), 'new')
  assert.equal(read(main, 'IndexedDB/https_other.test_0.indexeddb.leveldb/CURRENT'), 'kept')
  assert.equal(existsSync(join(userData, 'login-import')), false)
})
