// Repairs the things Gusearch owns on Windows: the stable launcher and its active version, the
// shortcuts (including their icon), the Windows browser registration and a broken config.toml.
import { nativeImage } from 'electron'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { loadConfig } from '../core/config.ts'
import { HTML_PROGID, PROGID } from '../core/defaultbrowser.ts'
import { REPAIR_TITLES, repairNeedsFix, repairSummary, safeVersionLabel, shortcutProblem, type RepairId, type RepairItem, type RepairState, type RepairStatus, type ShortcutInfo } from '../core/repair.ts'
import { ensureShortcutIcon, readShortcuts, refreshShellIcons, shortcutsIconPath, writeShortcuts } from './shortcuts.ts'

export type RepairContext = {
  localRoot: string | null
  userData: string
  packaged: boolean
  iconVariant: () => string
  refreshIcon: () => void
}

type FixResult = { ok: boolean; detail?: string }

const WIN = process.platform === 'win32'
const REG = { windowsHide: true, timeout: 5_000, encoding: 'utf8' as const }
const iconSource = (variant: string): string => join(__dirname, 'icons', `gusearch-${variant}.ico`)
const item = (id: RepairId, status: RepairStatus, detail: string, fixable = false): RepairItem => ({
  id, title: REPAIR_TITLES[id], detail, status, fixable,
})

const readText = (path: string): string | null => {
  try { return readFileSync(path, 'utf8') } catch { return null }
}

function regValue(key: string, name: string | null): string | null {
  if (!WIN) return null
  try {
    const out = execFileSync('reg', name === null ? ['query', key, '/ve'] : ['query', key, '/v', name], REG)
    const line = out.split(/\r?\n/).find((entry) => /REG_SZ/i.test(entry))
    return line ? line.replace(/^\s*\S+\s+REG_SZ\s+/i, '').trim() : null
  } catch { return null }
}

function regSet(key: string, name: string | null, data: string): void {
  const args = name === null
    ? ['add', key, '/ve', '/t', 'REG_SZ', '/d', data, '/f']
    : ['add', key, '/v', name, '/t', 'REG_SZ', '/d', data, '/f']
  execFileSync('reg', args, { ...REG, stdio: 'ignore' })
}

// The launcher is the stable Gusearch.exe next to (not inside) the version folders. The running app
// is GusearchApp.exe, so its own path is only a fallback.
function commandLauncher(): string | null {
  const value = regValue('HKCU\\Software\\Clients\\StartMenuInternet\\Gusearch\\shell\\open\\command', null)
  if (!value) return null
  return /^"([^"]+\.exe)"/i.exec(value)?.[1] ?? /^(.+?\.exe)(?:\s|$)/i.exec(value)?.[1] ?? null
}

function findLauncher(shortcuts: ShortcutInfo[] | null): string | null {
  const candidates: (string | null | undefined)[] = [
    process.env.GUSEARCH_LAUNCHER,
    commandLauncher(),
    ...(shortcuts ?? []).map((shortcut) => shortcut.target),
  ]
  if (basename(process.execPath).toLowerCase() === 'gusearchapp.exe') {
    candidates.push(join(dirname(process.execPath), '..', '..', 'Gusearch.exe')) // installed: <app>\versions\<v>\GusearchApp.exe
    candidates.push(join(dirname(process.execPath), '..', 'Gusearch.exe'))
  }
  for (const candidate of candidates) {
    if (!candidate || !/^gusearch\.exe$/i.test(basename(candidate))) continue
    if (existsSync(candidate)) return resolve(candidate)
  }
  return null
}

// The stable launcher next to the version folders of the running installed build. Used on startup, when no
// shortcut or registry read has happened yet.
export function installedLauncher(): string | null {
  if (basename(process.execPath).toLowerCase() !== 'gusearchapp.exe') return null
  const candidate = resolve(join(dirname(process.execPath), '..', '..', 'Gusearch.exe')) // <app>\versions\<version>\GusearchApp.exe
  return existsSync(candidate) ? candidate : null
}

type VersionInfo = {
  initial: string | null
  initialExists: boolean
  active: string | null
  activePresent: boolean
  activeExists: boolean
}

