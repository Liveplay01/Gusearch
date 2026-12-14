import test from 'node:test'
import assert from 'node:assert/strict'
import { completeDomain, fileUrlFromPath, resolveInput } from '../../src/core/address.ts'
import { evaluateCommandBar, tryTimezone } from '../../src/core/calc.ts'
import { isoWeek, parseDay, tryDate } from '../../src/core/datecalc.ts'
import { friendlyError, offersArchive } from '../../src/core/errors.ts'
import { cleanUrl, unwrapRedirect } from '../../src/core/cleanlink.ts'
import { foldAll, foldIncludes } from '../../src/core/fold.ts'
import { findCommands } from '../../src/core/commands.ts'
import { Bookmarks, History, MAX_VISITS, visitKey } from '../../src/core/history.ts'
import { addRead, readKey, removeRead } from '../../src/core/readlater.ts'
import { parseStartLinks } from '../../src/core/start.ts'
import { createSnapshot } from '../../src/core/snapshots.ts'
import { MAX_LAUNCH_URLS, urlsFromArgv } from '../../src/core/launch.ts'
import { BUILTIN_KEYWORDS, withBuiltinKeywords, expandKeyword } from '../../src/core/keywords.ts'
import { didYouMean, loadConfig, patchToml } from '../../src/core/config.ts'
import { safeName } from '../../src/core/filename.ts'
import { windowTitle } from '../../src/core/wintitle.ts'

// ───── address bar ─────
test('Windows paths open as files, not as a search', () => {
  assert.equal(resolveInput('C:\\Users\\me\\My Docs\\a b.html')?.url, 'file:///C:/Users/me/My%20Docs/a%20b.html')
  assert.equal(resolveInput('c:/tmp/x.pdf')?.url, 'file:///c:/tmp/x.pdf')
  assert.equal(resolveInput('\\\\server\\share\\a.pdf')?.url, 'file://server/share/a.pdf')
  assert.equal(fileUrlFromPath('C:\\a\\100%#1.txt'), 'file:///C:/a/100%25%231.txt')
  assert.equal(fileUrlFromPath('hello'), null)
})
test('domains with umlauts are addresses, a sentence with a dot is not', () => {
  assert.equal(resolveInput('münchen.de')?.kind, 'url')
  assert.equal(resolveInput('bücher.example.org/x')?.url, 'https://xn--bcher-kva.example.org/x')
  assert.equal(resolveInput('Dr.Müller')?.kind, 'search')
})
test(':3000 is localhost:3000', () => {
  assert.equal(resolveInput(':3000')?.url, 'http://localhost:3000/')
  assert.equal(resolveInput(':8080/api/x')?.url, 'http://localhost:8080/api/x')
  assert.equal(resolveInput(':99999')?.kind, 'search')
})
test('a pasted link in <>, quotes or brackets is cleaned', () => {
  assert.equal(resolveInput('<https://example.org/a>')?.url, 'https://example.org/a')
  assert.equal(resolveInput('"https://example.org/a"')?.url, 'https://example.org/a')
  assert.equal(resolveInput('"hello"')?.kind, 'search') // no scheme inside: a quoted word stays a search
})
test('Ctrl+Enter: one word becomes www.word.com', () => {
  assert.equal(completeDomain('gustaff'), 'https://www.gustaff.com/')
  assert.equal(completeDomain('localhost'), null)
  assert.equal(completeDomain('two words'), null)
  assert.equal(completeDomain('a.b'), null)
})

