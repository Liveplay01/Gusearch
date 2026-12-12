// Fingerprint shield. Runs in the page's own world before its scripts. It is sent to the page as text, so it must stay
// self-contained: no imports, no outer variables. Same site + same canvas size give the same noise, so a page that reads
// twice sees no change, while two sites cannot match their readings against each other.
export function shieldPage(seed: number): void {
  const g = globalThis as unknown as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
  const hash = (s: string): number => {
    let h = (2166136261 ^ seed) >>> 0
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
    return h >>> 0
  }
  const rng = (start: number) => {
    let n = start | 0
    return (): number => {
      n = (n + 0x6d2b79f5) | 0
      let t = Math.imul(n ^ (n >>> 15), 1 | n)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  const origin = String(g.location?.origin ?? '')
  const getter = (proto: object | undefined, key: string, value: unknown): void => {
    if (!proto) return
    try { Object.defineProperty(proto, key, { get: () => value, configurable: true, enumerable: true }) } catch { /* locked down by the page */ }
  }

  // Hardware that most machines share. A real count or RAM size narrows a visitor down a lot.
  getter(g.Navigator?.prototype, 'hardwareConcurrency', 4)
  if (g.navigator && 'deviceMemory' in g.navigator) getter(g.Navigator.prototype, 'deviceMemory', 8)

  // GPU name: the one WebGL string that tells models apart.
  for (const ctx of [g.WebGLRenderingContext, g.WebGL2RenderingContext]) {
    const proto = ctx?.prototype
    const orig = proto?.getParameter
    if (!orig) continue
    proto.getParameter = function (this: unknown, p: number) {
      if (p === 0x9245) return 'Google Inc.'
      if (p === 0x9246) return 'ANGLE (Generic Renderer)'
      return orig.call(this, p)
    }
  }

  // Canvas: flip the lowest bit of about one pixel in 64. Invisible, but the hash of the picture changes per site.
  const MAX_PIXELS = 4_000_000
  const noise = (img: ImageData): void => {
    const next = rng(hash(origin) ^ Math.imul(img.width, 31) ^ img.height)
    const d = img.data
    for (let i = Math.floor(next() * 64) * 4; i < d.length; i += (1 + Math.floor(next() * 127)) * 4) {
      const k = i + Math.floor(next() * 3)
      d[k] = (d[k] ?? 0) ^ 1
    }
  }
  const ctx2d = g.CanvasRenderingContext2D?.prototype
  const origGet = ctx2d?.getImageData
  if (origGet) {
    ctx2d.getImageData = function (this: unknown, ...a: unknown[]) {
      const img = origGet.apply(this, a) as ImageData
      if (img.width * img.height <= MAX_PIXELS) noise(img)
      return img
    }
  }
  const canvas = g.HTMLCanvasElement?.prototype
  const clone = (src: HTMLCanvasElement): HTMLCanvasElement | null => {
    const w = src.width, h = src.height
    if (!w || !h || w * h > MAX_PIXELS || !origGet) return null
    try {
      const c = document.createElement('canvas')
      c.width = w; c.height = h
      const x = c.getContext('2d')
      if (!x) return null
      x.drawImage(src, 0, 0)
      const img = origGet.call(x, 0, 0, w, h) as ImageData
      noise(img)
      x.putImageData(img, 0, 0)
      return c
    } catch { return null } // tainted or lost canvas: hand out the original
  }
  for (const name of ['toDataURL', 'toBlob'] as const) {
    const orig = canvas?.[name]
    if (!orig) continue
    canvas[name] = function (this: HTMLCanvasElement, ...a: unknown[]) { return orig.apply(clone(this) ?? this, a) }
  }

  // Audio: a rounding-level change per buffer, once, so repeated reads agree.
  const buf = g.AudioBuffer?.prototype
  const origCh = buf?.getChannelData
  if (origCh) {
    const done = new WeakSet<object>()
    buf.getChannelData = function (this: AudioBuffer, ch: number) {
      const data = origCh.call(this, ch) as Float32Array
      if (!done.has(data)) {
        done.add(data)
        const next = rng(hash(origin) ^ data.length)
        for (let i = 0; i < data.length; i += 100) data[i] = (data[i] ?? 0) + (next() - 0.5) * 2e-7
      }
      return data
    }
  }
}
