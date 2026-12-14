// Renders the Gusearch app icon (magnifier in a disc) in every accent colour plus white and black.
// Pure Node, no dependencies: analytic anti-aliasing, PNG written by hand, ICO wraps PNG frames.
// Run: node scripts/make-icons.mjs   ->   build/icons/gusearch-<variant>.png|.ico
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'

// disc, glyph. Accent discs match --accent in src/ui/tokens.css.
const VARIANTS = {
  orange: ['#E8651A', '#FFFFFF'],
  blue: ['#2F6FE4', '#FFFFFF'],
  green: ['#1D9A5C', '#FFFFFF'],
  violet: ['#7C4DDB', '#FFFFFF'],
  rose: ['#D6336C', '#FFFFFF'],
  white: ['#FFFFFF', '#111111'],
  black: ['#111111', '#FFFFFF'],
}

// Geometry in a 100 x 100 box, measured off the reference sketch.
const DISC = { cx: 50, cy: 50, r: 48 }
const LENS = { cx: 47, cy: 45, r: 16.2 } // centre line of the ring
const STROKE = 5.2
const HANDLE = { x1: 58.6, y1: 56.5, x2: 71, y2: 68 }

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const clamp01 = (v) => Math.max(0, Math.min(1, v))

function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1
  const t = clamp01(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

function render(size, variant) {
  const [disc, glyph] = VARIANTS[variant].map(hex)
  const k = size / 100 // box unit -> pixels
  const px = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const bx = (x + 0.5) / k, by = (y + 0.5) / k
    // signed distances in pixels, coverage = 0.5 - d
    const dDisc = (Math.hypot(bx - DISC.cx, by - DISC.cy) - DISC.r) * k
    const dRing = (Math.abs(Math.hypot(bx - LENS.cx, by - LENS.cy) - LENS.r) - STROKE / 2) * k
    const dHandle = (segDist(bx, by, HANDLE.x1, HANDLE.y1, HANDLE.x2, HANDLE.y2) - STROKE / 2) * k
    const a = clamp01(0.5 - dDisc)
    const g = clamp01(0.5 - Math.min(dRing, dHandle))
    const o = (y * size + x) * 4
    for (let c = 0; c < 3; c++) px[o + c] = Math.round(disc[c] + (glyph[c] - disc[c]) * g)
    px[o + 3] = Math.round(a * 255)
  }
  return px
}

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'ascii')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}
function png(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6 // 8 bit RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}
function ico(frames) { // frames: [size, pngBuffer][]
  const head = Buffer.alloc(6 + frames.length * 16)
  head.writeUInt16LE(1, 2); head.writeUInt16LE(frames.length, 4)
  let off = head.length
  frames.forEach(([size, data], i) => {
    const e = 6 + i * 16
    head[e] = size >= 256 ? 0 : size; head[e + 1] = size >= 256 ? 0 : size
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6)
    head.writeUInt32LE(data.length, e + 8); head.writeUInt32LE(off, e + 12)
    off += data.length
  })
  return Buffer.concat([head, ...frames.map((f) => f[1])])
}

const OUT = 'build/icons'
mkdirSync(OUT, { recursive: true })
for (const name of Object.keys(VARIANTS)) {
  const frames = [16, 24, 32, 48, 64, 128, 256].map((s) => [s, png(s, render(s, name))])
  writeFileSync(`${OUT}/gusearch-${name}.ico`, ico(frames))
  writeFileSync(`${OUT}/gusearch-${name}.png`, png(512, render(512, name)))
}
console.log(`icons -> ${OUT}: ${Object.keys(VARIANTS).join(', ')}`)