// ───── calculator ─────
test('percent after a plus or minus works like a pocket calculator', () => {
  assert.equal(evaluateCommandBar('150 + 20%')?.value, '180')
  assert.equal(evaluateCommandBar('200 - 15%')?.value, '170')
  assert.equal(evaluateCommandBar('20% von 150')?.value, '30')
  assert.equal(evaluateCommandBar('50%')?.value, '0,5')
})
test('numbers are German throughout and never carry float noise', () => {
  assert.equal(evaluateCommandBar('0,1 + 0,2')?.value, '0,3')
  assert.equal(evaluateCommandBar('1000 * 1,5')?.value, '1.500')
  assert.equal(evaluateCommandBar('7 / 2')?.value, '3,5')
  assert.equal(evaluateCommandBar('10 ^ 20')?.value, '1e20')
})
test('more functions, and names with digits', () => {
  assert.equal(evaluateCommandBar('log2(8)')?.value, '3')
  assert.equal(evaluateCommandBar('fact(5)')?.value, '120')
  assert.equal(evaluateCommandBar('cbrt(27)')?.value, '3')
  assert.equal(evaluateCommandBar('fact(500)'), null)
  assert.equal(evaluateCommandBar('nosuch(2)+1'), null)
})
test('volume, time, speed, area and the spellings people use', () => {
  assert.equal(evaluateCommandBar('1 l in ml')?.value, '1000 ml')
  assert.equal(evaluateCommandBar('2 h in min')?.value, '120 min')
  assert.equal(evaluateCommandBar('100 km/h in mph')?.value, '62.1371 mph')
  assert.equal(evaluateCommandBar('1 ha in m²')?.value, '10000 m²')
  assert.equal(evaluateCommandBar('3 tbsp in ml')?.value, '44.3603 ml')
  assert.equal(evaluateCommandBar('2 pfund in kg')?.value, '0.9072 kg')
  assert.equal(evaluateCommandBar('5 kg in km'), null) // different kinds never convert
  assert.equal(evaluateCommandBar('5 constructor in m'), null)
})
test('colors: hex with alpha, rgba, hsl and the hsl of a hex', () => {
  assert.equal(evaluateCommandBar('#E8651A80')?.value, 'rgba(232, 101, 26, 0.5)')
  assert.equal(evaluateCommandBar('rgba(232, 101, 26, 0.5)')?.value, '#E8651A80')
  assert.equal(evaluateCommandBar('hsl(0, 100%, 50%)')?.value, '#FF0000')
  assert.equal(evaluateCommandBar('hsl(120 100% 25%)')?.value, '#008000')
  assert.match(evaluateCommandBar('#FF0000')!.detail, /hsl\(0, 100%, 50%\)/)
  assert.equal(evaluateCommandBar('hsl(400, 10%, 10%)'), null)
})
test('more cities and abbreviations for time zones', () => {
  const now = new Date('2026-01-15T12:00:00Z')
  assert.match(tryTimezone('zeit in hongkong', now)!.value, /20:00/)
  assert.match(tryTimezone('12 uhr utc in lissabon', now)!.value, /12:00/)
  assert.match(tryTimezone('zeit in pst', now)!.value, /04:00/)
  assert.equal(tryTimezone('zeit in constructor', now), null)
})

// ───── dates ─────
const day = new Date(2026, 11, 11, 15, 0) // Friday 11 Dec 2026, local
test('calendar week follows ISO 8601', () => {
  assert.equal(tryDate('kw', day)?.value, 'KW 50')
  assert.equal(tryDate('kw 1.1.2027', day)?.value, 'KW 53') // Friday 1 Jan 2027 still belongs to the 53rd week of 2026
  assert.equal(tryDate('kw 4.1.2027', day)?.value, 'KW 1')
  assert.deepEqual(isoWeek(Date.UTC(2026, 11, 28) / 86_400_000), { week: 53, year: 2026 })
})
test('days until and since a date; a date without a year means the coming one', () => {
  assert.equal(tryDate('tage bis 24.12.', day)?.value, '13 Tage')
  assert.equal(tryDate('tage bis 24.12.2026', day)?.value, '13 Tage')
  assert.equal(tryDate('tage bis 1.1.', day)?.value, '21 Tage')
  assert.equal(tryDate('tage bis 10.12.', day)?.value, '364 Tage') // already past this year: next year
  assert.equal(tryDate('tage seit 1.12.2026', day)?.value, '10 Tage')
  assert.equal(tryDate('tage bis 31.2.2027', day), null)
})
test('"in 30 tagen", "vor 2 wochen", "heute + 1 monat" and the weekday of a date', () => {
  assert.match(tryDate('in 30 tagen', day)!.value, /10\.01\.2027/)
  assert.match(tryDate('vor 2 wochen', day)!.value, /27\.11\.2026/)
  assert.match(tryDate('heute + 1 monat', day)!.value, /11\.01\.2027/)
  assert.match(tryDate('in 1 jahr', day)!.value, /11\.12\.2027/)
  assert.equal(tryDate('wochentag 24.12.2026', day)?.value, 'Donnerstag')
  assert.equal(parseDay('2026-02-30', 0, false), null)
  assert.equal(tryDate('hallo welt', day), null)
})
test('month arithmetic stops at the end of a shorter month', () => {
  const jan31 = new Date(2027, 0, 31)
  assert.match(tryDate('in 1 monat', jan31)!.value, /28\.02\.2027/)
})

