import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEAD_PROXY, effectiveProxy, parseTorLine, torBundle, torrc, TOR_VERSION, validCountry, vpnProxy } from '../../src/core/vpn.ts'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Vpn } from '../../src/main/vpn.ts'
import { loadConfig, defaults } from '../../src/core/config.ts'
import { proxyConfig } from '../../src/core/proxy.ts'

test('VPN is off by default', () => {
  assert.equal(defaults().privacy.vpn, false)
  assert.equal(defaults().privacy.vpn_country, '')
})

test('VPN off leaves the user proxy alone', () => {
  assert.equal(effectiveProxy('', false, 0), '')
  assert.equal(effectiveProxy('http://p.example:8080', false, 23456), 'http://p.example:8080')
})

test('VPN on routes through the local tunnel, over the user proxy', () => {
  assert.equal(effectiveProxy('http://p.example:8080', true, 23456), 'socks5://127.0.0.1:23456')
  assert.equal(vpnProxy(9150), 'socks5://127.0.0.1:9150')
  assert.deepEqual(proxyConfig(vpnProxy(9150)), { mode: 'fixed_servers', proxyRules: 'socks5://127.0.0.1:9150' })
})

test('VPN on without a tunnel fails closed instead of leaking', () => {
  assert.equal(effectiveProxy('', true, 0), DEAD_PROXY)
  assert.equal(effectiveProxy('http://p.example:8080', true, 0), DEAD_PROXY)
})

test('torrc: loopback only, no control port, optional exit country', () => {
  const rc = torrc({ port: 23456, dataDir: 'C:\\Users\\x\\vpn\\data', country: '', ownerPid: 42 })
  assert.match(rc, /^SocksPort 127\.0\.0\.1:23456$/m)
  assert.match(rc, /^ControlPort 0$/m)
  assert.match(rc, /^DataDirectory "C:\/Users\/x\/vpn\/data"$/m)
  assert.match(rc, /^__OwningControllerProcess 42$/m)
  assert.doesNotMatch(rc, /ExitNodes/)
  const de = torrc({ port: 1, dataDir: '/d', country: 'de' })
  assert.match(de, /^ExitNodes \{de\}$/m)
  assert.match(de, /^StrictNodes 1$/m)
})

test('country codes: empty or known only', () => {
  for (const ok of ['', 'de', 'nl', 'us']) assert.equal(validCountry(ok), true, ok)
  for (const bad of ['xx', 'DE', 'de}', '{de},{fr}', 5, null]) assert.equal(validCountry(bad), false, String(bad))
})

test('country in config.toml is validated, the bad value falls back', () => {
  assert.equal(loadConfig('[privacy]\nvpn = true\nvpn_country = "nl"').config.privacy.vpn_country, 'nl')
  const bad = loadConfig('[privacy]\nvpn_country = "{de}"')
  assert.equal(bad.config.privacy.vpn_country, '')
  assert.ok(bad.issues.some((i) => i.message.startsWith('privacy.vpn_country')))
})

test('Tor log lines', () => {
  assert.deepEqual(parseTorLine('Dec 11 14:00:01.000 [notice] Bootstrapped 45% (loading_descriptors): Loading relay descriptors'), { kind: 'progress', percent: 45 })
  assert.deepEqual(parseTorLine('Dec 11 14:00:09.000 [notice] Bootstrapped 100% (done): Done'), { kind: 'progress', percent: 100 })
  assert.equal(parseTorLine('Dec 11 14:00:00.000 [notice] Tor 0.4.9.5 running on Windows'), null)
  const e = parseTorLine('Dec 11 14:00:00.000 [warn] Could not bind to 127.0.0.1:23456: Address already in use')
  assert.equal(e?.kind, 'error')
})

test('torBundle: pinned download per platform', () => {
  const b = torBundle('win32', 'x64')!
  assert.match(b.url, /^https:\/\/dist\.torproject\.org\/torbrowser\/.+\/tor-expert-bundle-windows-x86_64-.+\.tar\.gz$/)
  assert.match(b.sha256, /^[0-9a-f]{64}$/)
  assert.equal(torBundle('freebsd', 'x64'), null)
  assert.equal(torBundle('win32', 'ia32'), null)
})

test('a downloaded Tor bundle older than the pinned one is not used', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gus-tor-'))
  try {
    mkdirSync(join(dir, 'bundle', 'tor'), { recursive: true })
    writeFileSync(join(dir, 'bundle', 'tor', process.platform === 'win32' ? 'tor.exe' : 'tor'), '')
    const vpn = () => new Vpn(join(dir, 'none'), dir, () => {})
    assert.equal(vpn().available(), false) // from before the version stamp
    writeFileSync(join(dir, 'bundle', 'version'), TOR_VERSION)
    assert.equal(vpn().available(), true)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
