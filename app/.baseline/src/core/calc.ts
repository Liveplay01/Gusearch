// Offline calculator, color converter, base converter and unit converter for the command bar. Pure, zero dependencies.
import { tryDate } from './datecalc.ts'
export type CalcResult = {
  value: string
  detail: string
  swatch?: string // CSS hex color if this is a color conversion
}

const SAFE_MATH = /^[0-9+\-*/%^().,\s]+$/
const FUNCTIONS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  log: Math.log10,
  ln: Math.log,
  log2: Math.log2,
  exp: Math.exp,
  cbrt: Math.cbrt,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  fact: (x) => { if (!Number.isInteger(x) || x < 0 || x > 170) return NaN; let r = 1; for (let i = 2; i <= x; i++) r *= i; return r },
}
const FUNCTION_START = new RegExp(`^(${Object.keys(FUNCTIONS).join('|')})\\(`, 'i')

// Recursive descent math parser: no eval/Function so arbitrary strings can never execute code.
function evalMath(raw: string): number | null {
  let expr = raw.trim().replace(/^=\s*/, '')
  if (!expr) return null
  // "150 + 20%" the way a pocket calculator does it: 20 percent of 150 on top (not 150.2)
  const pct = /^(\d+(?:[.,]\d+)?)\s*([+-])\s*(\d+(?:[.,]\d+)?)\s*%$/.exec(expr)
  if (pct) expr = `${pct[1]}*(1${pct[2]}${pct[3]}/100)`
  expr = expr
    .replace(/,/g, '.')
    .replace(/\bpi\b/gi, String(Math.PI))
    .replace(/\be\b/g, String(Math.E))
    .replace(/\^/g, '**')
    .replace(/(\d+(?:\.\d+)?)\s*%\s*(?:von|of)\s*(\d+(?:\.\d+)?)/gi, '($1/100*$2)')
    .replace(/(\d+(?:\.\d+)?)\s*%/g, '($1/100)')

  // Tokenize numbers, identifiers, operators, parens
  const tokens: string[] = []
  let i = 0
  while (i < expr.length) {
    const ch = expr[i]!
    if (/\s/.test(ch)) { i++; continue }
    if (expr.slice(i, i + 2) === '**') { tokens.push('**'); i += 2; continue }
    if ('+-*/()'.includes(ch)) { tokens.push(ch); i++; continue }
    if (/[0-9.]/.test(ch)) {
      const m = /^[0-9]+(?:\.[0-9]+)?/.exec(expr.slice(i))
      if (!m) return null
      tokens.push(m[0]); i += m[0].length; continue
    }
    if (/[a-z]/i.test(ch)) {
      const m = /^[a-z][a-z0-9]*/i.exec(expr.slice(i))
      if (!m || !(m[0].toLowerCase() in FUNCTIONS)) return null
      tokens.push(m[0].toLowerCase()); i += m[0].length; continue
    }
    return null
  }
  if (!tokens.length) return null

  let pos = 0
  const peek = () => tokens[pos]
  const next = () => tokens[pos++]

  function parseExpr(): number {
    let left = parseTerm()
    while (peek() === '+' || peek() === '-') {
      const op = next()
      const right = parseTerm()
      left = op === '+' ? left + right : left - right
    }
    return left
  }
  function parseTerm(): number {
    let left = parsePower()
    while (peek() === '*' || peek() === '/') {
      const op = next()
      const right = parsePower()
      if (op === '/' && right === 0) throw new Error('div0')
      left = op === '*' ? left * right : left / right
    }
    return left
  }
  function parsePower(): number {
    const base = parseUnary()
    if (peek() === '**') { next(); return base ** parsePower() }
    return base
  }
  function parseUnary(): number {
    if (peek() === '-') { next(); return -parseUnary() }
    if (peek() === '+') { next(); return parseUnary() }
    return parsePrimary()
  }
  function parsePrimary(): number {
    const t = next()
    if (t === undefined) throw new Error('eof')
    if (t === '(') {
      const v = parseExpr()
      if (next() !== ')') throw new Error('paren')
      return v
    }
    if (t in FUNCTIONS) {
      if (next() !== '(') throw new Error('fn')
      const arg = parseExpr()
      if (next() !== ')') throw new Error('fn')
      return FUNCTIONS[t]!(arg)
    }
    const n = Number(t)
    if (!Number.isFinite(n)) throw new Error('nan')
    return n
  }

  try {
    const val = parseExpr()
    if (pos !== tokens.length || !Number.isFinite(val)) return null
    return val
  } catch {
    return null
  }
}

