import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, statSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Data } from '../../src/main/data.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

test('a debounced file is written despite constant calls, and not again while unchanged', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gus-data-'))
  try {
    const data = new Data(dir)
    let text = 'a'
    for (let i = 0; i < 8; i++) { data.debounced('s.json', () => text, 40); await wait(15) }
    assert.equal(data.read('s.json'), 'a') // calls every 15 ms did not starve the 40 ms write

    await wait(60)
    utimesSync(data.path('s.json'), 1, 1)
    data.debounced('s.json', () => text, 10)
    await wait(40)
    assert.equal(statSync(data.path('s.json')).mtimeMs, 1000) // same text: disk untouched

    data.write('s.json', 'other')
    data.debounced('s.json', () => text, 10)
    await wait(40)
    assert.equal(data.read('s.json'), 'a') // a direct write in between is not mistaken for our own
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
