// The rules behind Settings > Über > Reparatur: what counts as a broken shortcut, which version marker is safe,
// and how the summary reads. The Windows side (files, registry, PowerShell) lives in main/repair.ts.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  iconLocationMatches,
  isRepairId,
  isShortcutTarget,
  repairHasWork,
  repairNeedsFix,
  repairSummary,
  REPAIR_IDS,
  safeVersionLabel,
  shortcutProblem,
  type RepairItem,
  type ShortcutInfo,
} from '../../src/core/repair.ts'

const launcher = 'C:\\Users\\ana\\AppData\\Local\\Programs\\Gusearch\\Gusearch.exe'
const icon = 'C:\\Users\\ana\\AppData\\Local\\Gusearch\\icons\\Gusearch.ico'

const shortcut = (over: Partial<ShortcutInfo> = {}): ShortcutInfo => ({
  kind: 'desktop', path: 'C:\\Users\\ana\\Desktop\\Gusearch.lnk', exists: true, target: launcher, icon: `${icon},0`, ...over,
})

test('safeVersionLabel accepts only a plain version, never a path', () => {
  assert.equal(safeVersionLabel('1.2.3'), '1.2.3')
  assert.equal(safeVersionLabel(' 0.1.0-beta.1+abc '), '0.1.0-beta.1+abc')
  assert.equal(safeVersionLabel('../1.2.3'), null)
  assert.equal(safeVersionLabel('C:\\Windows\\GusearchApp.exe'), null)
  assert.equal(safeVersionLabel(''), null)
  assert.equal(safeVersionLabel('   '), null)
  assert.equal(safeVersionLabel(null), null)
  assert.equal(safeVersionLabel(undefined), null)
  assert.equal(safeVersionLabel('1'.repeat(81)), null)
})

test('isShortcutTarget ignores case, slashes and a trailing separator', () => {
  assert.equal(isShortcutTarget(launcher, launcher), true)
  assert.equal(isShortcutTarget(launcher.toUpperCase(), launcher), true)
  assert.equal(isShortcutTarget(launcher.replace(/\\/g, '/'), launcher), true)
  assert.equal(isShortcutTarget(`${launcher}\\`, launcher), true)
  assert.equal(isShortcutTarget('C:\\Other\\Gusearch.exe', launcher), false)
  assert.equal(isShortcutTarget(null, launcher), false)
  assert.equal(isShortcutTarget('', launcher), false)
})

test('iconLocationMatches reads the WScript.Shell form with index and quotes', () => {
  assert.equal(iconLocationMatches(`${icon},0`, icon), true)
  assert.equal(iconLocationMatches(`"${icon}",0`, icon), true)
  assert.equal(iconLocationMatches(`${icon}, -1`, icon), true)
  assert.equal(iconLocationMatches(icon, icon), true)
  assert.equal(iconLocationMatches('C:\\Other\\Gusearch.ico,0', icon), false)
  assert.equal(iconLocationMatches(',0', icon), false)
  assert.equal(iconLocationMatches(null, icon), false)
})

test('shortcutProblem names the first thing that is wrong', () => {
  assert.equal(shortcutProblem(shortcut(), launcher, icon), null)
  assert.equal(shortcutProblem(shortcut({ exists: false, target: null, icon: null }), launcher, icon), 'missing')
  assert.equal(shortcutProblem(shortcut({ target: 'C:\\Other\\Gusearch.exe' }), launcher, icon), 'target')
  assert.equal(shortcutProblem(shortcut({ icon: 'C:\\Other\\Gusearch.ico,0' }), launcher, icon), 'icon')
})

test('every repair id is known and nothing else is', () => {
  for (const id of REPAIR_IDS) assert.equal(isRepairId(id), true)
  assert.equal(isRepairId('registry'), false)
  assert.equal(isRepairId(''), false)
  assert.equal(isRepairId(null), false)
  assert.equal(isRepairId(3), false)
})

test('repairHasWork is true only when an item can still be fixed', () => {
  const item = (over: Partial<RepairItem>): RepairItem => ({
    id: 'icon', title: 'Programmsymbol', detail: '', status: 'ok', fixable: false, ...over,
  })
  assert.equal(repairHasWork([item({})]), false)
  assert.equal(repairHasWork([item({}), item({ status: 'warn', fixable: true })]), true)
  assert.equal(repairHasWork([]), false)
})

test('a repaired item keeps no button, even if it once was fixable', () => {
  const repaired: RepairItem = { id: 'shortcuts', title: 'Verknüpfungen', detail: '', status: 'fixed', fixable: true }
  assert.equal(repairNeedsFix(repaired), false)
  assert.equal(repairHasWork([repaired]), false)
  assert.equal(repairNeedsFix({ ...repaired, status: 'warn' }), true)
  assert.equal(repairNeedsFix({ ...repaired, status: 'broken', fixable: false }), false)
})

test('repairSummary counts fixed, then problems, then warnings', () => {
  const item = (over: Partial<RepairItem>): RepairItem => ({
    id: 'icon', title: 'Programmsymbol', detail: '', status: 'ok', fixable: false, ...over,
  })
  assert.equal(repairSummary([]), 'Keine bekannten Probleme')
  assert.equal(repairSummary([item({})]), 'Keine bekannten Probleme')
  assert.equal(repairSummary([item({ status: 'warn' })]), '1 Hinweis')
  assert.equal(repairSummary([item({ status: 'warn' }), item({ status: 'warn' })]), '2 Hinweise')
  assert.equal(repairSummary([item({ status: 'broken' })]), '1 Problem gefunden')
  assert.equal(repairSummary([item({ status: 'unfixable' }), item({ status: 'broken' })]), '2 Probleme gefunden')
  assert.equal(repairSummary([item({ status: 'fixed' }), item({ status: 'broken' })]), '1 Problem behoben, 1 Problem offen')
  assert.equal(repairSummary([item({ status: 'fixed' }), item({ status: 'fixed' })]), '2 Probleme behoben')
  assert.equal(repairSummary([item({ status: 'fixed' }), item({ status: 'warn' })]), '1 Problem behoben, 1 Hinweis offen')
})
