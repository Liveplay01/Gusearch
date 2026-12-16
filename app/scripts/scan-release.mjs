// Uploads every unique release installer to VirusTotal and prints which engines complain.
// A free API key lives at https://www.virustotal.com/gui/my-apikey and belongs in the VT_API_KEY secret.
// The workflow runs this with continue-on-error: a slow or broken upload must never block a release.
import { createHash } from 'node:crypto'
import { createReadStream, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const key = process.env.VT_API_KEY
if (!key) throw new Error('VT_API_KEY is missing: add the repository secret or run without npm run scan')

const api = 'https://www.virustotal.com/api/v3'
const release = join(process.cwd(), 'release')
const pollInterval = 20_000
const pollLimit = 24 // eight minutes is plenty for a 150 MB setup

async function sha256(file) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}

async function vt(path, init = {}) {
  const response = await fetch(`${api}${path}`, { ...init, headers: { 'x-apikey': key, ...(init.headers ?? {}) } })
  if (!response.ok) throw new Error(`VirusTotal ${response.status} for ${path}: ${(await response.text()).slice(0, 200)}`)
  return response.json()
}

async function upload(file, name, size) {
  // Files above 32 MB may only go to the dedicated upload URL.
  const target = size > 32 * 1024 * 1024 ? (await vt('/files/upload_url')).data : `${api}/files`
  const body = new FormData()
  body.append('file', new Blob([readFileSync(file)]), name)
  const response = await fetch(target, { method: 'POST', headers: { 'x-apikey': key }, body })
  if (!response.ok) throw new Error(`VirusTotal upload ${response.status}: ${(await response.text()).slice(0, 200)}`)
  return (await response.json()).data.id
}

async function verdict(analysis) {
  for (let attempt = 0; attempt < pollLimit; attempt++) {
    const report = await vt(`/analyses/${analysis}`)
    if (report.data.attributes.status === 'completed') return report.data.attributes
    await new Promise((resolve) => setTimeout(resolve, pollInterval))
  }
  throw new Error(`VirusTotal analysis ${analysis} did not finish in time`)
}

function summarise(attributes) {
  const hits = Object.entries(attributes.results ?? {})
    .filter(([, result]) => result.category === 'malicious' || result.category === 'suspicious')
    .map(([engine, result]) => `${engine}: ${result.result ?? result.category}`)
  const total = Object.keys(attributes.results ?? {}).length
  return { hits, total }
}

// Gusearch-Setup.exe is a byte-identical copy of the versioned installer, so hashing avoids scanning it twice.
const byHash = new Map()
for (const name of readdirSync(release).filter((entry) => entry.toLowerCase().endsWith('.exe')).sort()) {
  const file = join(release, name)
  const hash = await sha256(file)
  byHash.set(hash, [...(byHash.get(hash) ?? []), { name, file, size: statSync(file).size }])
}

let flagged = 0
for (const [hash, files] of byHash) {
  const first = files[0]
  console.log(`Scanning ${files.map((entry) => entry.name).join(', ')} (${first.size} bytes)`)
  const analysis = await upload(first.file, first.name, first.size)
  const { hits, total } = summarise(await verdict(analysis))
  const report = `https://www.virustotal.com/gui/file/${hash}`
  console.log(`  ${hits.length}/${total} engines flagged it`)
  for (const hit of hits) console.log(`  · ${hit}`)
  console.log(`  ${report}`)
  flagged += hits.length
}

if (process.env.GITHUB_STEP_SUMMARY) {
  const { appendFileSync } = await import('node:fs')
  const lines = [`## VirusTotal`, '', ...(flagged ? [`${flagged} engine hit(s), see the log for names.`] : ['No engine flagged the release files.']), '']
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`, 'utf8')
}
