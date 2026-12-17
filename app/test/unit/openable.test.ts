import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canOpen } from '../../src/core/openable.ts'
import { dayLabel } from '../../src/core/day.ts'

test('only files that are shown or played open with one click', () => {
  for (const ok of ['bericht.pdf', 'Foto.JPG', 'liste.xlsx', 'C:\\x\\a.zip']) assert.equal(canOpen(ok), true, ok)
  for (const no of ['setup.exe', 'a.msi', 'a.bat', 'a.ps1', 'a.js', 'a.vbs', 'a.lnk', 'a.html', 'a.svg', 'a.docm', 'a.pdf.exe', 'pdf', 'a.exe.', 'a.url', 'a.hta']) assert.equal(canOpen(no), false, no)
})

test('history entries stand under today, yesterday or their date', () => {
  const now = new Date(2026, 2, 1, 0, 30) // just after midnight, first of a month
  assert.equal(dayLabel(new Date(2026, 2, 1, 0, 1).getTime(), now, 'de-DE'), 'Heute')
  assert.equal(dayLabel(new Date(2026, 1, 28, 23, 59).getTime(), now, 'de-DE'), 'Gestern')
  assert.match(dayLabel(new Date(2026, 1, 20).getTime(), now, 'de-DE'), /Freitag, 20\. Februar$/)
  assert.match(dayLabel(new Date(2025, 11, 31).getTime(), now, 'de-DE'), /2025/)
})
