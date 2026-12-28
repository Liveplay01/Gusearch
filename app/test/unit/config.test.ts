import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadConfig, patchToml, defaults } from '../../src/core/config.ts'

const shipped = readFileSync(new URL('../../defaults/config.toml', import.meta.url), 'utf8')

test('shipped default file loads clean and equals the built-in defaults', () => {
  const r = loadConfig(shipped)
  assert.deepEqual(r.issues, [])
  assert.deepEqual(r.config, defaults())
})
test('empty file gives defaults', () => {
  assert.deepEqual(loadConfig('').config, defaults())
})
test('nightly updates are opt-in and accept a boolean setting', () => {
  assert.equal(defaults().update.nightly, false)
  const r = loadConfig('[update]\nnightly = true\n')
  assert.equal(r.config.update.nightly, true)
  assert.deepEqual(r.issues, [])
})
test('valid values apply', () => {
  const r = loadConfig('[appearance]\naccent = "blue"\n[tabs]\nauto_sleep = false\nsleep_after_minutes = 5\n[keys]\nnew_tab = "Ctrl+Alt+N"')
  assert.equal(r.config.appearance.accent, 'blue')
  assert.equal(r.config.tabs.auto_sleep, false)
  assert.equal(r.config.tabs.sleep_after_minutes, 5)
  assert.equal(r.config.keys.new_tab, 'Ctrl+Alt+N')
  assert.deepEqual(r.issues, [])
})
test('a new tab can open the home address', () => {
  const r = loadConfig('[tabs]\nnew_tab = "home"\nhome = "https://example.org/start"')
  assert.equal(r.config.tabs.new_tab, 'home')
  assert.equal(r.config.tabs.home, 'https://example.org/start')
  assert.deepEqual(r.issues, [])
})
test('window glass styles accept native modes and the legacy alias', () => {
  for (const style of ['solid', 'aero', 'mica', 'acrylic', 'glass']) {
    const r = loadConfig(`[appearance]\nstyle = "${style}"\n`)
    assert.equal(r.config.appearance.style, style)
    assert.deepEqual(r.issues, [])
  }
})
test('a bad value falls back for that key only and reports its line', () => {
  const r = loadConfig('[appearance]\ntheme = "dark"\naccent = "pink"\n')
  assert.equal(r.config.appearance.theme, 'dark')
  assert.equal(r.config.appearance.accent, 'orange')
  assert.equal(r.issues.length, 1)
  assert.equal(r.issues[0]!.line, 3)
})
test('syntax error is flagged with a line', () => {
  const r = loadConfig('[appearance\ntheme = "dark"')
  assert.equal(r.syntaxError, true)
  assert.ok(r.issues[0]!.line)
})
test('unknown keys warn, bad shortcut errors', () => {
  const r = loadConfig('[nope]\nx = 1\n[appearance]\nfoo = 1\n[keys]\nnew_tab = "Ctrl+"\nbogus = "Ctrl+X"')
  const levels = r.issues.map((i) => i.level).sort()
  assert.deepEqual(levels, ['error', 'warning', 'warning', 'warning'])
  assert.equal(r.config.keys.new_tab, 'Ctrl+T')
})
test('non-https search engine is rejected', () => {
  assert.equal(loadConfig('[search]\nengine = "http://x/?q=%s"').issues.length, 1)
  assert.equal(loadConfig('[search]\nengine = "https://x/"').issues.length, 1)
})
test('patch replaces a value and keeps comments and other lines', () => {
  const out = patchToml(shipped, 'appearance', 'accent', 'blue')
  assert.match(out, /accent = "blue"\s+# orange \| blue/)
  assert.equal(out.split('\n').length, shipped.split('\n').length)
  assert.equal(loadConfig(out).config.appearance.accent, 'blue')
})
test('patch only touches the named section', () => {
  const t = '[a]\nx = 1\n[b]\nx = 2\n'
  assert.equal(patchToml(t, 'b', 'x', 9), '[a]\nx = 1\n[b]\nx = 9\n')
})
test('patch adds a missing key at the end of its section, and a missing section at the end', () => {
  assert.equal(patchToml('[a]\nx = 1\n\n[b]\ny = 2\n', 'a', 'z', true), '[a]\nx = 1\nz = true\n\n[b]\ny = 2\n')
  assert.equal(patchToml('[a]\nx = 1\n', 'c', 'k', 'v'), '[a]\nx = 1\n\n[c]\nk = "v"\n')
})
test('patch keeps CRLF line endings', () => {
  assert.equal(patchToml('[a]\r\nx = 1\r\n', 'a', 'x', 2), '[a]\r\nx = 2\r\n')
})
test('patch writes numbers and booleans as literals', () => {
  const out = patchToml(shipped, 'tabs', 'sleep_after_minutes', 0)
  assert.equal(loadConfig(out).config.tabs.sleep_after_minutes, 0)
})
