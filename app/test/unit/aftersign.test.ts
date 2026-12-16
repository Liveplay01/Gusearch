import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const aftersign = createRequire(import.meta.url)('../../build/aftersign.cjs')
const hook = aftersign.default
const { versionedName } = aftersign

test('a CI build without EVS login fails instead of publishing a release without DRM signature', async () => {
  const old = { ...process.env }
  process.env.CI = 'true'
  delete process.env.EVS_ACCOUNT_NAME
  delete process.env.EVS_PASSWD
  try {
    await assert.rejects(hook({ electronPlatformName: 'win32', appOutDir: 'nowhere' }), /EVS_ACCOUNT_NAME/)
  } finally { process.env = old }
})

test('the VMP signature is renamed together with the application it belongs to', () => {
  // Widevine looks for "<executable>.sig". A leftover Gusearch.exe.sig next to GusearchApp.exe means no DRM.
  assert.equal(versionedName('Gusearch.exe'), 'GusearchApp.exe')
  assert.equal(versionedName('Gusearch.exe.sig'), 'GusearchApp.exe.sig')
  assert.equal(versionedName('resources'), 'resources')
  assert.equal(versionedName('ffmpeg.dll'), 'ffmpeg.dll')
  assert.equal(versionedName('Licenses.chromium.html'), 'Licenses.chromium.html')
})

test('a signed build keeps GusearchApp.exe.sig beside the versioned application', { skip: process.platform !== 'win32' }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'gus-sign-'))
  const old = { ...process.env }
  // Skipped VMP is enough here: the rename is what this test is about, and the hook must not need a login.
  process.env.CI = ''
  process.env.GUSEARCH_SKIP_VMP = '1'
  delete process.env.EVS_ACCOUNT_NAME
  delete process.env.EVS_PASSWD
  try {
    writeFileSync(join(root, 'Gusearch.exe'), 'app')
    writeFileSync(join(root, 'Gusearch.exe.sig'), 'voucher')
    writeFileSync(join(root, 'GusearchLauncher.exe'), 'launcher')
    mkdirSync(join(root, 'resources'))
    writeFileSync(join(root, 'resources', 'app-update.yml'), 'owner: Liveplay01\n')
    await hook({ electronPlatformName: 'win32', appOutDir: root, packager: { appInfo: { id: 'dev.gustaff.gusearch', version: '9.9.9' } } })

    const versionDir = join(root, 'versions', '9.9.9')
    assert.equal(readFileSync(join(versionDir, 'GusearchApp.exe'), 'utf8'), 'app')
    assert.equal(readFileSync(join(versionDir, 'GusearchApp.exe.sig'), 'utf8'), 'voucher')
    assert.ok(!existsSync(join(versionDir, 'Gusearch.exe.sig')), 'the old signature name must not survive')
    assert.equal(readFileSync(join(root, 'Gusearch.exe'), 'utf8'), 'launcher')
    assert.equal(readFileSync(join(root, 'initial-version.txt'), 'utf8'), '9.9.9')
    assert.ok(existsSync(join(root, 'resources', 'app-update.yml')))
  } finally {
    process.env = old
    rmSync(root, { recursive: true, force: true })
  }
})
