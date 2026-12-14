// Accelerator strings ("Ctrl+Shift+T") and matching against key events. Pure.
export type KeyInput = { key: string; ctrl: boolean; shift: boolean; alt: boolean; meta: boolean }
export type Accel = { key: string; ctrl: boolean; shift: boolean; alt: boolean }

const ALIASES: Record<string, string> = {
  esc: 'escape', plus: '+', space: ' ', del: 'delete', return: 'enter',
  left: 'arrowleft', right: 'arrowright', up: 'arrowup', down: 'arrowdown',
}

export function parseAccel(text: string): Accel | null {
  const parts = text.split('+').map((p) => p.trim()).filter(Boolean)
  // "Ctrl++" ends with an empty part: the plus key itself.
  if (text.trim().endsWith('++')) parts.push('+')
  if (!parts.length) return null
  const acc: Accel = { key: '', ctrl: false, shift: false, alt: false }
  for (const p of parts) {
    const l = p.toLowerCase()
    if (l === 'ctrl' || l === 'control' || l === 'strg' || l === 'cmdorctrl') acc.ctrl = true
    else if (l === 'shift') acc.shift = true
    else if (l === 'alt') acc.alt = true
    else if (acc.key) return null
    else acc.key = ALIASES[l] ?? l
  }
  return acc.key ? acc : null
}

// Electron's globalShortcut wants "Ctrl+Alt+Left", not "ArrowLeft"; a space is "Space".
export function toElectronAccel(a: Accel): string {
  const key = a.key === ' ' ? 'Space' : a.key.startsWith('arrow') ? a.key.slice(5) : a.key
  const name = key.length === 1 ? key.toUpperCase() : key[0]!.toUpperCase() + key.slice(1)
  return [a.ctrl && 'Ctrl', a.shift && 'Shift', a.alt && 'Alt', name].filter(Boolean).join('+')
}

export function matches(a: Accel, e: KeyInput): boolean {
  if (e.meta) return false
  return a.ctrl === e.ctrl && a.shift === e.shift && a.alt === e.alt && a.key === e.key.toLowerCase()
}

// Pretty form for the UI: "Ctrl+Shift+T" -> "Strg ⇧ T"
export function label(text: string): string {
  const a = parseAccel(text)
  if (!a) return text
  const key = a.key.length === 1 ? a.key.toUpperCase() : a.key.charAt(0).toUpperCase() + a.key.slice(1)
  return [a.ctrl && 'Strg', a.shift && 'Umschalt', a.alt && 'Alt', key].filter(Boolean).join(' ')
}

// Builds an accelerator string from a key event, for the shortcut editor. Returns null while only modifiers are held.
export function fromEvent(e: { key: string; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean }): string | null {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key) || e.metaKey) return null
  const key = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key
  const special = /^(F\d{1,2}|Escape|Delete|Enter|Tab)$/.test(key)
  if (!e.ctrlKey && !e.altKey && !special) return null // a bare letter would steal typing
  return [e.ctrlKey && 'Ctrl', e.shiftKey && 'Shift', e.altKey && 'Alt', key].filter(Boolean).join('+')
}
