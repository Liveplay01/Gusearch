// A profile switch hands the window over: the other profile's process starts, shows its window, and only then this one leaves.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { launch, until } from './harness.mjs'

const running = (pid) => { try { process.kill(pid, 0); return true } catch { return false } }
const childrenOf = (id) => execFileSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='${basename(process.env.GUS_E2E_EXE || 'electron.exe')}'" | Where-Object { $_.CommandLine -match '--profile=${id}' -and $_.CommandLine -notmatch '--type=' } | ForEach-Object { $_.ProcessId }`], { encoding: 'utf8' }).split(/\s+/).filter(Boolean).map(Number)

test('switching the profile hands the window to a new process without asking', { skip: process.platform !== 'win32' }, async () => {
  const h = await launch({ port: 9477 })
  let id = ''
  try {
    id = await h.ui.evaluate(() => window.gus.invoke('profile:create', 'Zweit'))
    await h.ui.evaluate((p) => { void window.gus.invoke('profile:switch', p) }, id)
    await until(() => !running(h.pid), 'first process left', 30000)
    assert.ok(!existsSync(join(h.profile, 'handoff.json')), 'the new window showed and took over')
    assert.equal(JSON.parse(readFileSync(join(h.profile, 'profiles.json'), 'utf8')).active, id)
    assert.equal(childrenOf(id).length, 1, 'the other profile runs')
  } finally {
    for (const pid of id ? childrenOf(id) : []) process.kill(pid)
    await h.close()
  }
})
