import test from 'node:test'
import assert from 'node:assert/strict'
import { packLook, unpackLook, safeLookCss } from '../../src/core/lookpack.ts'

const block = 'name = "Hallo"\ntype = "text"\nlabel = "Hallo"\nslot = "sidebar"\n'
test('pack then unpack: settings, theme, css and blocks survive; the start picture does not travel', () => {
  const p = packLook({ name: 'Nacht', appearance: { theme: 'dark', accent: 'blue', ui_scale: 90, secret_key: 'x', engine: 'y' }, startBackground: 'image', theme: { name: 'mein', css: 'body{}' }, customCss: 'a{color:red}', blocks: [{ id: 'hallo', toml: block }] })
  assert.deepEqual(Object.keys(p.appearance).sort(), ['accent', 'theme', 'ui_scale'])
  assert.equal(p.startBackground, undefined)
  const u = unpackLook(JSON.stringify(p))
  assert.equal(u.ok, true)
  if (u.ok) { assert.equal(u.pack.theme?.name, 'mein'); assert.equal(u.pack.blocks.length, 1); assert.match(u.summary, /3 Einstellungen/) }
})
test('a foreign file cannot smuggle settings outside the look keys', () => {
  const u = unpackLook(JSON.stringify({ format: 'gusearch-look', version: 1, appearance: { theme: 'dark', search_engine: 'https://evil.example/?q=%s', api_enabled: true }, blocks: [] }))
  assert.equal(u.ok && Object.keys(u.pack.appearance).join(), 'theme')
})
test('CSS that reaches the network is refused', () => {
  assert.equal(safeLookCss('body{background:url(https://evil.example/x.png)}'), false)
  assert.equal(safeLookCss('@import "https://evil.example/a.css";'), false)
  assert.equal(safeLookCss('a{background:url(data:image/png;base64,AAAA)}'), true)
  const u = unpackLook(JSON.stringify({ format: 'gusearch-look', version: 1, appearance: {}, customCss: 'a{background:url(http://x.example/t.gif)}', blocks: [] }))
  assert.equal(u.ok, false)
})
test('bad files: wrong format, bad theme name, broken block', () => {
  assert.equal(unpackLook('not json').ok, false)
  assert.equal(unpackLook('{"format":"other"}').ok, false)
  assert.equal(unpackLook(JSON.stringify({ format: 'gusearch-look', version: 1, theme: { name: '../x', css: '' } })).ok, false)
  assert.equal(unpackLook(JSON.stringify({ format: 'gusearch-look', version: 1, blocks: [{ id: 'Bad Id', toml: block }] })).ok, false)
})

test('a design carries its corner shape and switched-on style blocks', () => {
  const u = unpackLook(JSON.stringify(packLook({ name: 'x', appearance: { tab_radius: 0, liquid: false }, styles: ['square-controls'] })))
  assert.ok(u.ok)
  assert.deepEqual([u.pack.appearance.tab_radius, u.pack.appearance.liquid, u.pack.styles], [0, false, ['square-controls']])
  const bad = unpackLook(JSON.stringify({ format: 'gusearch-look', version: 1, styles: ['Bad Id', 3, 'serif-ui'] }))
  assert.ok(bad.ok)
  assert.deepEqual(bad.pack.styles, ['serif-ui'])
})
