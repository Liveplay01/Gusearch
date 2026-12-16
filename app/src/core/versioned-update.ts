import { createHash } from 'node:crypto'
import { copyFileSync, createReadStream, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, sep } from 'node:path'

export type UpdateFile = { path: string; url: string; size: number; sha512: string }
export type UpdateManifest = { schema: 1 | 2; version: string; payloadUrl?: string; files: UpdateFile[] }

const plainHash = (bytes: Uint8Array): string => createHash('sha512').update(bytes).digest('base64')

export function isUpdateVersionNewer(candidate: string, current: string): boolean {
  const parse = (value: string): { core: number[]; prerelease: string[] } | null => {
    const match = /^v?(\d{1,6})\.(\d{1,6})(?:\.(\d{1,6}))?(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z.-]+)?$/.exec(value.trim())
    return match ? { core: [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)], prerelease: match[4]?.split('.') ?? [] } : null
  }
  const a = parse(candidate), b = parse(current)
  if (!a || !b) return false
  for (let i = 0; i < a.core.length; i++) if (a.core[i] !== b.core[i]) return a.core[i]! > b.core[i]!
  if (a.prerelease.length === 0 || b.prerelease.length === 0) return a.prerelease.length === 0 && b.prerelease.length > 0
  for (let i = 0; i < Math.min(a.prerelease.length, b.prerelease.length); i++) {
    const x = a.prerelease[i]!, y = b.prerelease[i]!
    if (x === y) continue
    const xn = /^\d+$/.test(x), yn = /^\d+$/.test(y)
    if (xn && yn) return x.length === y.length ? x > y : x.length > y.length
    if (xn !== yn) return !xn
    return x > y
  }
  return a.prerelease.length > b.prerelease.length
}

export function validUpdatePath(path: string): boolean {
  if (!path || path.length > 1024 || path.startsWith('/') || path.includes('\\') || path.includes('\0')) return false
  const parts = path.split('/')
  return parts.every((part) =>
    part !== '' &&
    part !== '.' &&
    part !== '..' &&
    !/[<>:"|?*\x00-\x1f]/.test(part) &&
    !/[. ]$/.test(part) &&
    !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part),
  )
}

export function parseUpdateManifest(value: unknown, version: string, owner: string, repo: string): UpdateManifest {
  if (!value || typeof value !== 'object') throw new Error('Update-Manifest ist kein Objekt')
  const manifest = value as { schema?: unknown; version?: unknown; payloadUrl?: unknown; files?: unknown }
  if (manifest.schema !== 1 && manifest.schema !== 2) throw new Error('Update-Manifest hat unbekanntes Schema')
  const seen = new Set<string>()
  const files = (manifest.files as unknown[]).map((value): UpdateFile => {
    if (!value || typeof value !== 'object') throw new Error('Ungültiger Eintrag im Update-Manifest')
    const file = value as { path?: unknown; url?: unknown; size?: unknown; sha512?: unknown }
    if (typeof file.path !== 'string' || !validUpdatePath(file.path) || seen.has(file.path)) throw new Error('Ungültiger oder doppelter Dateipfad im Update-Manifest')
    if (typeof file.url !== 'string' || typeof file.sha512 !== 'string' || typeof file.size !== 'number' || !Number.isSafeInteger(file.size) || file.size < 0) {
      throw new Error(`Ungültige Update-Datei: ${file.path}`)
    }
    let url: URL
    try { url = new URL(file.url) } catch { throw new Error(`Ungültige Download-URL: ${file.path}`) }
    if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.port || url.username || url.password || url.search || url.hash ||
      !url.pathname.startsWith(`/${owner}/${repo}/releases/download/`)) {
      throw new Error(`Update-Datei verweist nicht auf GitHub Releases: ${file.path}`)
    }
    if (Buffer.from(file.sha512, 'base64').toString('base64') !== file.sha512 || Buffer.from(file.sha512, 'base64').length !== 64) {
      throw new Error(`Ungültiger SHA-512-Hash: ${file.path}`)
    }
    seen.add(file.path)
    return { path: file.path, url: file.url, size: file.size, sha512: file.sha512 }
  })
  if (!seen.has('GusearchApp.exe') || !seen.has('resources/app.asar')) throw new Error('Update-Manifest enthält keine vollständige Gusearch-Anwendung')
  if (manifest.schema === 2) {
    if (typeof manifest.payloadUrl !== 'string') throw new Error('Schema 2 benötigt payloadUrl')
    try { new URL(manifest.payloadUrl) } catch { throw new Error('Ungültige payloadUrl') }
  }
  if (typeof manifest.version === 'string' && manifest.version !== version) throw new Error('Update-Manifest passt nicht zur Release-Version')
  return { schema: manifest.schema, version, payloadUrl: manifest.schema === 2 ? (manifest.payloadUrl as string) : undefined, files }
}

