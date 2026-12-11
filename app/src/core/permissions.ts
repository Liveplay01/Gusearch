// Site permissions: which ones may ask, what they are called, and what is remembered. Pure.
export const ASKABLE: Record<string, string> = {
  geolocation: 'deinen Standort',
  media: 'Kamera und Mikrofon',
  notifications: 'Benachrichtigungen senden',
  'clipboard-read': 'die Zwischenablage lesen',
  midi: 'MIDI-Geräte',
  'display-capture': 'den Bildschirm aufnehmen',
}
export const AUTO_ALLOW = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock']) // pointerLock: games and 3D viewers, the page must have had a click anyway

export type Decision = 'allow' | 'deny'
export type Remembered = Record<string, Record<string, Decision>> // origin -> permission -> decision

export function originOf(url: string): string | null {
  try { const u = new URL(url); return u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1' ? u.origin : null } catch { return null }
}

export function decide(perm: string, origin: string | null, mem: Remembered): Decision | 'ask' {
  if (AUTO_ALLOW.has(perm)) return 'allow'
  if (!origin || !(perm in ASKABLE)) return 'deny' // insecure origins and unknown permissions never ask
  return mem[origin]?.[perm] ?? 'ask'
}

export function remember(mem: Remembered, origin: string, perm: string, d: Decision): Remembered {
  return { ...mem, [origin]: { ...mem[origin], [perm]: d } }
}

export function forget(mem: Remembered, origin: string, perm: string): Remembered {
  const { [perm]: _x, ...rest } = mem[origin] ?? {}
  const { [origin]: _o, ...others } = mem
  return Object.keys(rest).length ? { ...others, [origin]: rest } : others
}

/** Removes every remembered decision for one origin, without touching other sites. */
export function forgetOrigin(mem: Remembered, origin: string): Remembered {
  const { [origin]: _removed, ...rest } = mem
  return rest
}
