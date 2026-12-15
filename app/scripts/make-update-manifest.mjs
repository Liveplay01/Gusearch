import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { payloadFiles, parseUpdateManifest } from '../src/core/versioned-update.ts'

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

async function json(url) {
  const response = await fetch(url, { headers: githubHeaders })
  if (!response.ok) throw new Error(`GitHub API ${response.status}: ${url}`)
  return response.json()
}

const releases = await json(`https://api.github.com/repos/${owner}/${repo}/releases?per_page=100`)
if (!Array.isArray(releases)) throw new Error('GitHub returned an invalid release list')
const previous = releases.find((release) => release && release.tag_name !== tag && release.draft !== true && release.prerelease !== true)
let previousFiles = []
if (previous) {
  const manifestAsset = previous.assets?.find((asset) => asset?.name === 'update-manifest.json')
  if (manifestAsset?.browser_download_url) {
    const response = await fetch(manifestAsset.browser_download_url, { headers: { 'user-agent': 'Gusearch-release-builder' } })
    if (!response.ok) throw new Error(`Could not download previous update manifest: HTTP ${response.status}`)
    previousFiles = parseUpdateManifest(await response.json(), previous.tag_name.replace(/^v/, ''), owner, repo).files
  }
}

const payloadRoot = join('release', 'win-unpacked', 'versions', version)
if (!existsSync(payloadRoot)) throw new Error(`Versioned application payload is missing: ${payloadRoot}`)
const assetDir = join('release', 'update-assets')
rmSync(assetDir, { recursive: true, force: true })
mkdirSync(assetDir, { recursive: true })

const previousByHash = new Map(previousFiles.map((file) => [`${file.size}:${file.sha512}`, file.url]))
const files = []
for (const file of payloadFiles(payloadRoot)) {
  const oldUrl = previousByHash.get(`${file.size}:${file.sha512}`)
  if (oldUrl) {
    files.push({ ...file, url: oldUrl })
    continue
  }
  const source = join(payloadRoot, ...file.path.split('/'))
  const assetName = `payload-${createHash('sha256').update(readFileSync(source)).digest('hex')}.bin`
  copyFileSync(source, join(assetDir, assetName))
  files.push({
    ...file,
    url: `https://github.com/${owner}/${repo}/releases/download/${encodeURIComponent(tag)}/${assetName}`,
  })
}

writeFileSync(join('release', 'update-manifest.json'), `${JSON.stringify({ schema: 1, version, files }, null, 2)}\n`, 'utf8')
console.log(`Created update manifest for ${version}: ${files.length} files, ${readdirSync(assetDir).length} new assets`)
