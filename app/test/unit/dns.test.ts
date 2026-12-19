import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hostResolver } from '../../src/core/proxy.ts'
import { loadConfig } from '../../src/core/config.ts'

test('secure DNS: auto is the default, a named provider is strict', () => {
  assert.deepEqual(hostResolver(loadConfig('').config.privacy.secure_dns), { secureDnsMode: 'automatic', secureDnsServers: [] })
  assert.equal(hostResolver('off').secureDnsMode, 'off')
  assert.deepEqual(hostResolver('quad9'), { secureDnsMode: 'secure', secureDnsServers: ['https://dns.quad9.net/dns-query'] })
  assert.equal(loadConfig('[privacy]\nsecure_dns = "google"\n').config.privacy.secure_dns, 'auto')
})
