import { test } from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { phonePage, pickLanHost, type PhoneData } from '../../src/core/phone.ts'
import { PhoneServer } from '../../src/main/phone.ts'
import { apiCommands } from '../../src/core/apicommands.ts'
import { ALL_COMMANDS } from '../../src/core/commands.ts'

const v4 = (address: string, internal = false) => ({ family: 'IPv4', address, internal })
const data: PhoneData = { tabs: [{ url: 'https://example.org/a', title: '<script>"x"' }, { url: 'about:blank', title: 'leer' }], pins: [], later: [], bookmarks: [] }

test('pickLanHost: home network first, never public, loopback or virtual adapters', () => {
  assert.equal(pickLanHost({ 'vEthernet (WSL)': [v4('172.20.0.1')], Ethernet: [v4('10.0.0.5')], 'WLAN': [v4('192.168.178.23')] }), '192.168.178.23')
  assert.equal(pickLanHost({ 'VirtualBox Host-Only Network': [v4('192.168.56.1')], Ethernet: [v4('172.16.4.2')] }), '172.16.4.2')
  assert.equal(pickLanHost({ Loopback: [v4('127.0.0.1', true)], WLAN: [v4('84.12.3.4'), v4('169.254.1.1')] }), null)
})

test('phonePage: escapes titles, leaves out non-web addresses, needs no script', () => {
  const html = phonePage(data, '/t')
  assert.match(html, /&lt;script&gt;&quot;x&quot;/)
  assert.doesNotMatch(html, /<script|about:blank/)
})

test('the local API cannot open the phone connection', () => {
  assert.ok(ALL_COMMANDS.some((c) => c.id === 'phone'))
  assert.ok(!apiCommands(ALL_COMMANDS).some((c) => c.id === 'phone'))
})

const get = (url: string, host: string): Promise<number> => new Promise((resolve, reject) => {
  request(url, { headers: { host } }, (res) => { res.resume(); resolve(res.statusCode!) }).on('error', reject).end()
})
const post = (url: string, value: string) => fetch(url, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ url: value }) })

test('PhoneServer: secret path and Host are required, links are taken in, stop closes', async () => {
  const got: string[] = []
  const server = new PhoneServer({ data: () => data, receive: (u) => got.push(u) })
  const url = (await server.start('127.0.0.1'))!
  const { host, origin } = new URL(url)
  assert.equal(await server.start('127.0.0.1'), url, 'a running server keeps its secret')

  const page = await fetch(url)
  assert.equal(page.status, 200)
  assert.equal(page.headers.get('referrer-policy'), 'no-referrer')
  assert.equal((await fetch(origin)).status, 404)
  assert.equal((await fetch(`${origin}/wrong`)).status, 404)
  assert.equal(await get(url, host), 200)
  assert.equal(await get(url, 'evil.example'), 404)

  assert.equal((await post(url, 'Ein Titel https://example.org/x?y=1')).headers.get('location')!.endsWith('?s=1'), true)
  await post(url, 'example.net/z')
  for (const bad of ['javascript:alert(1)', 'file:///c:/x', 'hallo welt']) assert.equal((await post(url, bad)).headers.get('location')!.endsWith('?s=0'), true, bad)
  assert.deepEqual(got, ['https://example.org/x?y=1', 'https://example.net/z'])
  assert.equal((await post(url, 'https://example.org/' + 'a'.repeat(9000))).status, 413)
  for (let i = got.length; i < 50; i++) await post(url, `https://example.org/${i}`)
  assert.equal((await post(url, 'https://example.org/zu-viel')).status, 429)
  assert.equal(got.length, 50)

  server.stop()
  assert.equal(server.url, '')
  await assert.rejects(fetch(url))
})

test('PhoneServer: stops by itself when unused', async () => {
  const server = new PhoneServer({ data: () => data, receive: () => {} }, 40)
  const url = (await server.start('127.0.0.1'))!
  await new Promise((r) => setTimeout(r, 150))
  assert.equal(server.url, '')
  await assert.rejects(fetch(url))
})