function versionInfo(ctx: RepairContext, launcher: string): VersionInfo {
  const installDir = dirname(launcher)
  const initial = safeVersionLabel(readText(join(installDir, 'initial-version.txt')))
  const initialExists = !!initial && existsSync(join(installDir, 'versions', initial, 'GusearchApp.exe'))
  const activeRaw = ctx.localRoot ? readText(join(ctx.localRoot, 'active-version.txt')) : null
  const active = safeVersionLabel(activeRaw)
  const activeExists = !!active && !!ctx.localRoot && existsSync(join(ctx.localRoot, 'versions', active, 'GusearchApp.exe'))
  return { initial, initialExists, active, activePresent: activeRaw !== null, activeExists }
}

function scanFiles(ctx: RepairContext, launcher: string | null): RepairItem {
  if (!ctx.packaged || !WIN) return item('files', 'ok', 'Nur die installierte Windows-Version wird geprüft.')
  if (!launcher) return item('files', 'unfixable', 'Der stabile Gusearch-Starter fehlt. Bitte Gusearch neu installieren.')
  const v = versionInfo(ctx, launcher)
  if (v.activePresent && !v.activeExists) {
    const version = v.active ? ` ${v.active}` : ''
    if (!v.initialExists) return item('files', 'unfixable', `Die aktive Version${version} und die installierten Programmdateien fehlen. Bitte Gusearch neu installieren.`)
    return item('files', 'broken', `Die aktive Version${version} liegt nicht mehr im Update-Ordner. Die Reparatur fällt auf die installierte Version zurück.`, true)
  }
  if (!v.activeExists && !v.initialExists) return item('files', 'unfixable', 'Die installierten Programmdateien fehlen. Bitte Gusearch neu installieren.')
  return item('files', 'ok', `Version ${v.activeExists ? v.active : v.initial} ist vollständig.`)
}

function fixFiles(ctx: RepairContext): FixResult {
  if (!ctx.localRoot) return { ok: false, detail: 'Der lokale Update-Ordner fehlt.' }
  let changed = false
  for (const name of ['active-version.txt', 'active-version.txt.tmp']) {
    const path = join(ctx.localRoot, name)
    if (existsSync(path)) { rmSync(path, { force: true }); changed = true }
  }
  const versions = join(ctx.localRoot, 'versions')
  if (existsSync(versions)) {
    for (const name of readdirSync(versions)) {
      if (!name.includes('.staging-')) continue
      rmSync(join(versions, name), { recursive: true, force: true })
      changed = true
    }
  }
  return changed
    ? { ok: true, detail: 'Die installierte Version ist wieder aktiv, ein halb geladenes Update wurde aufgeräumt.' }
    : { ok: false, detail: 'Es gab nichts aufzuräumen.' }
}

const shortcutName = (kind: ShortcutInfo['kind']): string => kind === 'desktop' ? 'Desktop-Verknüpfung' : 'Startmenü-Verknüpfung'
const shortcutReason = (problem: 'missing' | 'target' | 'icon'): string =>
  problem === 'missing' ? 'fehlt' : problem === 'target' ? 'zeigt auf einen anderen Pfad' : 'nutzt ein altes Symbol'

function scanShortcuts(ctx: RepairContext, launcher: string | null, shortcuts: ShortcutInfo[] | null): RepairItem {
  if (!ctx.packaged || !WIN) return item('shortcuts', 'ok', 'Verknüpfungen werden nur in der installierten Windows-Version geprüft.')
  if (!launcher) return item('shortcuts', 'unfixable', 'Der stabile Gusearch-Starter fehlt. Bitte Gusearch neu installieren.')
  if (!ctx.localRoot) return item('shortcuts', 'unfixable', 'Der lokale Ordner für das Symbol fehlt.')
  const icon = shortcutsIconPath(ctx.localRoot)
  if (shortcuts === null) return item('shortcuts', 'warn', 'Die Verknüpfungen ließen sich nicht lesen. Die Reparatur legt sie neu an.', existsSync(iconSource(ctx.iconVariant())))
  const problems = shortcuts.flatMap((shortcut) => {
    const problem = shortcutProblem(shortcut, launcher, icon)
    return problem ? [`${shortcutName(shortcut.kind)} ${shortcutReason(problem)}`] : []
  })
  if (!problems.length) return item('shortcuts', 'ok', 'Desktop und Startmenü zeigen auf den Starter und das richtige Symbol.')
  const broken = shortcuts.some((shortcut) => shortcutProblem(shortcut, launcher, icon) === 'target')
  return item('shortcuts', broken ? 'broken' : 'warn', `${problems.join('; ')}. Die Reparatur legt beide Verknüpfungen neu an.`, existsSync(iconSource(ctx.iconVariant())))
}

