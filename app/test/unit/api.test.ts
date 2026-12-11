import { test } from 'node:test'
import assert from 'node:assert/strict'
import { authorize, tokenFrom } from '../../src/core/apiauth.ts'
import { failure, handleRpc, text, type Tool } from '../../src/core/mcp.ts'

const TOKEN = 'a'.repeat(64)
const good = { host: '127.0.0.1:7788', authorization: `Bearer ${TOKEN}` }

test('authorize: right host and token pass', () => {
  assert.deepEqual(authorize(good, 7788, TOKEN), { ok: true })
  assert.deepEqual(authorize({ ...good, host: 'LOCALHOST:7788' }, 7788, TOKEN), { ok: true })
})

test('authorize: foreign host (DNS rebinding) is refused before the token is looked at', () => {
  const v = authorize({ ...good, host: 'evil.example:7788' }, 7788, TOKEN)
  assert.equal(v.ok, false)
  assert.equal(!v.ok && v.status, 421)
  assert.equal(authorize({ authorization: good.authorization }, 7788, TOKEN).ok, false)
  assert.equal(authorize({ ...good, host: '127.0.0.1:9999' }, 7788, TOKEN).ok, false)
})

test('authorize: any Origin header means a web page is calling, so it is refused even with the right token', () => {
  const v = authorize({ ...good, origin: 'https://example.org' }, 7788, TOKEN)
  assert.equal(!v.ok && v.status, 403)
})

test('authorize: missing, wrong or empty tokens are 401', () => {
  for (const authorization of [undefined, '', 'Bearer', 'Bearer wrong', `Basic ${TOKEN}`, `Bearer ${TOKEN}x`]) {
    const v = authorize({ host: good.host, authorization }, 7788, TOKEN)
    assert.equal(!v.ok && v.status, 401, String(authorization))
  }
  assert.equal(authorize({ host: good.host, authorization: 'Bearer x' }, 7788, '').ok, false) // no token configured: nothing passes
})

test('tokenFrom makes 64 hex characters from 32 bytes', () => {
  assert.match(tokenFrom(new Uint8Array(32).fill(255)), /^f{64}$/)
  assert.match(tokenFrom(new Uint8Array(32)), /^0{64}$/)
})

const tools: Tool[] = [
  { name: 'echo', description: 'echo', inputSchema: { type: 'object' }, run: async (a) => text(String(a.msg ?? '')) },
  { name: 'click', description: 'click', inputSchema: { type: 'object' }, control: true, run: async () => text('clicked') },
  { name: 'boom', description: 'boom', inputSchema: { type: 'object' }, run: async () => { throw new Error('kaputt') } },
]
const info = { name: 'gusearch', version: '1' }
const rpc = (method: string, params?: unknown, id: number | null = 1) => handleRpc({ jsonrpc: '2.0', id, method, params }, tools, false, info)

test('mcp: initialize answers with a version it supports and tool capability', async () => {
  const r = (await rpc('initialize', { protocolVersion: '2025-03-26' })) as { result: { protocolVersion: string; capabilities: { tools: object } } }
  assert.equal(r.result.protocolVersion, '2025-03-26')
  assert.ok(r.result.capabilities.tools)
  const fallback = (await rpc('initialize', { protocolVersion: '1999-01-01' })) as { result: { protocolVersion: string } }
  assert.equal(fallback.result.protocolVersion, '2025-06-18')
})

test('mcp: control tools stay hidden and uncallable until control is on', async () => {
  const list = (await rpc('tools/list')) as { result: { tools: { name: string }[] } }
  assert.deepEqual(list.result.tools.map((t) => t.name), ['echo', 'boom'])
  const call = (await rpc('tools/call', { name: 'click' })) as { error: { code: number } }
  assert.equal(call.error.code, -32602)
  const on = (await handleRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, tools, true, info)) as { result: { tools: unknown[] } }
  assert.equal(on.result.tools.length, 3)
})

test('mcp: tools/call returns the result; a throwing tool becomes an error result, not a crash', async () => {
  const ok = (await rpc('tools/call', { name: 'echo', arguments: { msg: 'hi' } })) as { result: { content: { text: string }[] } }
  assert.equal(ok.result.content[0]!.text, 'hi')
  const bad = (await rpc('tools/call', { name: 'boom' })) as { result: { isError: boolean; content: { text: string }[] } }
  assert.equal(bad.result.isError, true)
  assert.equal(bad.result.content[0]!.text, 'kaputt')
  assert.equal(failure('x').isError, true)
})

test('mcp: notifications get no answer; garbage and unknown methods get errors', async () => {
  assert.equal(await handleRpc({ jsonrpc: '2.0', method: 'notifications/initialized' }, tools, false, info), null)
  assert.equal(((await handleRpc('nope', tools, false, info)) as { error: { code: number } }).error.code, -32600)
  assert.equal(((await handleRpc([], tools, false, info)) as { error: { code: number } }).error.code, -32600)
  assert.equal(((await rpc('nothing/here')) as { error: { code: number } }).error.code, -32601)
  assert.deepEqual(((await rpc('ping')) as { result: object }).result, {})
})
