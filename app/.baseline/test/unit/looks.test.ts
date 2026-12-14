import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LOOKS } from '../../src/core/looks.ts'
import { loadConfig } from '../../src/core/config.ts'

test('every look sets the same keys and passes the config check', () => {
  const keys = LOOKS[0]!.set.map(([s, k]) => `${s}.${k}`).join()
  const ids = new Set<string>()
  for (const l of LOOKS) {
    assert.ok(!ids.has(l.id), `duplicate ${l.id}`)
    ids.add(l.id)
    assert.equal(l.set.map(([s, k]) => `${s}.${k}`).join(), keys, `${l.id} must set the same keys, so switching leaves nothing behind`)
    const toml = ['appearance', 'start'].map((sec) => `[${sec}]\n` + l.set.filter(([s]) => s === sec).map(([, k, v]) => `${k} = ${JSON.stringify(v)}`).join('\n')).join('\n')
    const r = loadConfig(toml)
    assert.deepEqual(r.issues, [], `${l.id}: ${JSON.stringify(r.issues)}`)
  }
})
