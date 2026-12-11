import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyRewrite, validateRewrite } from '../../src/core/rewrite.ts'
import { kindFolder } from '../../src/core/downloadsort.ts'
import { addSnooze, dueAt, dueLabel, parseSnoozed, takeDue } from '../../src/core/snooze.ts'
import { addTime, dayKey, formatSpan, parseUsage, todayLine, topHosts } from '../../src/core/usage.ts'
import { loadConfig } from '../../src/core/config.ts'

test('rewrite: host swapped, path query and section stay, www counts as the same site', () => {
  const rules = [{ match: 'reddit.com', to: 'old.reddit.com' }]
  assert.equal(applyRewrite('https://www.reddit.com/r/a/?x=1#c', rules), 'https://old.reddit.com/r/a/?x=1#c')
  assert.equal(applyRewrite('https://reddit.com/', rules), 'https://old.reddit.com/')
})

test('rewrite: the target is not rewritten again, other sites and non-web addresses stay', () => {
  const rules = [{ match: 'reddit.com', to: 'old.reddit.com' }]
  assert.equal(applyRewrite('https://old.reddit.com/r/a', rules), 'https://old.reddit.com/r/a')
  assert.equal(applyRewrite('https://example.org/', rules), 'https://example.org/')
  assert.equal(applyRewrite('file:///c:/a.html', rules), 'file:///c:/a.html')
  assert.equal(applyRewrite('not a url', rules), 'not a url')
})

test('rewrite: validation', () => {
  assert.deepEqual(validateRewrite({ match: 'WWW.Reddit.com', to: 'old.reddit.com' }).rewrite, { match: 'reddit.com', to: 'old.reddit.com' })
  assert.ok(validateRewrite({ match: 'a.com', to: 'www.a.com' }).error)
  assert.ok(validateRewrite({ match: 'nonsense', to: 'b.com' }).error)
  assert.ok(validateRewrite({ match: 'a.com', to: 'b.com', extra: 1 }).error)
  assert.ok(validateRewrite('x').error)
})

test('rewrite: [[rewrites]] in config.toml, bad entries become errors', () => {
  const ok = loadConfig('[[rewrites]]\nmatch = "reddit.com"\nto = "old.reddit.com"\n')
  assert.deepEqual(ok.config.rewrites, [{ match: 'reddit.com', to: 'old.reddit.com' }])
  const bad = loadConfig('[[rewrites]]\nmatch = "x"\nto = "y"\n')
  assert.equal(bad.config.rewrites.length, 0)
  assert.equal(bad.issues.length, 1)
})

test('downloads sorted by kind', () => {
  assert.equal(kindFolder('Foto.JPG'), 'Bilder')
  assert.equal(kindFolder('rechnung.pdf'), 'Dokumente')
  assert.equal(kindFolder('a.tar.gz'), 'Archive')
  assert.equal(kindFolder('setup.exe'), 'Programme')
  assert.equal(kindFolder('song.flac'), 'Audio')
  assert.equal(kindFolder('clip.mkv'), 'Video')
  assert.equal(kindFolder('noending'), 'Sonstiges')
  assert.equal(kindFolder('x.unknownext'), 'Sonstiges')
})

test('snooze: times in local time', () => {
  const mon = new Date(2026, 11, 14, 10, 30) // Monday 14 Dec 2026
  assert.equal(dueAt('hour', mon), mon.getTime() + 3_600_000)
  assert.equal(dueAt('evening', mon), new Date(2026, 11, 14, 18).getTime())
  assert.equal(dueAt('tomorrow', mon), new Date(2026, 11, 15, 8).getTime())
  assert.equal(dueAt('weekend', mon), new Date(2026, 11, 19, 9).getTime())
  assert.equal(dueAt('week', mon), new Date(2026, 11, 21, 8).getTime()) // next Monday, not today
  const late = new Date(2026, 11, 14, 19, 0)
  assert.equal(dueAt('evening', late), new Date(2026, 11, 15, 18).getTime()) // too late for today
  const sat = new Date(2026, 11, 19, 12, 0)
  assert.equal(dueAt('weekend', sat), new Date(2026, 11, 26, 9).getTime()) // Saturday noon: the next one
})

test('snooze: list stays sorted, due items leave, damaged files are ignored', () => {
  let l = addSnooze([], { id: 'a', url: 'https://a.example/', title: 'A', due: 200 })
  l = addSnooze(l, { id: 'b', url: 'https://b.example/', title: 'B', due: 100 })
  assert.deepEqual(l.map((x) => x.id), ['b', 'a'])
  const t = takeDue(l, 150)
  assert.deepEqual(t.due.map((x) => x.id), ['b'])
  assert.deepEqual(t.rest.map((x) => x.id), ['a'])
  assert.deepEqual(parseSnoozed('x'), [])
  assert.deepEqual(parseSnoozed([{ url: 'javascript:alert(1)', due: 1 }, { url: 'https://ok.example/', due: 5, title: 'ok' }]).map((x) => x.url), ['https://ok.example/'])
  assert.equal(dueLabel(new Date(2026, 11, 15, 8).getTime(), new Date(2026, 11, 14, 10)), 'morgen 08:00')
})

test('screen time: adds up per host and day, old days drop', () => {
  const now = new Date(2026, 11, 11, 12)
  let u = addTime({}, 'a.com', 30, now)
  u = addTime(u, 'a.com', 45, now)
  u = addTime(u, 'b.com', 200, now)
  assert.deepEqual(topHosts(u, dayKey(now), 5), [{ host: 'b.com', seconds: 200 }, { host: 'a.com', seconds: 75 }])
  const later = new Date(2027, 0, 20)
  const u2 = addTime(u, 'c.com', 10, later)
  assert.equal(Object.keys(u2).length, 1) // 40 days later: the old day is gone
  assert.equal(formatSpan(5), 'unter 1 min')
  assert.equal(formatSpan(9 * 60), '9 min')
  assert.equal(formatSpan(134 * 60), '2 h 14 min')
})

test('screen time: start page line and damaged files', () => {
  const now = new Date(2026, 11, 11, 12)
  assert.equal(todayLine({}, now), '')
  const u = addTime(addTime({}, 'a.com', 600, now), 'b.com', 3000, now)
  assert.equal(todayLine(u, now), 'Heute 1 h 00 min im Browser, davon 50 min b.com')
  assert.deepEqual(parseUsage({ 'x': {}, '2026-12-11': { 'a.com': 5, 'bad host!': 3, 'b.com': -1 } }), { '2026-12-11': { 'a.com': 5 } })
  assert.deepEqual(parseUsage('nope'), {})
})