// ───── errors, links ─────
test('more page errors have a plain name', () => {
  assert.equal(friendlyError('ERR_TOO_MANY_REDIRECTS').title, 'Zu viele Weiterleitungen')
  assert.equal(friendlyError('ERR_PROXY_CONNECTION_FAILED').title, 'Proxy oder VPN antwortet nicht')
  assert.equal(friendlyError('ERR_INVALID_URL').title, 'Ungültige Adresse')
  assert.equal(friendlyError('ERR_UNSAFE_PORT').title, 'Port gesperrt')
  assert.equal(friendlyError('ERR_BLOCKED_BY_RESPONSE').title, 'Von der Seite nicht erlaubt')
  assert.equal(friendlyError('ERR_HTTP2_PROTOCOL_ERROR').title, 'Verbindungsfehler')
  assert.equal(friendlyError('ERR_CERT_DATE_INVALID').title, 'Sichere Verbindung nicht möglich') // certificates stay a certificate problem
  assert.equal(friendlyError('ERR_BLOCKED_BY_CLIENT').title, 'Vom Blocker verhindert')
  assert.ok(offersArchive('Verbindungsfehler'))
  assert.ok(!offersArchive('Zu viele Weiterleitungen'))
})
test('more tracking parameters go, real ones stay', () => {
  assert.equal(cleanUrl('https://a.org/p?id=3&gbraid=x&_ga=1'), 'https://a.org/p?id=3')
  assert.equal(cleanUrl('https://a.org/p?pk_campaign=x&spm=1&q=ok'), 'https://a.org/p?q=ok')
  assert.equal(cleanUrl('https://www.youtube.com/watch?v=abc&si=XYZ&t=30'), 'https://www.youtube.com/watch?v=abc&t=30')
  assert.equal(cleanUrl('https://example.org/?si=1&t=2'), 'https://example.org/?si=1&t=2') // "si" and "t" only mean tracking on the sites that use them so
  assert.equal(cleanUrl('https://www.amazon.de/dp/B00?th=1&psc=1&tag=x'), 'https://www.amazon.de/dp/B00?th=1&psc=1')
  assert.equal(cleanUrl('https://open.spotify.com/track/1?si=abc'), 'https://open.spotify.com/track/1')
  assert.equal(cleanUrl('https://a.org/p?q=1'), 'https://a.org/p?q=1')
})
test('redirector links lead straight to the target', () => {
  assert.equal(unwrapRedirect('https://www.google.com/url?q=https%3A%2F%2Fexample.org%2Fa%3Fx%3D1&sa=U'), 'https://example.org/a?x=1')
  assert.equal(cleanUrl('https://l.facebook.com/l.php?u=https%3A%2F%2Fexample.org%2Fa%3Futm_source%3Dfb&h=zz'), 'https://example.org/a')
  assert.equal(cleanUrl('https://www.youtube.com/redirect?q=https%3A%2F%2Fexample.org%2F&event=video'), 'https://example.org/')
  assert.equal(unwrapRedirect('https://www.google.com/url?q=javascript:alert(1)'), null)
  assert.equal(unwrapRedirect('https://www.google.com/search?q=https://example.org'), null) // a search is not a redirector
  assert.equal(unwrapRedirect('https://example.org/url?q=https://other.org'), null)
})