// German notation throughout (1.234,5), twelve significant digits so 0.1 + 0.2 reads 0,3; huge and tiny values switch to 1,5e21.
function fmtNum(n: number): string {
  const r = Number(n.toPrecision(12))
  if (r === 0) return '0'
  const abs = Math.abs(r)
  if (abs >= 1e15 || abs < 1e-7) return r.toExponential(6).replace(/\.?0+e/, 'e').replace('e+', 'e').replace('.', ',')
  return r.toLocaleString('de-DE', { maximumFractionDigits: 10 })
}

const hex2 = (n: number): string => Math.round(n).toString(16).padStart(2, '0').toUpperCase()
function rgbToHsl(r: number, g: number, b: number): string {
  const R = r / 255; const G = g / 255; const B = b / 255
  const max = Math.max(R, G, B); const min = Math.min(R, G, B)
  const l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  let h = 0
  if (d !== 0) h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4
  return `hsl(${Math.round(((h * 60) + 360) % 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`
}
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255]
}

function tryColor(q: string): CalcResult | null {
  const hexA = /^#([0-9a-f]{4}|[0-9a-f]{8})$/i.exec(q) // with transparency
  if (hexA) {
    let h = hexA[1]!
    if (h.length === 4) h = h.split('').map((c) => c + c).join('')
    const [r, g, b, a] = [0, 2, 4, 6].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number, number]
    return { value: `rgba(${r}, ${g}, ${b}, ${Number((a / 255).toFixed(2))})`, detail: `#${h.toUpperCase()}`, swatch: `#${h.slice(0, 6)}` }
  }
  const rgba = /^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(0|1|0?\.\d+)\s*\)$/i.exec(q)
  if (rgba) {
    const nums = [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])]
    if (nums.some((x) => x > 255)) return null
    const hx = '#' + nums.map(hex2).join('') + hex2(Number(rgba[4]) * 255)
    return { value: hx, detail: `rgba(${nums.join(', ')}, ${rgba[4]})`, swatch: hx.slice(0, 7) }
  }
  const hsl = /^hsl\(\s*(\d{1,3})(?:deg)?\s*[, ]\s*(\d{1,3})%\s*[, ]\s*(\d{1,3})%\s*\)$/i.exec(q)
  if (hsl) {
    const [h, s, l] = [Number(hsl[1]), Number(hsl[2]), Number(hsl[3])]
    if (h > 360 || s > 100 || l > 100) return null
    const rgbv = hslToRgb(h % 360, s / 100, l / 100)
    const hx = '#' + rgbv.map(hex2).join('')
    return { value: hx, detail: `hsl(${h}, ${s}%, ${l}%) · rgb(${rgbv.map(Math.round).join(', ')})`, swatch: hx }
  }
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(q)
  if (hex) {
    let h = hex[1]!
    if (h.length === 3) h = h.split('').map((c) => c + c).join('')
    const r = parseInt(h.slice(0, 2), 16)
    const g = parseInt(h.slice(2, 4), 16)
    const b = parseInt(h.slice(4, 6), 16)
    return { value: `rgb(${r}, ${g}, ${b})`, detail: `#${h.toUpperCase()} · ${rgbToHsl(r, g, b)}`, swatch: `#${h}` }
  }
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(q)
  if (rgb) {
    const nums = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
    if (nums.some((x) => x > 255)) return null
    const hx = '#' + nums.map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase()
    return { value: hx, detail: `rgb(${nums.join(', ')})`, swatch: hx }
  }
  return null
}

