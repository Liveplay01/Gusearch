import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

const owner = process.env.GITHUB_REPOSITORY?.split('/')[0] ?? 'Liveplay01'
const repo = process.env.GITHUB_REPOSITORY?.split('/')[1] ?? 'Gusearch'
const tag = process.env.RELEASE_TAG ?? process.env.GITHUB_REF_NAME
const version = JSON.parse(readFileSync('package.json', 'utf8')).version
if (!tag || tag.replace(/^v/, '') !== version) throw new Error(`Release tag ${tag ?? '(missing)'} does not match app version ${version}`)

const githubHeaders = {
  accept: 'application/vnd.github+json',
  'user-agent': 'Gusearch-release-builder',
  ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
}

async function json(url: string) {
  const response = await fetch(url, { headers: githubHeaders })
  if (!response.ok) throw new Error(`GitHub API ${response.status}: ${url}`)
  return response.json()
}

const releases = await json(`https://api.github.com/repos/${owner}/${repo}/releases?per_page=100`)
if (!Array.isArray(releases)) throw new Error('GitHub returned an invalid release list')
const previous = releases.find((release) => release && release.tag_name !== tag && release.draft !== true && release.prerelease !== true)
let previousFiles: Array<{ path: string; size: number; sha512: string }> = []
if (previous) {
  const manifestAsset = previous.assets?.find((asset) => asset?.name === 'update-manifest.json')
  if (manifestAsset?.browser_download_url) {
    const response = await fetch(manifestAsset.browser_download_url, { headers: { 'user-agent': 'Gusearch-release-builder' } })
    if (!response.ok) throw new Error(`Could not download previous update manifest: HTTP ${response.status}`)
    const previousManifest = await response.json()
    if (previousManifest && previousManifest.schema === 2 && Array.isArray(previousManifest.files)) {
      previousFiles = previousManifest.files
    }
  }
}

const payloadRoot = join('release', 'win-unpacked')
if (!existsSync(join(payloadRoot, 'Gusearch.exe'))) throw new Error(`Flat application payload is missing: ${payloadRoot}`)

const payloadZip = join('release', `update-payload-${version}.zip`)
if (existsSync(payloadZip)) rmSync(payloadZip, { force: true })
execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `Compress-Archive -Path '${join(payloadRoot, '*')}/*' -DestinationPath '${payloadZip}' -Force`], { stdio: 'inherit' })

const plainHash = (bytes: Uint8Array): string => createHash('sha512').update(bytes).digest('base64')

const files: Array<{ path: string; size: number; sha512: string; url: string }> = []
const visit = (dir: string, basePath: string = ''): void => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const absolute = join(dir, entry.name)
    const relPath = basePath ? `${basePath}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      visit(absolute, relPath)
    } else if (entry.isFile()) {
      const bytes = readFileSync(absolute)
      files.push({ path: relPath, size: bytes.length, sha512: plainHash(bytes), url: '' })
    }
  }
}
visit(payloadRoot)

files.sort((a, b) => a.path.localeCompare(b.path))

const previousByHash = new Map(previousFiles.map((file) => [`${file.size}:${file.sha512}`, file.url]))
const payloadUrl = `https://github.com/${owner}/${repo}/releases/download/${encodeURIComponent(tag)}/update-payload-${version}.zip`

for (const file of files) {
  const oldUrl = previousByHash.get(`${file.size}:${file.sha512}`)
  file.url = oldUrl ?? payloadUrl
}

writeFileSync(join('release', 'update-manifest.json'), `${JSON.stringify({ schema: 2, version, payloadUrl, files }, null, 2)}\n`, 'utf8')
console.log(`Created update manifest for ${version}: ${files.length} files, 1 payload asset`)
