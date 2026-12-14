import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const hook = createRequire(import.meta.url)('../../build/aftersign.cjs').default

test('a CI build without EVS login fails instead of publishing a release without DRM signature', async () => {
  const old = { ...process.env }
  process.env.CI = 'true'
  delete process.env.EVS_ACCOUNT_NAME
  delete process.env.EVS_PASSWD
  try {
    await assert.rejects(hook({ electronPlatformName: 'win32', appOutDir: 'nowhere' }), /EVS_ACCOUNT_NAME/)
  } finally { process.env = old }
})
