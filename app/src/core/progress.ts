// What the taskbar icon shows for the downloads that are running. Pure.
export type Part = { got: number; total: number; paused: boolean }
export type Taskbar = { value: number; mode: 'none' | 'normal' | 'paused' | 'indeterminate' }

export function taskbarProgress(parts: Part[]): Taskbar {
  if (!parts.length) return { value: -1, mode: 'none' }
  const known = parts.filter((p) => p.total > 0) // a server that names no size cannot be counted
  const all = known.reduce((n, p) => n + p.total, 0)
  const value = all ? Math.min(1, known.reduce((n, p) => n + p.got, 0) / all) : 0
  return { value, mode: parts.every((p) => p.paused) ? 'paused' : all ? 'normal' : 'indeterminate' }
}
