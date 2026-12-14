import { test } from 'node:test'
import assert from 'node:assert/strict'
import { revealNext } from '../../src/core/geometry.ts'
import { expandAt } from '../../src/core/keywords.ts'
import { noteFileName, noteMarkdown } from '../../src/core/notes.ts'

const window = { x: 100, y: 50, width: 800, height: 600 }

test('a hidden sidebar comes out at its edge and stays while the pointer is over it', () => {
  assert.equal(revealNext(false, 'left', { x: 102, y: 300 }, window, 200), true)
  assert.equal(revealNext(false, 'left', { x: 140, y: 300 }, window, 200), false)
  assert.equal(revealNext(true, 'left', { x: 310, y: 300 }, window, 200), true)
  assert.equal(revealNext(true, 'left', { x: 330, y: 300 }, window, 200), false)
  assert.equal(revealNext(false, 'right', { x: 899, y: 300 }, window, 200), true)
  assert.equal(revealNext(false, 'top', { x: 500, y: 51 }, window, 96), true)
  assert.equal(revealNext(true, 'left', { x: 99, y: 300 }, window, 200), false) // outside the window
})

test('@site searches that site, anything else stays a tab search', () => {
  const keywords = [{ key: 'yt', url: 'https://y.test/?q=%s' }]
  assert.equal(expandAt('@youtube two words', keywords), 'https://y.test/?q=two%20words')
  assert.equal(expandAt('@yt x', keywords), 'https://y.test/?q=x')
  assert.equal(expandAt('@youtube', keywords), null)
  assert.equal(expandAt('@laut', keywords), null)
  assert.equal(expandAt('@tabs x', keywords), null)
})

test('a note leaves as Markdown, with or without its pictures', () => {
  const n = { id: 'n1', text: '# Plan: A/B?\n![](gusimg:a1.png)\n- eins', ts: 1, updated: 1, url: 'https://a.example/x', title: 'Seite [1]', quote: 'Stelle' }
  assert.equal(noteMarkdown(n, (f) => `b/${f}`), '> Stelle\n\n# Plan: A/B?\n![](b/a1.png)\n- eins\n\n[Seite 1](<https://a.example/x>)\n')
  assert.ok(!noteMarkdown(n).includes('gusimg'))
  assert.equal(noteFileName(n), 'Plan A B')
  assert.equal(noteFileName({ id: 'n2', text: 'CON', ts: 1, updated: 1 }), 'Notiz CON')
})
