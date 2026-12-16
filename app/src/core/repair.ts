// Known-problem checks for the installed Windows build. The rules and wording live here (pure);
// shortcuts, registry entries and files are handled in main/repair.ts.

export type RepairId = 'files' | 'shortcuts' | 'icon' | 'browser' | 'config'
export type RepairStatus = 'ok' | 'warn' | 'broken' | 'unfixable' | 'fixed'

export type RepairItem = {
  id: RepairId
  title: string
  detail: string
  status: RepairStatus
  fixable: boolean
}

export type RepairState = {
  items: RepairItem[]
  message: string
  scanned: boolean
}

export const REPAIR_IDS: readonly RepairId[] = ['files', 'shortcuts', 'icon', 'browser', 'config']

export const REPAIR_TITLES: Record<RepairId, string> = {
  files: 'Programmdateien',
  shortcuts: 'Verknüpfungen',
  icon: 'Programmsymbol',
  browser: 'Browser-Einträge',
  config: 'Einstellungen',
}

export type ShortcutKind = 'desktop' | 'start'

export type ShortcutInfo = {
  kind: ShortcutKind
  path: string
  exists: boolean
  target: string | null
  icon: string | null
}

export function isRepairId(value: unknown): value is RepairId {
  return typeof value === 'string' && (REPAIR_IDS as readonly string[]).includes(value)
}

// The launcher accepts the same character set; an update marker never becomes a path.
export function safeVersionLabel(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const label = value.trim()
  return label.length > 0 && label.length <= 80 && /^[0-9A-Za-z.+-]+$/.test(label) ? label : null
}

const samePath = (a: string, b: string): boolean =>
  a.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase() === b.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase()

export function isShortcutTarget(target: string | null | undefined, launcher: string): boolean {
  return typeof target === 'string' && target.length > 0 && samePath(target, launcher)
}

// WScript.Shell returns "C:\...\Gusearch.ico,0"; quotes and a trailing index are not part of the path.
export function iconLocationMatches(value: string | null | undefined, icon: string): boolean {
  if (typeof value !== 'string') return false
  const path = value.trim().replace(/,\s*-?\d+\s*$/, '').trim().replace(/^"|"$/g, '').trim()
  return path.length > 0 && samePath(path, icon)
}

export function shortcutProblem(shortcut: ShortcutInfo, launcher: string, icon: string): 'missing' | 'target' | 'icon' | null {
  if (!shortcut.exists) return 'missing'
  if (!isShortcutTarget(shortcut.target, launcher)) return 'target'
  if (!iconLocationMatches(shortcut.icon, icon)) return 'icon'
  return null
}

// A repaired or intact item must not keep its button: only an open problem can still be fixed.
export function repairNeedsFix(item: RepairItem): boolean {
  return item.fixable && item.status !== 'ok' && item.status !== 'fixed'
}

export function repairHasWork(items: RepairItem[]): boolean {
  return items.some(repairNeedsFix)
}

export function repairSummary(items: RepairItem[]): string {
  const fixed = items.filter((item) => item.status === 'fixed').length
  const problems = items.filter((item) => item.status === 'broken' || item.status === 'unfixable').length
  const warnings = items.filter((item) => item.status === 'warn').length
  if (fixed) {
    const left = problems
      ? `${problems} ${problems === 1 ? 'Problem' : 'Probleme'} offen`
      : warnings ? `${warnings} ${warnings === 1 ? 'Hinweis' : 'Hinweise'} offen` : ''
    const done = `${fixed} ${fixed === 1 ? 'Problem' : 'Probleme'} behoben`
    return left ? `${done}, ${left}` : done
  }
  if (problems) return `${problems} ${problems === 1 ? 'Problem' : 'Probleme'} gefunden`
  if (warnings) return `${warnings} ${warnings === 1 ? 'Hinweis' : 'Hinweise'}`
  return 'Keine bekannten Probleme'
}