// ───── search ignores accents ─────
test('umlauts match with and without the dots', () => {
  assert.ok(foldIncludes('Aufräumen', 'aufraeumen'))
  assert.ok(foldIncludes('Aufräumen', 'aufraumen'))
  assert.ok(foldIncludes('Café Crème', 'cafe creme'))
  assert.ok(foldIncludes('Straße', 'strasse'))
  assert.ok(foldIncludes('Strasse', 'straße'))
  assert.ok(!foldIncludes('Haus', 'maus'))
  assert.ok(foldAll('Über uns – Müller', ['uber', 'mueller']))
})
test('commands: found without umlaut, ranked by where the match sits, English names work', () => {
  assert.ok(findCommands('aufraeumen').some((c) => c.id === 'tidy'))
  assert.ok(findCommands('tidy').some((c) => c.id === 'tidy'))
  assert.equal(findCommands('privater')[0]?.id, 'private_tab') // starts with
  assert.ok(findCommands('dark').some((c) => c.id === 'dusk'))
  assert.ok(findCommands('constructor').length === 0)
  assert.equal(findCommands('').length, 12)
})
test('history and bookmarks find "Müller" typed as "mueller"', () => {
  const h = new History()
  h.add('https://x.org/a', 'Müller & Söhne', 1000)
  assert.equal(h.search('mueller soehne', 5, 2000).length, 1)
  const b = new Bookmarks()
  b.load([{ u: 'https://x.org', t: 'Bäckerei', ts: 1 }])
  assert.equal(b.search('baeckerei', 5).length, 1)
})

// ───── history ─────
test('a #section is the same page; a one-page-app route is not', () => {
  assert.equal(visitKey('https://a.org/p#intro'), 'https://a.org/p')
  assert.equal(visitKey('https://a.org/app#/inbox'), 'https://a.org/app#/inbox')
  assert.equal(visitKey('https://a.org/app#!/x'), 'https://a.org/app#!/x')
  const h = new History()
  h.add('https://a.org/p', 'P', 1)
  const v = h.add('https://a.org/p#intro', '', 2)!
  assert.equal(v.n, 2)
  assert.equal(v.u, 'https://a.org/p')
  assert.equal(h.all().length, 1)
  h.setTitle('https://a.org/p#other', 'New')
  assert.equal(h.get('https://a.org/p#zzz')?.t, 'New')
})
test('loading an old file merges #section duplicates and keeps the newer', () => {
  const h = new History()
  h.load([{ u: 'https://a.org/p', t: 'old', ts: 1, n: 3 }, { u: 'https://a.org/p#x', t: 'new', ts: 5, n: 1 }])
  assert.equal(h.all().length, 1)
  assert.deepEqual([h.all()[0]!.t, h.all()[0]!.n, h.all()[0]!.ts], ['new', 3, 5])
})
test('history stays below its cap: the old pages seen once go first', () => {
  const h = new History()
  const visits = Array.from({ length: MAX_VISITS + 50 }, (_, i) => ({ u: `https://a.org/${i}`, t: '', ts: i, n: 1 }))
  visits[0] = { u: 'https://a.org/favourite', t: 'fav', ts: 0, n: 40 }
  h.load(visits)
  assert.equal(h.all().length, MAX_VISITS)
  assert.ok(h.get('https://a.org/favourite')) // old but visited often
  assert.ok(!h.get('https://a.org/1'))
  assert.ok(h.get(`https://a.org/${MAX_VISITS + 49}`))
})

// ───── lists ─────
test('reading list: tracking, #section and a closing slash do not make a second entry', () => {
  let l = addRead([], 'https://a.org/x?utm_source=n#top', 'Title', 1)
  assert.equal(l[0]!.u, 'https://a.org/x')
  l = addRead(l, 'https://a.org/x', '', 2)
  assert.equal(l.length, 1)
  assert.equal(l[0]!.t, 'Title') // the title of the first save survives a save without one
  assert.equal(readKey('https://a.org/'), readKey('https://a.org'))
  assert.equal(removeRead(l, 'https://a.org/x?fbclid=1').length, 0)
  assert.equal(readKey('https://a.org/app#/x'), 'https://a.org/app#/x')
})
test('start page links: the same link twice is one', () => {
  assert.equal(parseStartLinks([{ url: 'a.org' }, { url: 'https://a.org/' }, { url: 'b.org' }]).length, 2)
})
test('sessions: duplicate tabs once, and a name with the day when none is given', () => {
  const s = createSnapshot('', [{ url: 'https://a.org', title: 'A' }, { url: 'https://a.org', title: 'A' }, { url: 'https://b.org', title: 'B' }], Date.UTC(2026, 11, 11, 12))!
  assert.equal(s.tabs.length, 2)
  assert.match(s.name, /^Sitzung 11\.12\. \(2 Tabs\)$/)
  assert.match(createSnapshot('', [{ url: 'https://a.org', title: '' }], Date.UTC(2026, 11, 11, 12))!.name, /\(1 Tab\)$/)
})
test('command line: no more than MAX links, none twice', () => {
  const many = Array.from({ length: 200 }, (_, i) => `https://a.org/${i}`)
  assert.equal(urlsFromArgv(many).length, MAX_LAUNCH_URLS)
  assert.deepEqual(urlsFromArgv(['https://a.org', 'https://a.org']), ['https://a.org'])
})

