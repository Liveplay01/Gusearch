// Finds Arc's sidebar file on this PC (the Store version keeps it under Packages). Read-only; returns nothing when Arc is not installed.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

export function findArcSidebar(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const base = env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Packages')
  if (!base) return undefined
  let dirs: string[] = []
  try { dirs = readdirSync(base).filter((d) => /^TheBrowserCompany\.Arc/i.test(d)) } catch { return undefined }
  for (const d of dirs) {
    const f = join(base, d, 'LocalCache', 'Local', 'Arc', 'StorableSidebar.json')
    if (existsSync(f)) return f
  }
  return undefined
}