export async function hashFile(path: string): Promise<string> {
  const hash = createHash('sha512')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('base64')
}

async function matches(path: string, file: UpdateFile): Promise<boolean> {
  try { return statSync(path).size === file.size && await hashFile(path) === file.sha512 } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

function installLinkOrCopy(from: string, to: string): void {
  try { linkSync(from, to) } catch { copyFileSync(from, to) }
}

export async function stageUpdateFiles(options: {
  currentDir: string
  targetDir: string
  version: string
  files: UpdateFile[]
  download: (file: UpdateFile, temporaryPath: string) => Promise<void>
  onProgress?: (percent: number) => void
}): Promise<void> {
  const { currentDir, targetDir, version, files, download, onProgress } = options
  const marker = join(targetDir, '.gusearch-version')
  if (existsSync(targetDir)) {
    let existingVersion = ''
    try { existingVersion = readFileSync(marker, 'utf8').trim() } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    if (existingVersion && existingVersion !== version) throw new Error('Der Zielordner des Updates gehört nicht zu dieser Version')
    if (existingVersion === version) {
      const complete = await Promise.all(files.map((file) => matches(join(targetDir, ...file.path.split('/')), file)))
      if (complete.every(Boolean)) { onProgress?.(100); return }
    }
    rmSync(targetDir, { recursive: true, force: true })
  }

  mkdirSync(dirname(targetDir), { recursive: true })
  for (const name of readdirSync(dirname(targetDir))) {
    if (name.startsWith(`${basename(targetDir)}.staging-`)) rmSync(join(dirname(targetDir), name), { recursive: true, force: true })
  }
  const staging = `${targetDir}.staging-${process.pid}-${Date.now()}`
  rmSync(staging, { recursive: true, force: true })
  mkdirSync(staging, { recursive: true })
  const total = files.reduce((sum, file) => sum + file.size, 0)
  let completed = 0
  let next = 0
  let stopScheduling = false
  const workers = Array.from({ length: Math.min(4, Math.max(1, files.length)) }, async () => {
    while (!stopScheduling) {
      const index = next++
      const file = files[index]
      if (!file) return
      try {
        const destination = join(staging, ...file.path.split('/'))
        mkdirSync(dirname(destination), { recursive: true })
        const current = join(currentDir, ...file.path.split('/'))
        if (await matches(current, file)) {
          installLinkOrCopy(current, destination)
        } else {
          const temporary = `${destination}.tmp`
          await download(file, temporary)
          if (statSync(temporary).size !== file.size || await hashFile(temporary) !== file.sha512) throw new Error(`Update-Datei ist beschädigt: ${file.path}`)
          renameSync(temporary, destination)
        }
        completed += file.size
        onProgress?.(total === 0 ? 100 : Math.min(100, Math.round(completed * 100 / total)))
      } catch (error) {
        stopScheduling = true
        throw error
      }
    }
  })
  try {
    const results = await Promise.allSettled(workers)
    const failed = results.find((result): result is PromiseRejectedResult => result.status === 'rejected')
    if (failed) throw failed.reason
    writeFileSync(join(staging, '.gusearch-version'), version, 'utf8')
    renameSync(staging, targetDir)
    onProgress?.(100)
  } catch (error) {
    rmSync(staging, { recursive: true, force: true })
    throw error
  }
}

export function payloadFiles(root: string): Array<{ path: string; size: number; sha512: string }> {
  const files: Array<{ path: string; size: number; sha512: string }> = []
  const visit = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const absolute = join(dir, entry.name)
      if (entry.isDirectory()) visit(absolute)
      else if (entry.isFile()) {
        const path = relative(root, absolute).split(sep).join('/')
        if (!validUpdatePath(path)) throw new Error(`Unsafe update path: ${path}`)
        const bytes = readFileSync(absolute)
        files.push({ path, size: bytes.length, sha512: plainHash(bytes) })
      } else throw new Error(`Unsupported update payload entry: ${absolute}`)
    }
  }
  visit(root)
  return files.sort((a, b) => a.path.localeCompare(b.path))
}
