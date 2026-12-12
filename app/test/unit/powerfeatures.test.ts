import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluateCommandBar } from '../../src/core/calc.ts'
import { qrSvg } from '../../src/core/qr.ts'
import { addHighlight, emptyNotes, normalizePageKey, parseNotes, removeHighlight, setPageNote } from '../../src/core/notes.ts'
import { createSnapshot, parseSnapshots } from '../../src/core/snapshots.ts'
import { suggest } from '../../src/core/suggest.ts'
import { History, Bookmarks } from '../../src/core/history.ts'
import { addSpace, parseWorkspace, toggleSpaceIsolation } from '../../src/core/spaces.ts'
import { rulesFor } from '../../src/core/sites.ts'
import { INVOKE_CHANNELS, type TabInfo } from '../../src/shared/types.ts'

test('IPC invoke channel allowlist contains no duplicate handlers', () => {
  assert.equal(new Set(INVOKE_CHANNELS).size, INVOKE_CHANNELS.length)
})

test('calc: math, percentage, hex/bin, colors, and units work offline', () => {
  assert.equal(evaluateCommandBar('24 * 15')?.value, '360')
  assert.equal(evaluateCommandBar('= (10 + 5) * 2')?.value, '30')
  assert.equal(evaluateCommandBar('15% von 200')?.value, '30')
  assert.equal(evaluateCommandBar('0xff')?.value, '255')
  assert.equal(evaluateCommandBar('255 in hex')?.value, '0xFF')
  assert.equal(evaluateCommandBar('10 in bin')?.value, '0b1010')
  assert.equal(evaluateCommandBar('#E8651A')?.value, 'rgb(232, 101, 26)')
  assert.equal(evaluateCommandBar('rgb(232, 101, 26)')?.value, '#E8651A')
  assert.equal(evaluateCommandBar('32px in rem')?.value, '2 rem')
  assert.equal(evaluateCommandBar('25 c in f')?.value, '77 °F')
  // Normal hostnames/words must not trigger calculator
  assert.equal(evaluateCommandBar('example.com'), null)
  assert.equal(evaluateCommandBar('127.0.0.1'), null)
  assert.equal(evaluateCommandBar('42'), null)
})

test('qr: generates valid SVG for URLs and rejects oversized payloads', () => {
  const svg = qrSvg('https://example.org/hello')
  assert.ok(svg && svg.startsWith('<svg') && svg.includes('<path'))
  assert.equal(qrSvg('https://example.org/' + 'a'.repeat(400)), null)
})

test('notes: highlights and per-page notes normalize URLs and survive parse', () => {
  let s = emptyNotes()
  const r = addHighlight(s, 'https://example.org/post?id=1#top', 'Wichtiger Satz', 100)
  assert.ok(r)
  s = r.store
  assert.equal(addHighlight(s, 'https://example.org/post?id=1', 'Wichtiger Satz', 101), null)
  s = setPageNote(s, 'https://example.org/post?id=1#sec', 'Eigene Notiz', 102)
  const key = normalizePageKey('https://example.org/post?id=1#x')
  assert.equal(s.pages[key]?.note, 'Eigene Notiz')
  assert.equal(s.pages[key]?.highlights.length, 1)
  const parsed = parseNotes(JSON.parse(JSON.stringify(s)))
  assert.equal(parsed.pages[key]?.highlights[0]?.text, 'Wichtiger Satz')
  s = removeHighlight(parsed, 'https://example.org/post?id=1', r.highlight.id)
  assert.equal(s.pages[key]?.highlights.length, 0)
})

test('snapshots: create and parse filter non-http tabs', () => {
  const snap = createSnapshot('Recherche', [
    { url: 'about:blank', title: '' },
    { url: 'https://example.org', title: 'Example' },
    { url: 'https://docs.example.org', title: 'Docs' },
  ], 1000)
  assert.ok(snap)
  assert.equal(snap.tabs.length, 2)
  const parsed = parseSnapshots(JSON.parse(JSON.stringify([snap, { bad: true }])))
  assert.equal(parsed.length, 1)
  assert.equal(parsed[0]?.name, 'Recherche')
})

