import { test } from 'node:test'
import assert from 'node:assert/strict'
import { translate } from '../../src/ui/i18n.ts'

test('English UI translations fall back to the original string and German stays unchanged', () => {
  assert.equal(translate('en', 'Einstellungen'), 'Settings')
  assert.equal(translate('de', 'Einstellungen'), 'Einstellungen')
  assert.equal(translate('en', 'A user-provided title'), 'A user-provided title')
})
