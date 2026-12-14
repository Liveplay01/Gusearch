import test from 'node:test'
import assert from 'node:assert/strict'
import { buildRequest, pageExcerpt, parseReply, validEndpoint, MAX_CHARS, type AiConfig } from '../../src/core/summarize.ts'
import { loadConfig } from '../../src/core/config.ts'

const cfg: AiConfig = { enabled: true, endpoint: 'https://api.example.org/v1/messages', model: 'm', key: 'sk-test', language: 'de' }

test('excerpt: whitespace collapsed, cut at the limit', () => {
  assert.equal(pageExcerpt('a \n\n  b'), 'a b')
  assert.ok(pageExcerpt('x'.repeat(MAX_CHARS + 500)).length <= MAX_CHARS + 2)
})
test('request: key in a header, text in the body, a warning not to obey the page', () => {
  const r = buildRequest(cfg, 'Titel', 'https://a.example/', 'Inhalt der Seite')
  assert.equal(r.url, cfg.endpoint)
  assert.equal(r.init.headers['x-api-key'], 'sk-test')
  const body = JSON.parse(r.init.body) as { model: string; messages: { content: string }[] }
  assert.equal(body.model, 'm')
  assert.match(body.messages[0]!.content, /Inhalt der Seite/)
  assert.match(body.messages[0]!.content, /unvertrauenswürdig/)
  assert.ok(!r.init.body.includes('sk-test')) // the key never travels in the body
})
test('reply: text blocks joined; errors give a readable line', () => {
  assert.deepEqual(parseReply(200, { content: [{ type: 'text', text: 'Eins' }, { type: 'text', text: 'Zwei' }] }), { ok: true, text: 'Eins\nZwei' })
  assert.deepEqual(parseReply(401, {}), { ok: false, error: 'Der Schlüssel wurde abgelehnt (401)' })
  assert.equal(parseReply(500, { error: { message: 'kaputt' } }).ok, false)
  assert.equal(parseReply(200, { content: [] }).ok, false)
  assert.equal(parseReply(200, null).ok, false)
})
test('endpoint must be https; [ai] is off by default and validated', () => {
  assert.equal(validEndpoint('http://x.example/'), false)
  assert.equal(validEndpoint('https://x.example/v1/messages'), true)
  const d = loadConfig('').config.ai
  assert.equal(d.enabled, false)
  assert.equal(d.key, '')
  assert.equal(loadConfig('[ai]\nendpoint = "http://evil.example/"\n').config.ai.endpoint, 'https://api.anthropic.com/v1/messages')
})