test('suggest: full-text tab content search and ? prefix find matching tabs with snippet', () => {
  const history = new History()
  const bookmarks = new Bookmarks()
  const tabs: TabInfo[] = [
    { id: 1, url: 'https://news.example/', title: 'Startseite', sleeping: false, audible: false, loading: false, spaceId: 's1', priv: false },
    { id: 2, url: 'https://blog.example/', title: 'Artikel', customTitle: 'Leseliste', sleeping: false, audible: false, loading: false, spaceId: 's1', priv: false },
  ]
  const tabText = { 1: 'Heute gibt es viele Neuigkeiten.', 2: 'Ein tiefer Einblick in Quantencomputing und Fehlerkorrektur.' }
  const res = suggest('Quantencomputing', { tabs, history, bookmarks, engine: 'https://duckduckgo.com/?q=%s', httpsUpgrade: true, tabText, now: 10 })
  const tabHit = res.find((r) => r.kind === 'tab')
  assert.equal(tabHit?.tabId, 2)
  assert.equal(tabHit?.title, 'Leseliste')
  assert.match(tabHit?.snippet ?? '', /Quantencomputing/)

  const onlyTabs = suggest('? Quantencomputing', { tabs, history, bookmarks, engine: 'https://duckduckgo.com/?q=%s', httpsUpgrade: true, tabText, now: 10 })
  assert.equal(onlyTabs.length, 1)
  assert.equal(onlyTabs[0]?.tabId, 2)

  const calcRows = suggest('12 * 12', { tabs, history, bookmarks, engine: 'https://duckduckgo.com/?q=%s', httpsUpgrade: true, tabText, now: 10 })
  assert.equal(calcRows[0]?.kind, 'calc')
  assert.equal(calcRows[0]?.title, '144')
})

test('spaces: isolation flag toggles and persists', () => {
  let w = addSpace({ spaces: [{ id: 's1', name: 'Alltag' }], pins: [] }, 'Arbeit')!.w
  w = toggleSpaceIsolation(w, 's2')
  assert.equal(w.spaces.find((s) => s.id === 's2')?.isolated, true)
  const parsed = parseWorkspace(JSON.parse(JSON.stringify(w)))
  assert.equal(parsed.spaces.find((s) => s.id === 's2')?.isolated, true)
})

test('sites: js and ua presets resolve properly', () => {
  const r = rulesFor('https://m.example.com/a', [{ match: 'example.com', js: false, ua: 'mobile' }])
  assert.equal(r.js, false)
  assert.match(r.ua ?? '', /Mobile/)
})

// Scanners read the mask from these 15 bits first: in the wrong place the whole code is unreadable.
test('qr: both copies of the format information sit where a scanner looks', () => {
  const valid = [0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976] // level L, masks 0 to 7
  for (const text of ['https://example.org/hello', 'http://192.168.178.23:54321/AbCdEfGhIjKlMnOpQrStUv', 'https://example.org/' + 'x'.repeat(200)]) {
    const svg = qrSvg(text)!
    const dark = new Set([...svg.matchAll(/M(\d+),(\d+)h1v1h-1z/g)].map((m) => `${Number(m[2]) - 4},${Number(m[1]) - 4}`))
    const n = Number(/viewBox="0 0 (\d+)/.exec(svg)![1]) - 8
    const read = (cells: [number, number][]) => cells.reduce((v, [r, c], i) => v | (dark.has(`${r},${c}`) ? 1 << i : 0), 0)
    const first: [number, number][] = [[0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [7, 8], [8, 8], [8, 7], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0]]
    const second: [number, number][] = Array.from({ length: 15 }, (_, i) => (i < 8 ? [8, n - 1 - i] : [n - 15 + i, 8]))
    assert.ok(valid.includes(read(first)), text)
    assert.equal(read(second), read(first), text)
  }
})
