// The history file is written in batches: a visit lands once, and rewriting the file does not write it a second time.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Data } from '../../src/main/data.ts'

const lines = (d: Data): string[] => d.read('history.jsonl')?.split('\n').filter(Boolean) ?? []
const visit = (d: Data, url = 'https://example.org/a'): void => { d.appendVisit(d.history.add(url, 'A', 1)!) }

test('a visit waits for the batch and is then on disk, exactly once', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gus-data-'))
  try {
    const d = new Data(dir)
    visit(d)
    assert.equal(lines(d).length, 0, 'nothing written in the same tick')
    d.flushVisits()
    assert.equal(lines(d).length, 1)
    d.flushVisits()
    assert.equal(lines(d).length, 1, 'flushing twice writes once')
    assert.equal(JSON.parse(lines(d)[0]!).u, 'https://example.org/a')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('rewriting the file drops the waiting batch instead of writing it twice', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gus-data-'))
  try {
    const d = new Data(dir)
    visit(d)
    d.saveHistory()
    assert.equal(lines(d).length, 1)
    d.flushVisits()
    assert.equal(lines(d).length, 1, 'the visit was already in the rewritten file')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('a cleared history stays empty, even with a visit still waiting', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gus-data-'))
  try {
    const d = new Data(dir)
    visit(d)
    d.history.clear()
    d.saveHistory()
    assert.equal(lines(d).length, 0)
    d.flushVisits()
    assert.equal(lines(d).length, 0)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
