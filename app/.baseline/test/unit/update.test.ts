import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isNewer, newerRelease, parseVersion, releaseApi, validRepo } from '../../src/core/update.ts'

test('versions parse with or without v and suffix', () => {
  assert.deepEqual(parseVersion('v1.2.3'), [1, 2, 3])
  assert.deepEqual(parseVersion('0.2'), [0, 2, 0])
  assert.deepEqual(parseVersion('1.0.0-beta.1'), [1, 0, 0])
  assert.equal(parseVersion('latest'), null)
  assert.equal(parseVersion(''), null)
})

test('isNewer compares numbers, not strings', () => {
  assert.equal(isNewer('0.10.0', '0.9.0'), true)
  assert.equal(isNewer('v1.0.0', '0.9.9'), true)
  assert.equal(isNewer('0.1.0', '0.1.0'), false)
  assert.equal(isNewer('0.0.9', '0.1.0'), false)
  assert.equal(isNewer('kaputt', '0.1.0'), false)
})

test('repo names are checked before they reach a URL', () => {
  assert.equal(validRepo('Liveplay01/Gusearch'), true)
  assert.equal(validRepo('a/b/c'), false)
  assert.equal(validRepo('evil.com/../x?y'), false)
  assert.equal(validRepo(''), false)
  assert.equal(releaseApi('a/b'), 'https://api.github.com/repos/a/b/releases/latest')
})

test('newerRelease: only a newer, final release; the link stays on the repo', () => {
  const r = 'Liveplay01/Gusearch'
  const rel = { tag_name: 'v0.2.0', html_url: 'https://github.com/Liveplay01/Gusearch/releases/tag/v0.2.0', name: 'Zwei' }
  assert.deepEqual(newerRelease(rel, '0.1.0', r), { version: '0.2.0', url: rel.html_url, name: 'Zwei' })
  assert.equal(newerRelease(rel, '0.2.0', r), null)
  assert.equal(newerRelease({ ...rel, prerelease: true }, '0.1.0', r), null)
  assert.equal(newerRelease({ ...rel, draft: true }, '0.1.0', r), null)
  assert.equal(newerRelease({ message: 'Not Found' }, '0.1.0', r), null)
  assert.equal(newerRelease(null, '0.1.0', r), null)
  assert.equal(newerRelease({ ...rel, html_url: 'https://evil.example/x' }, '0.1.0', r)?.url, 'https://github.com/Liveplay01/Gusearch/releases/latest')
})
