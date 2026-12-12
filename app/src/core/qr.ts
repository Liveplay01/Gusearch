// Pure offline QR Code SVG generator (Byte mode, ECC-L, Versions 1-10, up to 271 UTF-8 bytes). Zero dependencies.
// Standard ISO/IEC 18004 compliant Reed-Solomon & format/masking.

const EXP = new Uint8Array(512)
const LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i++) {
    EXP[i] = x
    EXP[i + 255] = x
    LOG[x] = i
    x = x & 0x80 ? (x << 1) ^ 0x11d : x << 1
  }
}

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a]! + LOG[b]!]!
}

function rsGenerator(deg: number): Uint8Array {
  let poly = new Uint8Array([1])
  for (let i = 0; i < deg; i++) {
    const next = new Uint8Array(poly.length + 1)
    const root = EXP[i]!
    for (let j = 0; j < poly.length; j++) {
      next[j]! ^= poly[j]!
      next[j + 1]! ^= gfMul(poly[j]!, root)
    }
    poly = next
  }
  return poly
}

function rsRemainder(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGenerator(ecLen)
  const res = new Uint8Array(data.length + ecLen)
  res.set(data)
  for (let i = 0; i < data.length; i++) {
    const coef = res[i]!
    if (coef === 0) continue
    for (let j = 0; j < gen.length; j++) res[i + j]! ^= gfMul(gen[j]!, coef)
  }
  return res.slice(data.length)
}

// Version 1..10, ECC-L: [totalCodewords, ecPerBlock, blocksG1, dataG1, blocksG2, dataG2]
type Spec = [number, number, number, number, number, number]
const SPECS: Record<number, Spec> = {
  1: [26, 7, 1, 19, 0, 0],
  2: [44, 10, 1, 34, 0, 0],
  3: [70, 15, 1, 55, 0, 0],
  4: [100, 20, 1, 80, 0, 0],
  5: [134, 26, 1, 108, 0, 0],
  6: [172, 18, 2, 68, 0, 0],
  7: [196, 20, 2, 78, 0, 0],
  8: [242, 24, 2, 97, 0, 0],
  9: [292, 30, 2, 116, 0, 0],
  10: [346, 18, 2, 68, 2, 69],
}

const ALIGN: Record<number, number[]> = {
  1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
  6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
}

function encodeBits(bytes: Uint8Array, ver: number, dataCap: number): Uint8Array {
  const bits: number[] = []
  const push = (v: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1) }
  push(0b0100, 4) // Byte mode
  push(bytes.length, ver >= 10 ? 16 : 8)
  for (const b of bytes) push(b, 8)
  const capBits = dataCap * 8
  const term = Math.min(4, capBits - bits.length)
  for (let i = 0; i < term; i++) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)
  let pad = 0
  while (bits.length < capBits) { push(pad++ % 2 === 0 ? 0xec : 0x11, 8) }
  const out = new Uint8Array(dataCap)
  for (let i = 0; i < dataCap; i++) {
    let v = 0
    for (let b = 0; b < 8; b++) v = (v << 1) | bits[i * 8 + b]!
    out[i] = v
  }
  return out
}

function interleave(data: Uint8Array, spec: Spec): Uint8Array {
  const [, ecLen, b1, d1, b2, d2] = spec
  const dataBlocks: Uint8Array[] = []
  const ecBlocks: Uint8Array[] = []
  let off = 0
  for (let i = 0; i < b1; i++) {
    const blk = data.slice(off, off + d1); off += d1
    dataBlocks.push(blk); ecBlocks.push(rsRemainder(blk, ecLen))
  }
  for (let i = 0; i < b2; i++) {
    const blk = data.slice(off, off + d2); off += d2
    dataBlocks.push(blk); ecBlocks.push(rsRemainder(blk, ecLen))
  }
  const out: number[] = []
  const maxD = Math.max(d1, d2)
  for (let i = 0; i < maxD; i++) for (const blk of dataBlocks) if (i < blk.length) out.push(blk[i]!)
  for (let i = 0; i < ecLen; i++) for (const blk of ecBlocks) out.push(blk[i]!)
  return new Uint8Array(out)
}

