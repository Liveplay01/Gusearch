import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findArcSidebar } from '../../src/main/arcfile.ts'

test('finds the sidebar file under Packages, nothing when Arc is absent', () => {
  const local = mkdtempSync(join(tmpdir(), 'gus-arc-'))
  assert.equal(findArcSidebar({ LOCALAPPDATA: local } as NodeJS.ProcessEnv), undefined)
  assert.equal(findArcSidebar({} as NodeJS.ProcessEnv), undefined)
  const dir = join(local, 'Packages', 'TheBrowserCompany.Arc_ttt1ap7aakyb4', 'LocalCache', 'Local', 'Arc')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'StorableSidebar.json'), '{}')
  assert.equal(findArcSidebar({ LOCALAPPDATA: local } as NodeJS.ProcessEnv), join(dir, 'StorableSidebar.json'))
})