function tryBase(q: string): CalcResult | null {
  const lit = /^(0x[0-9a-f]+|0b[01]+)$/i.exec(q)
  if (lit) {
    const n = lit[1]!.toLowerCase().startsWith('0x') ? parseInt(lit[1]!.slice(2), 16) : parseInt(lit[1]!.slice(2), 2)
    if (!Number.isSafeInteger(n)) return null
    return { value: String(n), detail: `${lit[1]} · 0x${n.toString(16).toUpperCase()} · 0b${n.toString(2)}` }
  }
  const conv = /^(-?\d+|0x[0-9a-f]+|0b[01]+)\s+(?:in|to|zu)\s+(hex|bin|dec|oct)$/i.exec(q)
  if (conv) {
    const raw = conv[1]!.toLowerCase()
    const n = raw.startsWith('0x') ? parseInt(raw.slice(2), 16) : raw.startsWith('0b') ? parseInt(raw.slice(2), 2) : parseInt(raw, 10)
    if (!Number.isSafeInteger(n)) return null
    const target = conv[2]!.toLowerCase()
    const out = target === 'hex' ? '0x' + n.toString(16).toUpperCase() : target === 'bin' ? '0b' + n.toString(2) : target === 'oct' ? '0o' + n.toString(8) : String(n)
    return { value: out, detail: `${conv[1]} in ${target.toUpperCase()}` }
  }
  return null
}

const LINEAR_UNITS: Record<string, { group: string; factor: number; label: string }> = {
  px: { group: 'css', factor: 1, label: 'px' },
  rem: { group: 'css', factor: 16, label: 'rem' },
  em: { group: 'css', factor: 16, label: 'em' },
  mm: { group: 'len', factor: 0.001, label: 'mm' },
  cm: { group: 'len', factor: 0.01, label: 'cm' },
  m: { group: 'len', factor: 1, label: 'm' },
  km: { group: 'len', factor: 1000, label: 'km' },
  mi: { group: 'len', factor: 1609.344, label: 'mi' },
  ft: { group: 'len', factor: 0.3048, label: 'ft' },
  in: { group: 'len', factor: 0.0254, label: 'in' },
  g: { group: 'mass', factor: 1, label: 'g' },
  kg: { group: 'mass', factor: 1000, label: 'kg' },
  lb: { group: 'mass', factor: 453.59237, label: 'lb' },
  oz: { group: 'mass', factor: 28.349523125, label: 'oz' },
  b: { group: 'data', factor: 1, label: 'B' },
  kb: { group: 'data', factor: 1024, label: 'KB' },
  mb: { group: 'data', factor: 1024 ** 2, label: 'MB' },
  gb: { group: 'data', factor: 1024 ** 3, label: 'GB' },
  tb: { group: 'data', factor: 1024 ** 4, label: 'TB' },
  ml: { group: 'vol', factor: 0.001, label: 'ml' },
  cl: { group: 'vol', factor: 0.01, label: 'cl' },
  dl: { group: 'vol', factor: 0.1, label: 'dl' },
  l: { group: 'vol', factor: 1, label: 'l' },
  tsp: { group: 'vol', factor: 0.00492892159375, label: 'tsp' },
  tbsp: { group: 'vol', factor: 0.01478676478125, label: 'tbsp' },
  floz: { group: 'vol', factor: 0.0295735295625, label: 'fl oz' },
  cup: { group: 'vol', factor: 0.2365882365, label: 'cup' },
  gal: { group: 'vol', factor: 3.785411784, label: 'gal' },
  ms: { group: 'time', factor: 0.001, label: 'ms' },
  s: { group: 'time', factor: 1, label: 's' },
  min: { group: 'time', factor: 60, label: 'min' },
  h: { group: 'time', factor: 3600, label: 'h' },
  d: { group: 'time', factor: 86400, label: 'd' },
  w: { group: 'time', factor: 604800, label: 'Wochen' },
  kmh: { group: 'speed', factor: 1 / 3.6, label: 'km/h' },
  mps: { group: 'speed', factor: 1, label: 'm/s' },
  mph: { group: 'speed', factor: 0.44704, label: 'mph' },
  kn: { group: 'speed', factor: 0.514444, label: 'kn' },
  mm2: { group: 'area', factor: 0.000001, label: 'mm²' },
  cm2: { group: 'area', factor: 0.0001, label: 'cm²' },
  m2: { group: 'area', factor: 1, label: 'm²' },
  ha: { group: 'area', factor: 10000, label: 'ha' },
  km2: { group: 'area', factor: 1_000_000, label: 'km²' },
  ft2: { group: 'area', factor: 0.09290304, label: 'ft²' },
  ac: { group: 'area', factor: 4046.8564224, label: 'ac' },
  mg: { group: 'mass', factor: 0.001, label: 'mg' },
  t: { group: 'mass', factor: 1_000_000, label: 't' },
  yd: { group: 'len', factor: 0.9144, label: 'yd' },
  kib: { group: 'data', factor: 1024, label: 'KiB' },
  mib: { group: 'data', factor: 1024 ** 2, label: 'MiB' },
  gib: { group: 'data', factor: 1024 ** 3, label: 'GiB' },
}
// How people write them: km/h, m², "fl oz", "sec", "std" (Stunde) …
const UNIT_ALIAS: Record<string, string> = {
  'km/h': 'kmh', 'm/s': 'mps', 'm²': 'm2', 'km²': 'km2', 'cm²': 'cm2', 'mm²': 'mm2', 'ft²': 'ft2', 'qm': 'm2', 'sek': 's', 'sec': 's', 'std': 'h', 'hr': 'h', 'stunden': 'h', 'minuten': 'min',
  'tage': 'd', 'tag': 'd', 'wochen': 'w', 'liter': 'l', 'inch': 'in', 'zoll': 'in', 'meile': 'mi', 'meilen': 'mi', 'pfund': 'lb', 'unze': 'oz', 'gramm': 'g', 'kilo': 'kg', 'knoten': 'kn',
}