function buildMatrix(ver: number, codewords: Uint8Array): boolean[][] {
  const n = ver * 4 + 17
  const mod: (boolean | null)[][] = Array.from({ length: n }, () => Array<boolean | null>(n).fill(null))
  const fn: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false))
  const setFn = (r: number, c: number, v: boolean) => { mod[r]![c] = v; fn[r]![c] = true }

  const finder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) {
      const r = r0 + dr, c = c0 + dc
      if (r < 0 || r >= n || c < 0 || c >= n) continue
      const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6
      const dark = inBox && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4))
      setFn(r, c, dark)
    }
  }
  finder(0, 0); finder(0, n - 7); finder(n - 7, 0)

  const centers = ALIGN[ver]!
  for (const cr of centers) for (const cc of centers) {
    if ((cr < 9 && cc < 9) || (cr < 9 && cc > n - 9) || (cr > n - 9 && cc < 9)) continue
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      setFn(cr + dr, cc + dc, Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0))
    }
  }

  for (let i = 8; i < n - 8; i++) {
    setFn(6, i, i % 2 === 0)
    setFn(i, 6, i % 2 === 0)
  }
  setFn(n - 8, 8, true)

  // Reserve format & version areas
  for (let i = 0; i < 9; i++) {
    if (i !== 6) { fn[8]![i] = true; fn[i]![8] = true }
    if (i < 8) { fn[8]![n - 1 - i] = true; fn[n - 1 - i]![8] = true }
  }
  if (ver >= 7) {
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
      fn[n - 11 + j]![i] = true; fn[i]![n - 11 + j] = true
    }
  }

  // Place data bits zigzag
  let bitIdx = 0
  const totalBits = codewords.length * 8
  let up = true
  for (let col = n - 1; col >= 1; col -= 2) {
    if (col === 6) col--
    for (let i = 0; i < n; i++) {
      const r = up ? n - 1 - i : i
      for (let dx = 0; dx < 2; dx++) {
        const c = col - dx
        if (fn[r]![c]) continue
        const bit = bitIdx < totalBits ? ((codewords[bitIdx >> 3]! >> (7 - (bitIdx & 7))) & 1) === 1 : false
        bitIdx++
        mod[r]![c] = bit
      }
    }
    up = !up
  }

  // Mask 0: (r + c) % 2 === 0, pick best of 0..7 by simple penalty
  const maskFns: ((r: number, c: number) => boolean)[] = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ]

  const applyFormat = (g: boolean[][], mask: number) => {
    // ECC-L = 01; 5-bit data = (01 << 3) | mask; BCH(15,5) + mask 0x5412
    const data = (0b01 << 3) | mask
    let rem = data << 10
    for (let i = 4; i >= 0; i--) if ((rem >> (i + 10)) & 1) rem ^= 0b10100110111 << i
    const fmt = ((data << 10) | rem) ^ 0x5412
    // g[row][column]. First copy around the top left finder, second split between the other two (ISO 18004, 7.9).
    const bit = (i: number): boolean => ((fmt >> i) & 1) === 1
    for (let i = 0; i <= 5; i++) g[i]![8] = bit(i)
    g[7]![8] = bit(6); g[8]![8] = bit(7); g[8]![7] = bit(8)
    for (let i = 9; i < 15; i++) g[8]![14 - i] = bit(i)
    for (let i = 0; i < 8; i++) g[8]![n - 1 - i] = bit(i)
    for (let i = 8; i < 15; i++) g[n - 15 + i]![8] = bit(i)
    if (ver >= 7) {
      let v = ver << 12
      for (let i = 5; i >= 0; i--) if ((v >> (i + 12)) & 1) v ^= 0b1111100100101 << i
      const vBits = (ver << 12) | v
      for (let i = 0; i < 18; i++) {
        const b = ((vBits >> i) & 1) === 1
        g[Math.floor(i / 3)]![n - 11 + (i % 3)] = b
        g[n - 11 + (i % 3)]![Math.floor(i / 3)] = b
      }
    }
  }

  let bestGrid: boolean[][] | null = null
  let bestScore = Infinity
  for (let m = 0; m < 8; m++) {
    const mf = maskFns[m]!
    const g = mod.map((row, r) => row.map((v, c) => (fn[r]![c] ? !!v : (!!v) !== mf(r, c))))
    applyFormat(g, m)
    // Score balance & runs
    let dark = 0
    let penalty = 0
    for (let r = 0; r < n; r++) {
      let run = 1
      for (let c = 0; c < n; c++) {
        if (g[r]![c]) dark++
        if (c > 0 && g[r]![c] === g[r]![c - 1]) { run++; if (run === 5) penalty += 3; else if (run > 5) penalty++ }
        else run = 1
      }
    }
    const ratio = Math.abs((dark * 100) / (n * n) - 50)
    penalty += Math.floor(ratio / 5) * 10
    if (penalty < bestScore) { bestScore = penalty; bestGrid = g }
  }
  return bestGrid!
}

export function qrSvg(text: string): string | null {
  const bytes = new TextEncoder().encode(text)
  let ver = 0
  for (let v = 1; v <= 10; v++) {
    const s = SPECS[v]!
    const dataCap = s[2] * s[3] + s[4] * s[5]
    const overhead = v >= 10 ? 3 : 2
    if (bytes.length + overhead <= dataCap) { ver = v; break }
  }
  if (!ver) return null
  const spec = SPECS[ver]!
  const dataCap = spec[2] * spec[3] + spec[4] * spec[5]
  const data = encodeBits(bytes, ver, dataCap)
  const codewords = interleave(data, spec)
  const grid = buildMatrix(ver, codewords)
  const n = grid.length
  const pad = 4 // the quiet zone the standard asks for
  const paths: string[] = []
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r]![c]) paths.push(`M${c + pad},${r + pad}h1v1h-1z`)
    }
  }
  const size = n + pad * 2
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${paths.join('')}" fill="#111"/></svg>`
}
