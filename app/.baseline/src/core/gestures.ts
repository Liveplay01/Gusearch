// Right-button mouse gestures: a code of up to three strokes (L R U D) runs a shortcut action or a palette command. Pure.
// The table in config.toml ([gestures]) overrides the defaults; an empty value switches one off.
export const DEFAULT_GESTURES: Record<string, string> = {
  L: 'back',
  R: 'forward',
  D: 'focus_bar', // also drops the text selection first, so the bar starts clean
  DR: 'close_tab',
  U: 'scroll_top',
  UD: 'reload',
}

/** Targets that are not shortcut actions or palette commands: handled by the tab itself. */
export const GESTURE_BUILTINS = ['scroll_top', 'scroll_bottom'] as const

export const validCode = (code: string): boolean => /^[LRUD]{1,3}$/.test(code)

/** The raw [gestures] table: keeps valid codes with a plain id (or "" = off). */
export function parseGestures(raw: unknown): { table: Record<string, string>; problems: string[] } {
  const table: Record<string, string> = {}
  const problems: string[] = []
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { table, problems }
  for (const [code, v] of Object.entries(raw as Record<string, unknown>)) {
    const c = code.toUpperCase()
    if (!validCode(c)) { problems.push(`gestures.${code}: erwartet 1 bis 3 Striche aus L, R, U, D`); continue }
    if (typeof v !== 'string' || !/^[a-z_:0-9]{0,40}$/.test(v)) { problems.push(`gestures.${code}: erwartet den Namen einer Aktion oder eines Befehls, leer = aus`); continue }
    table[c] = v
  }
  return { table, problems }
}

/** What a stroke sequence does. `known` says whether an id is a real action or command; unknown ids do nothing. */
export function gestureTarget(codeRaw: string[], custom: Record<string, string>, known: (id: string) => boolean): string | null {
  const code = codeRaw.slice(0, 3).join('')
  for (const c of [code, code.slice(0, 2)]) { // three strokes first; if no rule has them, the first two count (as before)
    if (!c) continue
    const id = Object.hasOwn(custom, c) ? custom[c]! : DEFAULT_GESTURES[c]
    if (id === undefined) continue
    if (id === '') return null
    return (GESTURE_BUILTINS as readonly string[]).includes(id) || known(id) ? id : null
  }
  return null
}
