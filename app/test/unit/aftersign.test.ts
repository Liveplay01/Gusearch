import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const aftersign = createRequire(import.meta.url)('../../build/aftersign.cjs')
const hook = aftersign.default

test('a CI build without EVS login fails instead of publishing a release without DRM signature', async () => {
  const old = { ...process.env }
  process.env.CI = 'true'
  delete process.env.EVS_ACCOUNT_NAME
  delete process.env.EVS_PASSWD
  try {
    await assert.rejects(hook({ electronPlatformName: 'win32', appOutDir: 'nowhere' }), /EVS_ACCOUNT_NAME/)
  } finally { process.env = old }
})

test('no versioned folders: Gusearch.exe and its .sig stay flat beside each other', { skip: process.platform !== 'win32' }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'gus-sign-'))
  const old = { ...process.env }
  process.env.CI = ''
  process.env.GUSEARCH_SKIP_VMP = '1'
  delete process.env.EVS_ACCOUNT_NAME
  delete process.env.EVS_PASSWD
  try {
    writeFileSync(join(root, 'Gusearch.exe'), 'app')
    writeFileSync(join(root, 'Gusearch.exe.sig'), 'voucher')
    mkdirSync(join(root, 'resources'))
    writeFileSync(join(root, 'resources', 'app-update.yml'), 'owner: Liveplay01\n')
    await hook({ electronPlatformName: 'win32', appOutDir: root, packager: { appInfo: { id: 'dev.gustaff.gusearch', version: '9.9.9' } } })

    // Flat layout: nothing moved into versions/. Gusearch.exe stays where it is.
    assert.equal(readFileSync(join(root, 'Gusearch.exe'), 'utf8'), 'app')
    assert.equal(readFileSync(join(root, 'Gusearch.exe.sig'), 'utf8'), 'voucher')
    assert.ok(!existsSync(join(root, 'versions')), 'no versioned folders in flat layout')
    assert.ok(!existsSync(join(root, 'initial-version.txt')), 'no initial-version.txt in flat layout')
    assert.ok(existsSync(join(root, 'resources', 'app-update.yml')))
  } finally {
    process.env = old
    rmSync(root, { recursive: true, force: true })
  }
})
