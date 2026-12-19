import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addGone, bundleDue, digestText, fadeStage, forgettable, formatBytes, intentOf, parseUiUsage, quietTitle, trailOf, unusedControls, validTimes } from '../../src/core/calm.ts'
import { suggest } from '../../src/core/suggest.ts'
import { Bookmarks, History } from '../../src/core/history.ts'
import { perfAdvice, perfRows, type PerfFlags } from '../../src/core/perf.ts'

const H = 3_600_000, D = 24 * H

test('counters leave the title, the title itself stays', () => {
  assert.equal(quietTitle('(12) Posteingang'), 'Posteingang')
  assert.equal(quietTitle('[3] Chat'), 'Chat')
  assert.equal(quietTitle('• Slack'), 'Slack')
  assert.equal(quietTitle('(2026) Ein Jahr in Zahlen'), 'Ein Jahr in Zahlen') // accepted: four digits look like a count
  assert.equal(quietTitle('Funktion f(2)'), 'Funktion f(2)')
  assert.equal(quietTitle('(1)'), '(1)')
})

test('a tab fades by quarters of its lifetime, of three days when it never closes', () => {
  assert.deepEqual([0, 20, 40, 60].map((h) => fadeStage(0, h * H, 0)), [0, 1, 2, 3])
  assert.equal(fadeStage(0, 7 * H, 12), 2)
})

test('intent and trail', () => {
  assert.equal(intentOf('wozu: Steuer 2026'), 'Steuer 2026')
  assert.equal(intentOf('Why:  buy a bike '), 'buy a bike')
  assert.equal(intentOf('wozu ist das gut'), null)
  const s = (u: string) => ({ url: `https://${u}.de/`, title: u })
  assert.deepEqual(trailOf([s('a'), s('b')], [s('b'), s('c'), s('d')]).map((x) => x.title), ['a', 'b', 'c'])
})

test('buttons count as unused only after thirty days of watching', () => {
  const now = 100 * D
  assert.deepEqual(unusedControls(parseUiUsage(null, now), ['ui-back'], now), [])
  const u = parseUiUsage({ since: 10 * D, used: { 'ui-back': now - D, 'ui-reload': now - 40 * D } }, now)
  assert.deepEqual(unusedControls(u, ['ui-back', 'ui-reload', 'ui-forward'], now), ['ui-reload', 'ui-forward'])
})

test('forgetting spares kept pages and is off at 0', () => {
  const v = [{ u: 'old', ts: 0 }, { u: 'kept', ts: 0 }, { u: 'new', ts: 29 * D }]
  assert.deepEqual(forgettable(v, 14, 30 * D, (u) => u === 'kept').map((x) => x.u), ['old'])
  assert.deepEqual(forgettable(v, 0, 30 * D, () => false), [])
})

test('bundle times fire once when passed, also over midnight', () => {
  const at = (h: number, m = 0, day = 5) => new Date(2026, 11, day, h, m).getTime()
  assert.equal(bundleDue('12:00,17:00', at(11, 59), at(12, 0)), true)
  assert.equal(bundleDue('12:00,17:00', at(12, 0), at(13, 0)), false)
  assert.equal(bundleDue('23:30', at(22, 0, 5), at(0, 10, 6)), true)
  assert.equal(validTimes('12:00, 17:30'), true)
  assert.equal(validTimes('25:00'), false)
})

test('digest, gone list and sizes', () => {
  assert.equal(digestText([{ host: 'a.de', title: '', ts: 0 }, { host: 'b.de', title: '', ts: 0 }, { host: 'b.de', title: '', ts: 0 }]), '3 Meldungen: b.de (2), a.de')
  assert.equal(addGone([{ url: 'https://a.de/', title: 'alt', ts: 1 }], { url: 'https://a.de/', title: 'neu', ts: 2 }).length, 1)
  assert.equal(formatBytes(2_621_440), '2,5 MB')
  assert.equal(formatBytes(2048), '2 KB')
})

test('perf: tabs sharing a process share a row, nameless processes merge', () => {
  const rows = perfRows(
    [{ pid: 1, type: 'Tab', kb: 204800, cpu: 8 }, { pid: 2, type: 'Tab', kb: 1024, cpu: 0 }, { pid: 3, type: 'Tab', kb: 1024, cpu: 0 }, { pid: 4, type: 'GPU', kb: 51200, cpu: 1 }],
    [{ pid: 1, kind: 'tab', label: 'A', tabId: 7 }, { pid: 1, kind: 'tab', label: 'B', tabId: 8 }])
  assert.deepEqual(rows.map((r) => [r.label, r.mb]), [['A', 200], ['Grafik', 50], ['Hintergrund (Erweiterungen, Worker)', 2]])
  assert.deepEqual(rows[0]!.tabs, [7, 8])
})

test('perf advice names only what would help', () => {
  const calm: PerfFlags = { autoSleep: true, fastMode: false, glass: false, liquid: true, vpn: false, blocker: true, awake: 2, sleeping: 3, freeMb: 4000, totalMb: 8000 }
  assert.deepEqual(perfAdvice([], calm), [])
  const bad = perfAdvice([{ kind: 'tab', label: 'Video', detail: '', mb: 500, cpu: 20, tabs: [3], active: false }], { ...calm, autoSleep: false, awake: 9, vpn: true, glass: true })
  assert.deepEqual(bad.map((a) => a.id), ['auto-sleep', 'awake', 'busy', 'fast', 'vpn'])
  assert.equal(bad[2]!.command, 'perf_sleep:3')
})

test('„wozu:“ in the address field offers the intent and nothing else', () => {
  const rows = suggest('wozu: Steuer', { tabs: [], history: new History(), bookmarks: new Bookmarks(), engine: 'https://d.de/?q=%s', httpsUpgrade: true, now: 0 })
  assert.deepEqual(rows, [{ kind: 'command', title: 'Vorhaben beginnen: Steuer', url: 'wozu: Steuer' }])
})