function fixShortcuts(ctx: RepairContext, launcher: string | null): FixResult {
  if (!ctx.localRoot || !launcher) return { ok: false, detail: 'Der Starter oder der Symbolordner fehlt.' }
  const source = iconSource(ctx.iconVariant())
  if (ensureShortcutIcon(ctx.localRoot, source) === 'missing') return { ok: false, detail: 'Das Symbol fehlt in dieser Version.' }
  if (!writeShortcuts(launcher, dirname(launcher), shortcutsIconPath(ctx.localRoot))) return { ok: false, detail: 'Windows hat die Verknüpfungen nicht angenommen.' }
  return { ok: true, detail: 'Desktop und Startmenü wurden neu angelegt.' }
}

function scanIcon(ctx: RepairContext): RepairItem {
  if (!ctx.packaged || !WIN) return item('icon', 'ok', 'Das Programmsymbol wird nur in der installierten Windows-Version geprüft.')
  const variant = ctx.iconVariant()
  const png = join(__dirname, 'icons', `gusearch-${variant}.png`)
  const ico = iconSource(variant)
  try {
    if (!existsSync(png) || nativeImage.createFromPath(png).isEmpty()) return item('icon', 'unfixable', 'Das Fenstersymbol fehlt in dieser Version. Bitte Gusearch neu installieren.')
    if (!existsSync(ico) || statSync(ico).size === 0) return item('icon', 'unfixable', 'Das Verknüpfungssymbol fehlt in dieser Version. Bitte Gusearch neu installieren.')
  } catch {
    return item('icon', 'unfixable', 'Das Symbol ließ sich nicht lesen. Bitte Gusearch neu installieren.')
  }
  if (!ctx.localRoot) return item('icon', 'unfixable', 'Der lokale Ordner für das Symbol fehlt.')
  const target = shortcutsIconPath(ctx.localRoot)
  let current = false
  try { current = readFileSync(target).equals(readFileSync(ico)) } catch { /* missing or unreadable */ }
  if (!current) return item('icon', 'warn', 'Das Symbol für die Verknüpfungen fehlt oder gehört zu einer anderen Farbe. Die Reparatur schreibt es neu.', true)
  return item('icon', 'ok', `Das Symbol (${variant}) ist vorhanden.`)
}

function fixIcon(ctx: RepairContext): FixResult {
  if (!ctx.localRoot) return { ok: false, detail: 'Der lokale Ordner für das Symbol fehlt.' }
  const variant = ctx.iconVariant()
  const result = ensureShortcutIcon(ctx.localRoot, iconSource(variant))
  if (result === 'missing') return { ok: false, detail: 'Das Symbol fehlt in dieser Version.' }
  ctx.refreshIcon()
  if (result === 'written') refreshShellIcons()
  return { ok: true, detail: `Das Symbol (${variant}) wurde neu geschrieben.` }
}

