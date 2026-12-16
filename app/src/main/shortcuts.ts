// Windows shortcuts for Gusearch. The stable launcher has no icon resource of its own, so the
// shortcut carries the colour icon from `%LOCALAPPDATA%\Gusearch\icons`.
import { execFile, execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { ShortcutInfo } from '../core/repair.ts'

const PS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command']
const RUN = { windowsHide: true, timeout: 15_000, encoding: 'utf8' as const }

export const shortcutIconName = 'Gusearch.ico'
export const shortcutsIconPath = (localRoot: string): string => join(localRoot, 'icons', shortcutIconName)

// Writes the chosen colour icon once. Returns "written" only when the file really changed, so a
// normal start does not ask Explorer to rebuild every icon.
export function ensureShortcutIcon(localRoot: string, source: string): 'written' | 'unchanged' | 'missing' {
  try {
    const bytes = readFileSync(source)
    const target = shortcutsIconPath(localRoot)
    try { if (readFileSync(target).equals(bytes)) return 'unchanged' } catch { /* first start or deleted */ }
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, bytes)
    return 'written'
  } catch { return 'missing' }
}

const READ = `
$ErrorActionPreference = 'Stop'
$sh = New-Object -ComObject WScript.Shell
$dirs = @(
  [pscustomobject]@{ kind = 'desktop'; path = (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Gusearch.lnk') },
  [pscustomobject]@{ kind = 'start'; path = (Join-Path ([Environment]::GetFolderPath('Programs')) 'Gusearch.lnk') }
)
$out = foreach ($d in $dirs) {
  $exists = Test-Path -LiteralPath $d.path
  $target = $null
  $icon = $null
  if ($exists) {
    $l = $sh.CreateShortcut($d.path)
    $target = $l.TargetPath
    $icon = $l.IconLocation
  }
  [pscustomobject]@{ kind = $d.kind; path = $d.path; exists = $exists; target = $target; icon = $icon }
}
# -InputObject keeps the array: the pipeline would unwrap a single shortcut into a bare object.
ConvertTo-Json -InputObject @($out) -Compress
`

// null means PowerShell could not read them: the repair then offers to recreate instead of guessing.
export function readShortcuts(): ShortcutInfo[] | null {
  if (process.platform !== 'win32') return []
  try {
    const parsed: unknown = JSON.parse(execFileSync('powershell.exe', [...PS, READ], RUN))
    if (!Array.isArray(parsed)) return null
    return parsed.flatMap((value): ShortcutInfo[] => {
      if (!value || typeof value !== 'object') return []
      const s = value as Record<string, unknown>
      if ((s.kind !== 'desktop' && s.kind !== 'start') || typeof s.path !== 'string') return []
      return [{
        kind: s.kind,
        path: s.path,
        exists: s.exists === true,
        target: typeof s.target === 'string' ? s.target : null,
        icon: typeof s.icon === 'string' ? s.icon : null,
      }]
    })
  } catch { return null }
}

const WRITE = `
$ErrorActionPreference = 'Stop'
$sh = New-Object -ComObject WScript.Shell
$paths = @(
  (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Gusearch.lnk'),
  (Join-Path ([Environment]::GetFolderPath('Programs')) 'Gusearch.lnk')
)
foreach ($path in $paths) {
  if ($env:GUS_SHELL_EXISTING -eq '1' -and -not (Test-Path -LiteralPath $path)) { continue }
  $l = $sh.CreateShortcut($path)
  # Startup: only touch shortcuts that already point at this very launcher. A test build elsewhere leaves
  # the installed shortcuts alone; the repair panel passes 0 and may also fix a wrong target.
  if ($env:GUS_SHELL_TARGET -eq '1' -and $l.TargetPath -ne $env:GUS_SHELL_LAUNCHER) { continue }
  $l.TargetPath = $env:GUS_SHELL_LAUNCHER
  $l.WorkingDirectory = $env:GUS_SHELL_DIR
  $l.IconLocation = $env:GUS_SHELL_ICON + ',0'
  $l.Description = 'Gusearch'
  $l.Arguments = ''
  $l.Save()
}
`

// `onlyExisting` keeps a shortcut the person deleted deleted; the repair panel passes false to recreate both.
// `onlyMatchingTarget` leaves shortcuts of another installation alone (a test build must not rewrite them).
export function writeShortcuts(launcher: string, workingDir: string, icon: string, onlyExisting = false, onlyMatchingTarget = false): boolean {
  if (process.platform !== 'win32') return false
  try {
    execFileSync('powershell.exe', [...PS, WRITE], {
      ...RUN,
      env: {
        ...process.env,
        GUS_SHELL_LAUNCHER: launcher,
        GUS_SHELL_DIR: workingDir,
        GUS_SHELL_ICON: icon,
        GUS_SHELL_EXISTING: onlyExisting ? '1' : '0',
        GUS_SHELL_TARGET: onlyMatchingTarget ? '1' : '0',
      },
    })
    refreshShellIcons()
    return true
  } catch { return false }
}

// Explorer keeps its own icon cache. `ie4uinit -show` is the documented refresh without restarting it;
// SHChangeNotify tells the shell that associations changed.
export function refreshShellIcons(): void {
  if (process.platform !== 'win32') return
  try { execFile('ie4uinit.exe', ['-show'], { windowsHide: true, timeout: 5_000 }, () => {}) } catch { /* older Windows */ }
  const notify = "Add-Type -Namespace Win32 -Name Shell -MemberDefinition '[DllImport(\"shell32.dll\")] public static extern void SHChangeNotify(int eventId, uint flags, IntPtr item1, IntPtr item2);'; [Win32.Shell]::SHChangeNotify(0x8000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)"
  try { execFile('powershell.exe', [...PS, notify], { windowsHide: true, timeout: 5_000 }, () => {}) } catch { /* the icon is still there */ }
}