function tryUnit(q: string): CalcResult | null {
  const m = /^(-?\d+(?:[.,]\d+)?)\s*°?\s*([a-z²/]+\d?)\s+(?:in|to|zu)\s+°?\s*([a-z²/]+\d?)$/i.exec(q)
  if (!m) return null
  const val = Number(m[1]!.replace(',', '.'))
  const unitName = (a: string): string => (Object.hasOwn(UNIT_ALIAS, a) ? UNIT_ALIAS[a]! : a)
  const from = unitName(m[2]!.toLowerCase())
  const to = unitName(m[3]!.toLowerCase())
  if (!Number.isFinite(val)) return null
  if ((from === 'c' || from === 'f' || from === 'k') && (to === 'c' || to === 'f' || to === 'k')) {
    const c = from === 'c' ? val : from === 'f' ? (val - 32) * 5 / 9 : val - 273.15
    const out = to === 'c' ? c : to === 'f' ? c * 9 / 5 + 32 : c + 273.15
    return { value: `${Number(out.toFixed(2))} °${to.toUpperCase()}`, detail: `${val} °${from.toUpperCase()} → °${to.toUpperCase()}` }
  }
  const u1 = Object.hasOwn(LINEAR_UNITS, from) ? LINEAR_UNITS[from] : undefined
  const u2 = Object.hasOwn(LINEAR_UNITS, to) ? LINEAR_UNITS[to] : undefined
  if (!u1 || !u2 || u1.group !== u2.group) return null
  const res = (val * u1.factor) / u2.factor
  const formatted = Math.abs(res) >= 0.01 ? Number(res.toFixed(4)) : Number(res.toPrecision(4))
  return { value: `${formatted} ${u2.label}`, detail: `${val} ${u1.label} → ${u2.label}` }
}

