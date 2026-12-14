// Creates Windows shortcuts (Desktop + Start menu) that launch Gusearch with its own icon.
// Run: npm run shortcut [-- <variant>]   variant = orange | blue | green | violet | rose | white | black (default: orange)
// Needs `npm run icons` once (build/icons/*.ico) and `npm run build` (dist/).
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'

if (process.platform !== 'win32') { console.error('shortcuts: Windows only'); process.exit(1) }
const variant = process.argv[2] ?? 'orange'
const root = resolve(import.meta.dirname, '..')
const ico = resolve(root, `build/icons/gusearch-${variant}.ico`)
const exe = resolve(root, 'node_modules/electron/dist/electron.exe')
if (!existsSync(ico)) { console.error(`missing ${ico}: run npm run icons (and check the variant name)`); process.exit(1) }
if (!existsSync(exe)) { console.error(`missing ${exe}: run npm install`); process.exit(1) }

// Paths go in through the environment so no quoting can break the script.
const ps = `
$sh = New-Object -ComObject WScript.Shell
$dirs = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))
foreach ($d in $dirs) {
  $p = Join-Path $d 'Gusearch.lnk'
  $l = $sh.CreateShortcut($p)
  $l.TargetPath = $env:GUS_EXE
  $l.Arguments = '"' + $env:GUS_APP + '"'
  $l.WorkingDirectory = $env:GUS_APP
  $l.IconLocation = $env:GUS_ICO + ',0'
  $l.Description = 'Gusearch'
  $l.Save()
  Write-Output $p
}`
const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
  env: { ...process.env, GUS_EXE: exe, GUS_APP: root, GUS_ICO: ico }, encoding: 'utf8',
})
console.log(`shortcuts (${variant}):\n${out.trim()}`)
