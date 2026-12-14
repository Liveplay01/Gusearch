// Update check against GitHub Releases. Pure: parsing and version order only; main does the request and shows the result.
export type UpdateInfo = { version: string; url: string; name: string }

// "v1.2.3", "1.2.3-beta.1" -> [1, 2, 3]; anything else -> null.
export function parseVersion(v: string): [number, number, number] | null {
  const m = /^v?(\d{1,6})\.(\d{1,6})(?:\.(\d{1,6}))?(?:[-+].*)?$/.exec(v.trim())
  return m ? [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)] : null
}

export function isNewer(candidate: string, current: string): boolean {
  const a = parseVersion(candidate), b = parseVersion(current)
  if (!a || !b) return false
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]!
  return false
}

// "owner/name" only: the setting must not become an open request target.
export const validRepo = (r: string): boolean => /^[A-Za-z0-9_.-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/.test(r)

export const releaseApi = (repo: string): string => `https://api.github.com/repos/${repo}/releases/latest`

// The latest non-draft, non-prerelease release when it is newer than `current`. The link is always a github.com page of the same repo.
export function newerRelease(json: unknown, current: string, repo: string): UpdateInfo | null {
  const o = (json && typeof json === 'object' ? json : {}) as { tag_name?: unknown; html_url?: unknown; name?: unknown; draft?: unknown; prerelease?: unknown }
  if (o.draft === true || o.prerelease === true || typeof o.tag_name !== 'string' || !isNewer(o.tag_name, current)) return null
  const fallback = `https://github.com/${repo}/releases/latest`
  const url = typeof o.html_url === 'string' && o.html_url.startsWith(`https://github.com/${repo}/`) ? o.html_url : fallback
  return { version: o.tag_name.replace(/^v/, ''), url, name: typeof o.name === 'string' ? o.name.slice(0, 80) : '' }
}
