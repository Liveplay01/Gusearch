import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const { withAppFolder, installTarget, setupOptions } = createRequire(import.meta.url)('../../installer-shell/target.cjs')

test('the installer always gets its own Gusearch folder', () => {
  assert.equal(withAppFolder('C:\\Users\\Max Muster\\Documents'), 'C:\\Users\\Max Muster\\Documents\\Gusearch')
  assert.equal(withAppFolder('D:\\'), 'D:\\Gusearch')
  assert.equal(withAppFolder('D:\\Apps\\gusearch\\'), 'D:\\Apps\\gusearch')
  assert.equal(withAppFolder('D:\\GusearchStuff'), 'D:\\GusearchStuff\\Gusearch')
})

test('relative paths and quotes are refused', () => {
  for (const bad of ['', 'Apps', '\\Apps', 'C:Apps', 'C:\\a"b', undefined]) {
    assert.throws(() => withAppFolder(bad), /gültigen Installationsordner/)
  }
})

test('a folder with foreign files is never used, an existing install is', { skip: process.platform !== 'win32' }, () => {
  const root = mkdtempSync(join(tmpdir(), 'gus-target-'))
  try {
    const target = join(root, 'Gusearch')
    assert.equal(installTarget(root), target) // does not exist yet
    mkdirSync(target)
    assert.equal(installTarget(root), target) // empty
    writeFileSync(join(target, 'thesis.docx'), 'x')
    assert.throws(() => installTarget(root), /andere Dateien/)
    writeFileSync(join(target, 'Gusearch.exe'), 'x')
    assert.equal(installTarget(root), target)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('NSIS gets /D last and without quotes', () => {
  const { args, options } = setupOptions('C:\\Temp Dir\\setup.exe', 'C:\\Users\\Max Muster\\Gusearch')
  assert.equal(args.at(-1), '/D=C:\\Users\\Max Muster\\Gusearch')
  assert.equal(options.windowsVerbatimArguments, true)
  assert.equal(options.argv0, '"C:\\Temp Dir\\setup.exe"')
})