function browserProblems(launcher: string): string[] {
  const exe = launcher.toLowerCase()
  const command = (key: string): boolean => (regValue(key, null) ?? '').toLowerCase().includes(exe)
  const problems: string[] = []
  if (!command('HKCU\\Software\\Classes\\GusearchURL\\shell\\open\\command')) problems.push('GusearchURL')
  if (!command('HKCU\\Software\\Classes\\GusearchHTML\\shell\\open\\command')) problems.push('GusearchHTML')
  if (!command('HKCU\\Software\\Clients\\StartMenuInternet\\Gusearch\\shell\\open\\command')) problems.push('Startmenü')
  if (regValue('HKCU\\Software\\Clients\\StartMenuInternet\\Gusearch\\Capabilities', 'ApplicationName') !== 'Gusearch') problems.push('Capabilities')
  if ((regValue('HKCU\\Software\\Clients\\StartMenuInternet\\Gusearch\\Capabilities\\URLAssociations', 'http') ?? '').toUpperCase() !== PROGID) problems.push('http')
  if ((regValue('HKCU\\Software\\Clients\\StartMenuInternet\\Gusearch\\Capabilities\\URLAssociations', 'https') ?? '').toUpperCase() !== PROGID) problems.push('https')
  if ((regValue('HKCU\\Software\\RegisteredApplications', 'Gusearch') ?? '') !== 'Software\\Clients\\StartMenuInternet\\Gusearch\\Capabilities') problems.push('RegisteredApplications')
  return problems
}

function scanBrowser(ctx: RepairContext, launcher: string | null): RepairItem {
  if (!ctx.packaged || !WIN) return item('browser', 'ok', 'Browser-Einträge werden nur in der installierten Windows-Version geprüft.')
  if (!launcher) return item('browser', 'unfixable', 'Der stabile Gusearch-Starter fehlt. Bitte Gusearch neu installieren.')
  const problems = browserProblems(launcher)
  if (problems.length) return item('browser', 'warn', `Windows kennt Gusearch nicht mehr vollständig (${problems.join(', ')}). Die Reparatur trägt die Einträge wieder ein.`, true)
  return item('browser', 'ok', 'Windows kennt Gusearch als Browser. Die Auswahl als Standard bleibt in den Windows-Einstellungen.')
}

function fixBrowser(ctx: RepairContext, launcher: string | null): FixResult {
  if (!launcher) return { ok: false, detail: 'Der stabile Gusearch-Starter fehlt.' }
  const command = `"${launcher}"`
  try {
    regSet('HKCU\\Software\\Classes\\GusearchURL', null, 'Gusearch URL')
    regSet('HKCU\\Software\\Classes\\GusearchURL', 'URL Protocol', '')
    regSet('HKCU\\Software\\Classes\\GusearchURL\\shell\\open\\command', null, `${command} "%1"`)
    regSet('HKCU\\Software\\Classes\\GusearchHTML', null, 'Gusearch HTML')
    regSet('HKCU\\Software\\Classes\\GusearchHTML\\shell\\open\\command', null, `${command} "%1"`)
    regSet('HKCU\\Software\\Clients\\StartMenuInternet\\Gusearch', null, 'Gusearch')
    regSet('HKCU\\Software\\Clients\\StartMenuInternet\\Gusearch\\shell\\open\\command', null, command)
    regSet('HKCU\\Software\\Clients\\StartMenuInternet\\Gusearch\\Capabilities', 'ApplicationName', 'Gusearch')
    regSet('HKCU\\Software\\Clients\\StartMenuInternet\\Gusearch\\Capabilities', 'ApplicationDescription', 'Leiser, schneller und umbaubarer Browser')
    regSet('HKCU\\Software\\Clients\\StartMenuInternet\\Gusearch\\Capabilities\\URLAssociations', 'http', PROGID)
    regSet('HKCU\\Software\\Clients\\StartMenuInternet\\Gusearch\\Capabilities\\URLAssociations', 'https', PROGID)
    regSet('HKCU\\Software\\Clients\\StartMenuInternet\\Gusearch\\Capabilities\\FileAssociations', '.html', HTML_PROGID)
    regSet('HKCU\\Software\\Clients\\StartMenuInternet\\Gusearch\\Capabilities\\FileAssociations', '.htm', HTML_PROGID)
    regSet('HKCU\\Software\\RegisteredApplications', 'Gusearch', 'Software\\Clients\\StartMenuInternet\\Gusearch\\Capabilities')
  } catch { return { ok: false, detail: 'Windows hat die Einträge nicht angenommen.' } }
  refreshShellIcons()
  return { ok: true, detail: 'Die Windows-Einträge für Gusearch wurden neu geschrieben.' }
}

