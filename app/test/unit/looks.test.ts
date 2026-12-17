import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ORIGINAL_LOOK, randomLook, shapeVars, type LookSet } from '../../src/core/looks.ts'
import { defaults, loadConfig } from '../../src/core/config.ts'

const toml = (set: LookSet): string => ['appearance', 'start'].map((sec) => `[${sec}]\n` + set.filter(([s]) => s === sec).map(([, k, v]) => `${k} = ${JSON.stringify(v)}`).join('\n')).join('\n')
const keys = (set: LookSet): string => set.map(([s, k]) => `${s}.${k}`).join()

test('every roll sets the same keys as the original and passes the config check', () => {
  for (const r of [0, 0.2, 0.4, 0.6, 0.8, 0.999999]) {
    const set = randomLook(() => r)
    assert.equal(keys(set), keys(ORIGINAL_LOOK))
    assert.deepEqual(loadConfig(toml(set)).issues, [], `rnd ${r}`)
  }
})

test('the original look is the default config', () => {
  const d = defaults() as unknown as Record<string, Record<string, unknown>>
  for (const [s, k, v] of ORIGINAL_LOOK) assert.equal(d[s]![k], v, `${s}.${k}`)
})

test('the shape reaches boxes, pills and dots; the original keeps the stylesheet values', () => {
  assert.deepEqual(shapeVars('round').vars, { '--radius-tab': '10px', '--round': null, '--radius-pill': null, '--radius-dot': null })
  assert.deepEqual(shapeVars(0).vars, { '--radius-tab': '0px', '--round': '0', '--radius-pill': '0px', '--radius-dot': '0px' })
  assert.deepEqual(shapeVars('square').vars, { '--radius-tab': '4px', '--round': '0.4', '--radius-pill': '4px', '--radius-dot': '4px' })
  assert.equal(shapeVars('pill').tab, '999px')
  assert.equal(shapeVars(24).round, 2)
})
