import test from 'node:test'
import assert from 'node:assert/strict'
import { exemptHost, isExempt, toggleExempt } from '../../src/core/exempt.ts'
import { resetTrap } from '../../src/core/defaultbrowser.ts'

test('exempt: www and case are ignored, subdomains are covered', () => {
  assert.equal(exemptHost('https://WWW.Example.com/a?b'), 'example.com')
  assert.equal(exemptHost('not a url'), '')
  assert.ok(isExempt('https://shop.example.com/x', ['example.com']))
  assert.ok(!isExempt('https://notexample.com/', ['example.com']))
  assert.ok(!isExempt('about:blank', ['example.com']))
})

test('exempt: toggle adds, removes, rejects junk and stays bounded', () => {
  assert.deepEqual(toggleExempt([], 'www.Example.com'), ['example.com'])
  assert.deepEqual(toggleExempt(['example.com'], 'example.com'), [])
  assert.deepEqual(toggleExempt(['a.com'], 'bad host!'), ['a.com'])
  const many = Array.from({ length: 500 }, (_, i) => `h${i}.com`)
  const next = toggleExempt(many, 'new.com')
  assert.equal(next.length, 500)
  assert.equal(next.at(-1), 'new.com')
})

test('default browser reset trap: warns only after having been the default', () => {
  assert.deepEqual(resetTrap(false, true), { remember: true, warn: false })
  assert.deepEqual(resetTrap(true, true), { remember: true, warn: false })
  assert.deepEqual(resetTrap(true, false), { remember: false, warn: true })
  assert.deepEqual(resetTrap(false, false), { remember: false, warn: false })
})

import { drmService } from '../../src/core/drm.ts'
test('drm: recognises streaming services and their subdomains, nothing else', () => {
  assert.equal(drmService('https://www.netflix.com/browse'), 'Netflix')
  assert.equal(drmService('https://open.spotify.com/track/1'), 'Spotify')
  assert.equal(drmService('https://notnetflix.com/'), null)
  assert.equal(drmService('https://example.org/netflix.com'), null)
  assert.equal(drmService('garbage'), null)
})

import vm from 'node:vm'
import { shieldPage } from '../../src/preload/shieldpage.ts'
// The shield is shipped to pages as text, so the test runs it that way too, in a context with just enough of a browser.
function pageWith(origin: string): vm.Context {
  const ctx: Record<string, unknown> = {}
  vm.createContext(ctx)
  vm.runInContext(`
    class Navigator { get hardwareConcurrency() { return 32 } }
    globalThis.Navigator = Navigator; globalThis.navigator = new Navigator()
    class WebGLRenderingContext { getParameter(p) { return 'real-' + p } }
    globalThis.WebGLRenderingContext = WebGLRenderingContext
    class CanvasRenderingContext2D { getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(100) } } }
    globalThis.CanvasRenderingContext2D = CanvasRenderingContext2D
    globalThis.location = { origin: ${JSON.stringify(origin)} }
  `, ctx)
  vm.runInContext(`(${shieldPage.toString()})(12345)`, ctx)
  return ctx
}
test('shield: shared hardware, generic GPU, other values untouched', () => {
  const c = pageWith('https://a.example')
  assert.equal(vm.runInContext('navigator.hardwareConcurrency', c), 4)
  assert.equal(vm.runInContext('new WebGLRenderingContext().getParameter(0x9245)', c), 'Google Inc.')
  assert.equal(vm.runInContext('new WebGLRenderingContext().getParameter(7)', c), 'real-7')
})
test('shield: canvas noise is small, repeatable on one site and different on another', () => {
  const read = (origin: string) => JSON.parse(vm.runInContext('JSON.stringify(Array.from(new CanvasRenderingContext2D().getImageData(0, 0, 64, 64).data))', pageWith(origin)) as string) as number[]
  const a1 = read('https://a.example'), a2 = read('https://a.example'), b = read('https://b.example')
  assert.deepEqual(a1, a2)
  assert.notDeepEqual(a1, b)
  assert.ok(a1.some((v) => v !== 100), 'some pixel changed')
  assert.ok(a1.every((v) => v === 100 || v === 101), 'only the lowest bit moves')
})
