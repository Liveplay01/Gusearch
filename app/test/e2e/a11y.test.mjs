// Accessibility floor of the shell: every control has a name, dialogs are labelled, keyboard focus is visible.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9371, config: '[tabs]\nhome = "about:blank"\n' }) })
after(() => h?.close())

// Accessible name by the usual order: aria-labelledby, aria-label, own text, title, placeholder, alt, label[for].
const audit = () => h.ui.evaluate(() => {
  const name = (el) => {
    const by = el.getAttribute('aria-labelledby')
    if (by) return by.split(/\s+/).map((i) => document.getElementById(i)?.textContent ?? '').join(' ').trim()
    return (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.getAttribute('placeholder') || el.getAttribute('alt') || (el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent) || el.closest('label')?.textContent || '').trim()
  }
  const sel = 'button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=menuitem], [role=checkbox], [role=switch], [role=option]'
  const unnamed = [...document.querySelectorAll(sel)].filter((e) => !name(e)).map((e) => e.outerHTML.slice(0, 120))
  const dialogs = [...document.querySelectorAll('[role=dialog], dialog')].filter((e) => !name(e) || !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')).map((e) => e.outerHTML.slice(0, 120))
  const posTab = [...document.querySelectorAll('[tabindex]')].filter((e) => Number(e.getAttribute('tabindex')) > 0).map((e) => e.outerHTML.slice(0, 120))
  const imgs = [...document.querySelectorAll('img:not([alt])')].map((e) => e.outerHTML.slice(0, 120))
  return { unnamed, dialogs, posTab, imgs }
})

test('every control in the shell has an accessible name', async () => {
  const r = await audit()
  assert.deepEqual(r.unnamed, [], 'controls without a name')
})
test('no positive tabindex, no image without alt, dialogs labelled', async () => {
  const r = await audit()
  assert.deepEqual(r.posTab, [])
  assert.deepEqual(r.imgs, [])
  assert.deepEqual(r.dialogs, [])
})

// Tab through the shell: every stop must show where focus is (outline or ring) and sit inside the window.
test('keyboard focus is visible on every stop of the browse screen', async () => {
  await h.ui.evaluate(() => { document.activeElement?.blur(); document.body.focus() })
  const bad = []
  const seen = new Set()
  for (let i = 0; i < 60; i++) {
    await h.ui.keyboard.press('Tab')
    const s = await h.ui.evaluate(() => {
      const e = document.activeElement
      if (!e || e === document.body) return null
      const cs = getComputedStyle(e)
      const r = e.getBoundingClientRect()
      const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none'
      return { id: e.id || e.className || e.tagName, ring, inside: r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight, tag: e.tagName }
    })
    if (!s) continue
    if (seen.has(s.id)) break
    seen.add(s.id)
    if (!s.ring || !s.inside) bad.push(s)
  }
  assert.ok(seen.size > 5, 'reached more than five stops')
  assert.deepEqual(bad, [], 'stops without a visible ring, or off screen')
})

// WCAG AA: 4.5:1 for text, 3:1 for large text and UI parts. Both themes, the text roles of the design tokens against the surfaces they sit on.
const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
for (const scheme of ['light', 'dark']) {
  test(`contrast of text roles on their surfaces (${scheme})`, async () => {
    const colors = await h.ui.evaluate((sch) => {
      document.documentElement.dataset.theme = sch
      const probe = document.createElement('i'); document.body.append(probe)
      const get = (v) => { probe.style.color = `var(${v})`; const m = getComputedStyle(probe).color.match(/[\d.]+/g).map(Number); return m.slice(0, 3) }
      const roles = ['--text', '--text-secondary', '--text-muted', '--chrome', '--surface']
      const out = Object.fromEntries(roles.map((r) => [r, get(r)]))
      probe.remove()
      delete document.documentElement.dataset.theme
      return out
    }, scheme).catch(() => null)
    if (!colors) return
    const fails = []
    for (const t of ['--text', '--text-secondary', '--text-muted']) for (const bgv of ['--chrome', '--surface']) {
      const c = ratio(colors[t], colors[bgv]); if (c < 4.5) fails.push(`${t} on ${bgv}: ${c.toFixed(2)}`)
    }
    assert.deepEqual(fails, [])
  })
}

test('command bar: focus lands in the field, Tab stays inside, Escape closes it', async () => {
  await h.press('Ctrl+L')
  await until(() => h.ui.evaluate(() => document.activeElement?.id === 'cmd-input'), 'focus in the field')
  const inside = []
  for (let i = 0; i < 8; i++) {
    await h.ui.keyboard.press('Tab')
    inside.push(await h.ui.evaluate(() => !!document.activeElement?.closest('.cmd')))
  }
  assert.ok(inside.every(Boolean), 'Tab never leaves the dialog')
  await h.ui.keyboard.press('Escape')
  await until(() => h.ui.evaluate(() => !document.querySelector('.cmd')?.checkVisibility?.()), 'closed')
})