function scanConfig(ctx: RepairContext): RepairItem {
  const path = join(ctx.userData, 'config.toml')
  const text = readText(path)
  if (text === null) return item('config', 'broken', 'config.toml fehlt. Die Reparatur schreibt die Standardwerte.', true)
  try {
    const result = loadConfig(text)
    if (result.syntaxError) {
      const message = result.issues[0]?.message ?? 'Syntaxfehler'
      return item('config', 'broken', `config.toml hat einen Syntaxfehler: ${message}. Die Reparatur legt eine Sicherung an und schreibt die Standardwerte.`, true)
    }
    const errors = result.issues.filter((issue) => issue.level === 'error').length
    if (errors) return item('config', 'warn', `${errors} ${errors === 1 ? 'Eintrag ist' : 'Einträge sind'} ungültig. Gusearch nutzt dafür die Standardwerte; die Datei steht unter Erweitert.`)
    return item('config', 'ok', 'config.toml ist lesbar.')
  } catch {
    return item('config', 'broken', 'config.toml ließ sich nicht lesen. Die Reparatur legt eine Sicherung an und schreibt die Standardwerte.', true)
  }
}

function fixConfig(ctx: RepairContext): FixResult {
  const path = join(ctx.userData, 'config.toml')
  const defaults = join(__dirname, 'defaults', 'config.toml')
  const fallback = readText(defaults)
  if (fallback === null) return { ok: false, detail: 'Die Standardeinstellungen fehlen in dieser Version.' }
  let backup = ''
  if (existsSync(path)) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+$/, '').replace('T', '-')
    backup = `config.broken-${stamp}.toml`
    try { copyFileSync(path, join(ctx.userData, backup)) } catch { return { ok: false, detail: 'Die Sicherung ließ sich nicht anlegen.' } }
  }
  const temporary = `${path}.repair.tmp`
  try {
    writeFileSync(temporary, fallback)
    renameSync(temporary, path)
  } catch {
    try { rmSync(temporary, { force: true }) } catch { /* nothing left */ }
    return { ok: false, detail: 'config.toml ließ sich nicht schreiben.' }
  }
  return { ok: true, detail: backup ? `Sicherung angelegt: ${backup}. Die Standardwerte sind aktiv.` : 'Die Standardwerte sind aktiv.' }
}

export function scanRepair(ctx: RepairContext): RepairState {
  const shortcuts = WIN ? readShortcuts() : null
  const launcher = findLauncher(shortcuts)
  const items = [
    scanFiles(ctx, launcher),
    scanShortcuts(ctx, launcher, shortcuts),
    scanIcon(ctx),
    scanBrowser(ctx, launcher),
    scanConfig(ctx),
  ]
  return { items, message: repairSummary(items), scanned: true }
}

export function runRepair(ctx: RepairContext, id?: RepairId): RepairState {
  const before = scanRepair(ctx)
  const shortcuts = WIN ? readShortcuts() : null
  const launcher = findLauncher(shortcuts)
  const targets = before.items.filter((entry) => repairNeedsFix(entry) && (!id || entry.id === id))
  const results = new Map<RepairId, FixResult>()
  for (const target of targets) {
    try {
      switch (target.id) {
        case 'files': results.set(target.id, fixFiles(ctx)); break
        case 'shortcuts': results.set(target.id, fixShortcuts(ctx, launcher)); break
        case 'icon': results.set(target.id, fixIcon(ctx)); break
        case 'browser': results.set(target.id, fixBrowser(ctx, launcher)); break
        case 'config': results.set(target.id, fixConfig(ctx)); break
      }
    } catch (error) {
      console.warn('repair:', error)
    }
  }
  const after = scanRepair(ctx)
  const items = after.items.map((entry) => {
    const result = results.get(entry.id)
    return result?.ok && entry.status === 'ok' ? { ...entry, status: 'fixed' as const, detail: result.detail ?? entry.detail } : entry
  })
  return { items, message: repairSummary(items), scanned: true }
}
