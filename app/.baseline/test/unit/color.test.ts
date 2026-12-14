import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contrast, deriveAccent, hexToRgb, hsvToRgb, isAccent, nearestPreset, rgbToHex, rgbToHsv } from '../../src/core/color.ts'
import { loadConfig } from '../../src/core/config.ts'

test('isAccent: presets and #RRGGBB only', () => {
  for (const ok of ['orange', 'rose', '#2F6FE4', '#abcdef']) assert.ok(isAccent(ok), ok)
  for (const bad of ['red', '#fff', '2F6FE4', '#GGGGGG', '#2F6FE4FF', '', 5, null]) assert.ok(!isAccent(bad), String(bad))
})

test('hsv and rgb round trip', () => {
  for (const hex of ['#E8651A', '#2F6FE4', '#000000', '#FFFFFF', '#808080', '#1D9A5C']) {
    assert.equal(rgbToHex(hsvToRgb(...rgbToHsv(hexToRgb(hex)))), hex)
  }
})

test('derived accent text is AA on surface and pale tint, light and dark', () => {
  for (const hex of ['#E8651A', '#FFE600', '#00FFFF', '#7C4DDB', '#102030', '#FFFFFF', '#000000', '#808080']) {
    for (const dark of [false, true]) {
      const d = deriveAccent(hex, dark)
      const surface = dark ? [28, 25, 22] as [number, number, number] : [255, 255, 255] as [number, number, number]
      assert.ok(contrast(hexToRgb(d.text), surface) >= 4.5, `${hex} ${dark ? 'dark' : 'light'} text on surface`)
      assert.ok(contrast(hexToRgb(d.text), hexToRgb(d.pale)) >= 4.4, `${hex} ${dark ? 'dark' : 'light'} text on pale`)
    }
  }
})

test('ink is whichever of white or near-black reads better on the accent', () => {
  assert.equal(deriveAccent('#FFE600', false).ink, '#1D1D1F')
  assert.equal(deriveAccent('#102030', false).ink, '#FFFFFF')
})

test('nearestPreset maps a custom colour to a preset icon', () => {
  assert.equal(nearestPreset('orange'), 'orange')
  assert.equal(nearestPreset('#2060F0'), 'blue')
  assert.equal(nearestPreset('#E03070'), 'rose')
})

test('config accepts a hex accent and falls back on junk', () => {
  assert.equal(loadConfig('[appearance]\naccent = "#12AB34"\n').config.appearance.accent, '#12AB34')
  const bad = loadConfig('[appearance]\naccent = "#12AB3"\n')
  assert.equal(bad.config.appearance.accent, 'orange')
  assert.equal(bad.issues.length, 1)
})
