import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

// A built app outside the install folder rightly reports the shortcuts and registry entries of the installed one.
test('the repair panel scans, runs a safe no-op, and rejects an unknown repair id', { skip: !!process.env.GUS_E2E_EXE }, async () => {
  const h = await launch({ port: 9491 })
  try {
    await h.ui.click('#btn-settings')
    await until(async () => (await h.screen()) === 'settings', 'settings')
    await h.ui.click('[data-page-go="ueber"]')
    await until(async () => {
      return await h.ui.locator('#repair-scan').isEnabled()
        && (await h.ui.locator('#repair-msg').textContent()) !== 'Bekannte Probleme werden geprüft …'
    }, 'repair scan')

    const rows = await h.ui.locator('#repair-list li').evaluateAll((items) =>
      items.map((item) => ({ status: item.dataset.status, text: item.textContent })),
    )
    assert.equal(rows.length, 5)
    assert.ok(rows.every((row) => row.status === 'ok'))
    assert.match(await h.ui.locator('#repair-msg').textContent(), /Keine bekannten Probleme/)
    assert.equal(await h.ui.locator('#repair-all').isVisible(), false)

    const configPath = join(h.profile, 'config.toml')
    const originalConfig = readFileSync(configPath, 'utf8')
    const result = await h.ui.evaluate(() => window.gus.invoke('repair:run', 'config'))
    assert.equal(result.scanned, true)
    assert.equal(result.items.find((item) => item.id === 'config')?.status, 'ok')
    assert.equal(readFileSync(configPath, 'utf8'), originalConfig)

    const invalid = await h.ui.evaluate(() =>
      window.gus.invoke('repair:run', 'unknown').then(() => '', (error) => error.message),
    )
    assert.match(invalid, /bad argument/)
    assert.deepEqual(h.errors, [])
  } finally {
    await h.close()
  }
})

test('repairing a broken config keeps a backup and restores defaults', async () => {
  const invalidConfig = 'broken = ['
  const h = await launch({ port: 9492, config: invalidConfig })
  try {
    await h.ui.click('#btn-settings')
    await until(async () => (await h.screen()) === 'settings', 'settings')
    await h.ui.click('[data-page-go="ueber"]')
    await until(async () => {
      return await h.ui.locator('#repair-scan').isEnabled()
        && (await h.ui.locator('#repair-msg').textContent()) !== 'Bekannte Probleme werden geprüft …'
    }, 'repair scan')

    const configRow = h.ui.locator('#repair-list li').filter({ hasText: 'Einstellungen' })
    assert.equal(await configRow.getAttribute('data-status'), 'broken')
    await configRow.locator('button', { hasText: 'Beheben' }).click()
    await until(async () => (await configRow.getAttribute('data-status')) === 'fixed', 'config repaired')
    assert.match(await h.ui.locator('#repair-msg').textContent(), /1 Problem behoben/)

    const backups = readdirSync(h.profile).filter((name) => /^config\.broken-\d{8}-\d{6}\.toml$/.test(name))
    assert.equal(backups.length, 1)
    assert.equal(readFileSync(join(h.profile, backups[0]), 'utf8'), invalidConfig)
    assert.equal(
      readFileSync(join(h.profile, 'config.toml'), 'utf8'),
      readFileSync(join(process.cwd(), 'defaults', 'config.toml'), 'utf8'),
    )
    assert.deepEqual(h.errors, [])
  } finally {
    await h.close()
  }
})
