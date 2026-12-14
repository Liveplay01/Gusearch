// The right-click menu of the notebook. The notes UI says what the entries are, the shell draws them like every menu
// (main/menus.ts) and only the pick goes back. Clipboard work happens only for a role the person has just picked.
import { Menu, webContents, type MenuItemConstructorOptions, type WebContents } from 'electron'
import type { InvokeChannel, NoteMenuItem } from '../shared/types.ts'

const ROLES = ['cut', 'copy', 'paste', 'selectAll'] as const
type Role = (typeof ROLES)[number]

export function notesMenu(on: (ch: InvokeChannel, fn: (...a: unknown[]) => unknown) => void): void {
  let allowed: { wc: WebContents; role: Role } | null = null
  on('notes:menu', (raw) => new Promise<string | null>((resolve) => {
    const wc = webContents.getFocusedWebContents() // the view that was right-clicked
    let picked: string | null = null
    const build = (items: unknown, depth: number): MenuItemConstructorOptions[] => (Array.isArray(items) ? items.slice(0, 60) : []).map((i: NoteMenuItem) => {
      if (i === 'sep' || !i || typeof i !== 'object') return { type: 'separator' }
      const label = String(i.label ?? '').slice(0, 80)
      if (i.sub) return { label, submenu: depth < 2 ? build(i.sub, depth + 1) : [] }
      return { label, enabled: i.enabled !== false, click: () => {
        picked = String(i.id ?? '').slice(0, 200)
        const role = ROLES.find((r) => r === picked)
        allowed = role && wc ? { wc, role } : null
      } }
    })
    const menu = Menu.buildFromTemplate(build(raw, 0))
    menu.popup({ callback: () => setTimeout(() => { if (wc && !wc.isDestroyed()) wc.focus(); resolve(picked) }) })
  }))
  on('notes:edit', (role) => {
    const a = allowed
    if (!a || a.role !== role || a.wc.isDestroyed()) return
    allowed = null // one pick, one use
    a.wc[a.role]()
  })
}
