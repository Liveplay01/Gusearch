import test from 'node:test'
import assert from 'node:assert/strict'
import { apiCommands, canRunViaApi } from '../../src/core/apicommands.ts'
import { ALL_COMMANDS } from '../../src/core/commands.ts'

test('the API offers browsing commands and withholds destructive or system ones', () => {
  const ids = apiCommands(ALL_COMMANDS).map((c) => c.id)
  for (const ok of ['reader', 'split', 'mute_all', 'close_duplicates', 'new_tab', 'reload']) assert.ok(ids.includes(ok), ok)
  for (const bad of ['clear_history', 'clear_data', 'clear_site', 'wipe', 'default_browser', 'toggle_vpn', 'open_config', 'devtools', 'import_bookmarks']) assert.ok(!ids.includes(bad), bad)
})
test('canRunViaApi agrees with the list; unknown ids are refused', () => {
  assert.equal(canRunViaApi('reader', ALL_COMMANDS), true)
  assert.equal(canRunViaApi('clear_data', ALL_COMMANDS), false)
  assert.equal(canRunViaApi('no_such', ALL_COMMANDS), false)
})
