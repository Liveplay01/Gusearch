import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bypassFor, parseSites, siteHost, validSiteList } from '../../src/core/certs.ts'
import { roundedCorners } from '../../src/core/geometry.ts'

test('certificate exceptions: hosts, IPs and local names; exact host only', () => {
  assert.equal(siteHost('https://www.Example.com:8443/pfad'), 'example.com')
  assert.deepEqual(parseSites('nas, 192.168.0.1, [::1]:8080, localhost'), ['nas', '192.168.0.1', '[::1]', 'localhost'])
  assert.equal(siteHost('zwei worte'), '')
  assert.equal(validSiteList(''), true)
  assert.equal(validSiteList('router.local, nas,'), true)
  assert.equal(validSiteList('a b'), false)
  assert.equal(parseSites('example.com').includes(siteHost('https://sub.example.com')), false)
})

test('what the error page offers', () => {
  assert.equal(bypassFor('ERR_CERT_AUTHORITY_INVALID', 'https://a.de/'), 'cert')
  assert.equal(bypassFor('ERR_SSL_PROTOCOL_ERROR', 'https://a.de/'), 'http')
  assert.equal(bypassFor('ERR_NAME_NOT_RESOLVED', 'https://a.de/'), undefined)
  assert.equal(bypassFor('ERR_CERT_DATE_INVALID', 'http://a.de/'), undefined)
})

test('a corner is round only between two edges of the frame or a panel', () => {
  assert.deepEqual(roundedCorners('top left'), ['tl'])
  assert.deepEqual(roundedCorners('top left right'), ['tl', 'tr'])
  assert.deepEqual(roundedCorners(''), [])
})