// ───── keywords and config ─────
test('built-in keywords: yours win, the switch turns them off', () => {
  const user = [{ key: 'yt', url: 'https://my.example/?q=%s' }]
  const all = withBuiltinKeywords(user, true)
  assert.equal(all.find((k) => k.key === 'yt')!.url, 'https://my.example/?q=%s')
  assert.equal(all.filter((k) => k.key === 'yt').length, 1)
  assert.ok(all.some((k) => k.key === 'gh'))
  assert.deepEqual(withBuiltinKeywords(user, false), user)
  assert.equal(expandKeyword('gh electron', all), 'https://github.com/search?q=electron')
  for (const k of BUILTIN_KEYWORDS) assert.ok(k.url.startsWith('https://') && k.url.includes('%s') && /^[a-z]{2,}$/.test(k.key))
})
test('config: a typo gets a suggestion', () => {
  assert.equal(didYouMean('themme', ['theme', 'accent']), ' – meintest du „theme“?')
  assert.equal(didYouMean('completelywrong', ['theme', 'accent']), '')
  const r = loadConfig('[appearance]\nthemme = "dark"\n[privcy]\nx = 1\n[keys]\nnew_tabb = "Ctrl+T"\n')
  assert.ok(r.issues.some((i) => /themme.*theme/.test(i.message)))
  assert.ok(r.issues.some((i) => /privcy.*privacy/.test(i.message)))
  assert.ok(r.issues.some((i) => /new_tabb.*new_tab/.test(i.message)))
})
test('config: a key with regex characters is a message, not a crash', () => {
  const r = loadConfig('[appearance]\n"a(b" = 1\n"x[" = 2\n')
  assert.equal(r.syntaxError, false)
  assert.equal(r.issues.filter((i) => i.level === 'warning').length, 2)
  assert.doesNotThrow(() => patchToml('[appearance]\ntheme = "dark"\n', 'appearance', 'theme', 'light'))
  assert.equal(loadConfig('').config.search.builtin_keywords, true)
})

// ───── files and window ─────
test('download names: no device names, no invisible characters, a sane length', () => {
  assert.equal(safeName('con.txt'), '_con.txt')
  assert.equal(safeName('NUL'), '_NUL')
  assert.equal(safeName('COM1.log'), '_COM1.log')
  assert.equal(safeName('console.txt'), 'console.txt')
  assert.equal(safeName('invoice\u202Efdp.exe'), 'invoicefdp.exe')
  assert.equal(safeName('..\\..\\evil.exe'), 'evil.exe')
  assert.equal(safeName('a<b>c?.txt'), 'a_b_c_.txt')
  assert.equal(safeName('   '), 'download')
  const long = safeName('x'.repeat(400) + '.pdf')
  assert.equal(long.length, 150)
  assert.ok(long.endsWith('.pdf'))
})
test('window title: page – Gusearch, a private tab names nothing', () => {
  assert.equal(windowTitle(undefined), 'Gusearch')
  assert.equal(windowTitle({ title: 'Hello', url: 'https://a.org', priv: false }), 'Hello – Gusearch')
  assert.equal(windowTitle({ title: '', url: 'https://www.a.org/x', priv: false }), 'a.org – Gusearch')
  assert.equal(windowTitle({ title: 'Secret', url: 'https://a.org', priv: true }), 'Gusearch (privat)')
  assert.equal(windowTitle({ title: '', url: 'about:blank', priv: false }), 'Gusearch')
  assert.equal(windowTitle({ title: 'x'.repeat(200), customTitle: 'Mine', url: 'https://a.org', priv: false }), 'Mine – Gusearch')
  assert.ok(windowTitle({ title: 'x'.repeat(200), url: 'https://a.org', priv: false }).length < 90)
})
