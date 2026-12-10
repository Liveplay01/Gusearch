import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveInput, displayUrl, DEFAULT_ENGINE } from '../../src/core/address.ts'

const url = (s: string, up = true) => resolveInput(s, DEFAULT_ENGINE, up)

test('empty input resolves to nothing', () => {
  assert.equal(url('   '), null)
})
test('bare domain gets https', () => {
  assert.deepEqual(url('gustaff.dev'), { kind: 'url', url: 'https://gustaff.dev/' })
  assert.equal(url('example.com/a?b=1')?.url, 'https://example.com/a?b=1')
})
test('http is upgraded, except local hosts', () => {
  assert.equal(url('http://example.com')?.url, 'https://example.com/')
  assert.equal(url('http://localhost:3000/x')?.url, 'http://localhost:3000/x')
  assert.equal(url('http://192.168.1.5')?.url, 'http://192.168.1.5/')
  assert.equal(url('http://example.com', false)?.url, 'http://example.com/')
})
test('localhost, ip and host:port are urls over http', () => {
  assert.equal(url('localhost:5173')?.url, 'http://localhost:5173/')
  assert.equal(url('127.0.0.1:8080/x')?.url, 'http://127.0.0.1:8080/x')
  assert.equal(url('10.0.0.2')?.url, 'http://10.0.0.2/')
})
test('words and sentences search', () => {
  assert.equal(url('wetter wuppertal')?.kind, 'search')
  assert.equal(url('wetter')?.url, 'https://duckduckgo.com/?q=wetter')
  assert.equal(url('a b&c')?.url, 'https://duckduckgo.com/?q=a%20b%26c')
})
test('javascript: and data: are never opened, they become searches', () => {
  assert.equal(url('javascript:alert(1)')?.kind, 'search')
  assert.equal(url('data:text/html,<b>x')?.kind, 'search')
})
test('file and about are allowed', () => {
  assert.equal(url('about:blank')?.url, 'about:blank')
  assert.equal(url('file:///C:/x.html')?.kind, 'url')
})
test('custom engine template, fallback when %s missing', () => {
  assert.equal(resolveInput('x y', 'https://s.example/?q=%s')?.url, 'https://s.example/?q=x%20y')
  assert.equal(resolveInput('x', 'https://broken')?.url, 'https://duckduckgo.com/?q=x')
})
test('displayUrl strips scheme and www', () => {
  assert.equal(displayUrl('https://www.example.org/konfiguration?x=1'), 'example.org/konfiguration?x=1')
  assert.equal(displayUrl('https://example.org/'), 'example.org')
  assert.equal(displayUrl('about:blank'), '')
})

import { isLocal } from '../../src/core/address.ts'
test('isLocal: local http is not flagged, public http is', () => {
  assert.equal(isLocal('http://127.0.0.1:3000/'), true)
  assert.equal(isLocal('http://localhost/'), true)
  assert.equal(isLocal('file:///C:/x.html'), true)
  assert.equal(isLocal('http://example.com/'), false)
})
