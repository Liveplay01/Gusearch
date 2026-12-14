import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveInput } from '../../src/core/address.ts'
import { defaults, migrateDefaults, restoreTabsByDefault } from '../../src/core/config.ts'
import { BUILTIN_KEYWORDS } from '../../src/core/keywords.ts'
import { listsDue, looksLikeList } from '../../src/core/lists.ts'
import { parseLoginCsv } from '../../src/core/passwords.ts'

const go = (s: string) => resolveInput(s, 'https://s.example/?q=%s', true, BUILTIN_KEYWORDS)?.url

test('bangs go to DuckDuckGo, a keyword of the same name is answered directly', () => {
  assert.equal(go('!w katzen'), 'https://duckduckgo.com/?q=!w%20katzen')
  assert.equal(go('katzen !w'), 'https://duckduckgo.com/?q=!w%20katzen')
  assert.equal(go('!yt katzen'), 'https://www.youtube.com/results?search_query=katzen')
  assert.equal(go('wow! super'), 'https://s.example/?q=wow!%20super')
})

test('a password export with quoted fields, and lines without a usable address left out', () => {
  const csv = 'name,url,username,password\r\n"A, B",https://a.example/login,me,"p""w,\nx"\r\nx,android://app,me,pw\r\ny,https://b.example,me,\r\n'
  assert.deepEqual(parseLoginCsv(csv), [{ origin: 'https://a.example', user: 'me', password: 'p"w,\nx' }])
  assert.equal(parseLoginCsv('a,b\n1,2'), null)
})

test('a list download must look like a list, and is due after two days', () => {
  assert.equal(looksLikeList('[Adblock Plus 2.0]\n' + '||ad.example^\n'.repeat(100)), true)
  assert.equal(looksLikeList('<!doctype html>' + 'x'.repeat(2000)), false)
  assert.equal(listsDue(0, 3 * 86_400_000), true)
  assert.equal(listsDue(0, 86_400_000), false)
})

test('the old default lines become the new ones, an edited line stays', () => {
  assert.equal(migrateDefaults('fingerprint_shield = false # verfälscht x'), 'fingerprint_shield = true # verfälscht x')
  assert.equal(migrateDefaults('block_third_party_cookies = false   # Cookies nur an die Seite y'), 'block_third_party_cookies = true   # Cookies nur an die Seite y')
  assert.equal(restoreTabsByDefault('restore_session = false'), 'restore_session = true')
  assert.equal(migrateDefaults('restore_session = true'), 'restore_session = true')
  assert.equal(migrateDefaults('fingerprint_shield = false\n'), 'fingerprint_shield = false\n')
  assert.equal(defaults().privacy.fingerprint_shield, true)
  assert.equal(defaults().tabs.restore_session, true)
  assert.equal(defaults().tabs.sleep_pinned, false)
  assert.equal(defaults().tabs.auto_sleep, true)
})
