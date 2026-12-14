// Reading the real Windows default-browser choice and the status labels in Settings > Über.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultState, isGusearchDefault, parseUserChoice, PROGID } from '../../src/core/defaultbrowser.ts'

test('parseUserChoice reads the ProgId from reg query output', () => {
  const out = [
    'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\UrlAssociations\\http\\UserChoice',
    '    ProgId    REG_SZ    GusearchURL',
    '',
  ].join('\r\n')
  assert.equal(parseUserChoice(out), PROGID)
})

test('parseUserChoice returns null for an error or a missing value', () => {
  assert.equal(parseUserChoice('ERROR: The system was unable to find the specified registry key or value.'), null)
  assert.equal(parseUserChoice(''), null)
  assert.equal(parseUserChoice('    Hash    REG_SZ    abc'), null)
})

test('only both associations make Gusearch the default browser', () => {
  assert.equal(isGusearchDefault(PROGID, PROGID), true)
  assert.equal(isGusearchDefault(PROGID, 'ChromeHTML'), false)
  assert.equal(isGusearchDefault(null, PROGID), false)
  assert.equal(isGusearchDefault('GusearchHTML', 'GusearchHTML'), false)
})

test('defaultState only offers the Windows settings for an installed build', () => {
  assert.equal(defaultState({ platform: 'win32', packaged: true, registered: true }).canSet, true)
  assert.equal(defaultState({ platform: 'win32', packaged: false }).canSet, false)
  assert.equal(defaultState({ platform: 'linux', packaged: true }).canSet, false)
  assert.equal(defaultState({ platform: 'win32', packaged: true, isDefault: true }).isDefault, true)
})
