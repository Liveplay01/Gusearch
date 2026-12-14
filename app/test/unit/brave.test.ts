import { test } from 'node:test'
import assert from 'node:assert/strict'
import { braveType, hideCss, preprocess, toBraveResources } from '../../src/core/brave.ts'

const lines = (s: string) => preprocess(s).split('\n')

test('preprocess keeps what is meant for a Chromium uBlock', () => {
  assert.deepEqual(lines('a\n!#if env_firefox\nb\n!#endif\nc'), ['a', 'c'])
  assert.deepEqual(lines('!#if env_chromium\na\n!#else\nb\n!#endif'), ['a'])
  assert.deepEqual(lines('!#if !env_mobile && env_chromium\na\n!#endif'), ['a'])
  assert.deepEqual(lines('x\n!#if env_safari || env_mobile\na\n!#endif'), ['x'])
  assert.deepEqual(lines('!#if env_firefox\n!#if env_chromium\na\n!#endif\n!#endif\nb'), ['b'])
})

test('resources: functions, scriptlets, trust and files', () => {
  const r = toBraveResources({
    scriptlets: [{ name: 'x.fn', aliases: [], body: 'function x(){}' }, { name: 'trusted-y.js', aliases: ['ty.js'], body: 'function y(){}', dependencies: ['x.fn'] }],
    redirects: [{ name: 'noop.js', aliases: [], body: '1', contentType: 'application/javascript' }, { name: '1x1.gif', aliases: [], body: 'R0lG', contentType: 'image/gif;base64' }],
  })
  assert.equal(r[0]!.kind.mime, 'fn/javascript')
  assert.equal(r[0]!.permission, undefined)
  assert.deepEqual([r[1]!.kind.mime, r[1]!.permission, r[1]!.dependencies], ['application/javascript', 1, ['x.fn']])
  assert.equal(Buffer.from(r[2]!.content, 'base64').toString(), '1')
  assert.deepEqual([r[3]!.kind.mime, r[3]!.content], ['image/gif', 'R0lG'])
})

test('request types and hiding rules', () => {
  assert.equal(braveType('subFrame'), 'sub_frame')
  assert.equal(braveType('script'), 'script')
  assert.equal(hideCss(['.ad', 'a{}b', '#x']), '.ad{display:none!important}\n#x{display:none!important}')
})