// ───── time zones: "zeit in tokio", "14:30 berlin in new york" ─────
const ZONES: Record<string, [string, string]> = {
  berlin: ['Europe/Berlin', 'Berlin'], deutschland: ['Europe/Berlin', 'Berlin'], wien: ['Europe/Vienna', 'Wien'], zürich: ['Europe/Zurich', 'Zürich'], zuerich: ['Europe/Zurich', 'Zürich'],
  london: ['Europe/London', 'London'], paris: ['Europe/Paris', 'Paris'], madrid: ['Europe/Madrid', 'Madrid'], rom: ['Europe/Rome', 'Rom'], athen: ['Europe/Athens', 'Athen'],
  moskau: ['Europe/Moscow', 'Moskau'], istanbul: ['Europe/Istanbul', 'Istanbul'], dubai: ['Asia/Dubai', 'Dubai'], mumbai: ['Asia/Kolkata', 'Mumbai'], indien: ['Asia/Kolkata', 'Indien'],
  bangkok: ['Asia/Bangkok', 'Bangkok'], singapur: ['Asia/Singapore', 'Singapur'], singapore: ['Asia/Singapore', 'Singapur'], peking: ['Asia/Shanghai', 'Peking'], shanghai: ['Asia/Shanghai', 'Shanghai'],
  china: ['Asia/Shanghai', 'China'], tokio: ['Asia/Tokyo', 'Tokio'], tokyo: ['Asia/Tokyo', 'Tokio'], japan: ['Asia/Tokyo', 'Japan'], seoul: ['Asia/Seoul', 'Seoul'], sydney: ['Australia/Sydney', 'Sydney'],
  auckland: ['Pacific/Auckland', 'Auckland'], neuseeland: ['Pacific/Auckland', 'Neuseeland'], kairo: ['Africa/Cairo', 'Kairo'], lagos: ['Africa/Lagos', 'Lagos'], johannesburg: ['Africa/Johannesburg', 'Johannesburg'],
  'new york': ['America/New_York', 'New York'], newyork: ['America/New_York', 'New York'], nyc: ['America/New_York', 'New York'], toronto: ['America/Toronto', 'Toronto'], chicago: ['America/Chicago', 'Chicago'],
  denver: ['America/Denver', 'Denver'], 'los angeles': ['America/Los_Angeles', 'Los Angeles'], la: ['America/Los_Angeles', 'Los Angeles'], 'san francisco': ['America/Los_Angeles', 'San Francisco'],
  seattle: ['America/Los_Angeles', 'Seattle'], mexiko: ['America/Mexico_City', 'Mexiko-Stadt'], 'sao paulo': ['America/Sao_Paulo', 'São Paulo'], 'são paulo': ['America/Sao_Paulo', 'São Paulo'],
  utc: ['UTC', 'UTC'], gmt: ['UTC', 'UTC'],
  lissabon: ['Europe/Lisbon', 'Lissabon'], dublin: ['Europe/Dublin', 'Dublin'], amsterdam: ['Europe/Amsterdam', 'Amsterdam'], brüssel: ['Europe/Brussels', 'Brüssel'], bruessel: ['Europe/Brussels', 'Brüssel'],
  kopenhagen: ['Europe/Copenhagen', 'Kopenhagen'], stockholm: ['Europe/Stockholm', 'Stockholm'], oslo: ['Europe/Oslo', 'Oslo'], helsinki: ['Europe/Helsinki', 'Helsinki'], warschau: ['Europe/Warsaw', 'Warschau'],
  prag: ['Europe/Prague', 'Prag'], budapest: ['Europe/Budapest', 'Budapest'], kiew: ['Europe/Kyiv', 'Kiew'], kyiv: ['Europe/Kyiv', 'Kiew'], bukarest: ['Europe/Bucharest', 'Bukarest'],
  reykjavik: ['Atlantic/Reykjavik', 'Reykjavik'], tel_aviv: ['Asia/Jerusalem', 'Tel Aviv'], 'tel aviv': ['Asia/Jerusalem', 'Tel Aviv'], israel: ['Asia/Jerusalem', 'Israel'], riad: ['Asia/Riyadh', 'Riad'],
  teheran: ['Asia/Tehran', 'Teheran'], karatschi: ['Asia/Karachi', 'Karatschi'], delhi: ['Asia/Kolkata', 'Delhi'], dhaka: ['Asia/Dhaka', 'Dhaka'], hanoi: ['Asia/Ho_Chi_Minh', 'Hanoi'], jakarta: ['Asia/Jakarta', 'Jakarta'],
  manila: ['Asia/Manila', 'Manila'], hongkong: ['Asia/Hong_Kong', 'Hongkong'], 'hong kong': ['Asia/Hong_Kong', 'Hongkong'], taipeh: ['Asia/Taipei', 'Taipeh'], taipei: ['Asia/Taipei', 'Taipeh'],
  melbourne: ['Australia/Melbourne', 'Melbourne'], brisbane: ['Australia/Brisbane', 'Brisbane'], perth: ['Australia/Perth', 'Perth'], nairobi: ['Africa/Nairobi', 'Nairobi'], kapstadt: ['Africa/Johannesburg', 'Kapstadt'],
  casablanca: ['Africa/Casablanca', 'Casablanca'], vancouver: ['America/Vancouver', 'Vancouver'], 'las vegas': ['America/Los_Angeles', 'Las Vegas'], phoenix: ['America/Phoenix', 'Phoenix'], miami: ['America/New_York', 'Miami'],
  boston: ['America/New_York', 'Boston'], washington: ['America/New_York', 'Washington'], atlanta: ['America/New_York', 'Atlanta'], honolulu: ['Pacific/Honolulu', 'Honolulu'], hawaii: ['Pacific/Honolulu', 'Hawaii'],
  anchorage: ['America/Anchorage', 'Anchorage'], alaska: ['America/Anchorage', 'Alaska'], havanna: ['America/Havana', 'Havanna'], bogota: ['America/Bogota', 'Bogotá'], lima: ['America/Lima', 'Lima'],
  santiago: ['America/Santiago', 'Santiago'], 'buenos aires': ['America/Argentina/Buenos_Aires', 'Buenos Aires'], rio: ['America/Sao_Paulo', 'Rio de Janeiro'], brasilien: ['America/Sao_Paulo', 'Brasilien'],
  mez: ['Europe/Berlin', 'MEZ'], cet: ['Europe/Berlin', 'MEZ'], est: ['America/New_York', 'Ostküste (EST/EDT)'], pst: ['America/Los_Angeles', 'Westküste (PST/PDT)'], jst: ['Asia/Tokyo', 'Japan (JST)'],
}
const clockIn = (zone: string, at: Date): string => new Intl.DateTimeFormat('de-DE', { timeZone: zone, hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false }).format(at)
// The wall-clock time h:m in `zone` on the day of `ref`, as an instant. Corrects the zone offset in two passes (daylight saving safe enough for a calculator).
function instantAt(zone: string, h: number, m: number, ref: Date): Date {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ref) // yyyy-mm-dd in that zone
  let t = Date.parse(`${parts}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`)
  for (let i = 0; i < 2; i++) {
    const shown = new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(t))
    const g = (k: string): number => Number(shown.find((p) => p.type === k)?.value)
    const asUtc = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'))
    t += Date.parse(`${parts}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`) - asUtc
  }
  return new Date(t)
}
function zoneOf(name: string): [string, string] | null { const k = name.trim().toLowerCase(); return Object.hasOwn(ZONES, k) ? ZONES[k]! : null }
export function tryTimezone(raw: string, now: Date = new Date()): CalcResult | null {
  const q = raw.trim().toLowerCase()
  let m = /^(?:uhrzeit|zeit|time|uhr)\s+(?:in|von)\s+(.+)$/.exec(q) // "zeit in tokio": the time there now
  if (m) {
    const z = zoneOf(m[1]!)
    return z ? { value: clockIn(z[0], now), detail: `Jetzt in ${z[1]}` } : null
  }
  m = /^(\d{1,2})(?::|\.)?(\d{2})?\s*(?:uhr)?\s+(.+?)\s+(?:in|nach|to)\s+(.+)$/.exec(q) // "14:30 berlin in tokio"
  if (m) {
    const h = Number(m[1]); const mi = Number(m[2] ?? 0)
    const from = zoneOf(m[3]!); const to = zoneOf(m[4]!)
    if (!from || !to || h > 23 || mi > 59) return null
    return { value: clockIn(to[0], instantAt(from[0], h, mi, now)), detail: `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')} in ${from[1]} ist in ${to[1]}` }
  }
  return null
}

export function evaluateCommandBar(raw: string): CalcResult | null {
  const q = raw.trim()
  if (!q || q.startsWith('>')) return null
  const color = tryColor(q)
  if (color) return color
  const base = tryBase(q)
  if (base) return base
  const unit = tryUnit(q)
  if (unit) return unit
  const zone = tryTimezone(q)
  if (zone) return zone
  const date = tryDate(q)
  if (date) return date

  // Require an operator, function, percent or leading '=' so bare numbers/IPs don't trigger calculator
  const hasOp = q.startsWith('=') || /[+\-*/^%]/.test(q) || FUNCTION_START.test(q)
  if (!hasOp) return null
  // Avoid triggering on URLs or hostnames like 127.0.0.1 or foo-bar.de
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(q) || /^\d{1,3}(\.\d{1,3}){2,}$/.test(q) || /^https?:/i.test(q)) return null
  if (!q.startsWith('=') && SAFE_MATH.test(q) && /^\d+$/.test(q.trim())) return null

  const val = evalMath(q)
  if (val === null) return null
  const expr = q.replace(/^=\s*/, '')
  return { value: fmtNum(val), detail: `${expr} =` }
}
