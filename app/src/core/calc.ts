// Offline calculator, color converter, base converter and unit converter for the command bar. Pure, zero dependencies.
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
}

// Recursive descent math parser: no eval/Function so arbitrary strings can never execute code.
function evalMath(raw: string): number | null {
  let expr = raw.trim().replace(/^=\s*/, '')
  if (!expr) return null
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
      const m = /^[a-z]+/i.exec(expr.slice(i))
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

function fmtNum(n: number): string {
  if (Number.isInteger(n)) return n.toLocaleString('de-DE')
  const rounded = Number(n.toPrecision(10))
  return String(rounded)
}

function tryColor(q: string): CalcResult | null {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(q)
  if (hex) {
    let h = hex[1]!
    if (h.length === 3) h = h.split('').map((c) => c + c).join('')
    const r = parseInt(h.slice(0, 2), 16)
    const g = parseInt(h.slice(2, 4), 16)
    const b = parseInt(h.slice(4, 6), 16)
    return { value: `rgb(${r}, ${g}, ${b})`, detail: `#${h.toUpperCase()}`, swatch: `#${h}` }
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
}

function tryUnit(q: string): CalcResult | null {
  const m = /^(-?\d+(?:[.,]\d+)?)\s*°?\s*([a-z]+)\s+(?:in|to|zu)\s+°?\s*([a-z]+)$/i.exec(q)
  if (!m) return null
  const val = Number(m[1]!.replace(',', '.'))
  const from = m[2]!.toLowerCase()
  const to = m[3]!.toLowerCase()
  if (!Number.isFinite(val)) return null
  if ((from === 'c' || from === 'f' || from === 'k') && (to === 'c' || to === 'f' || to === 'k')) {
    const c = from === 'c' ? val : from === 'f' ? (val - 32) * 5 / 9 : val - 273.15
    const out = to === 'c' ? c : to === 'f' ? c * 9 / 5 + 32 : c + 273.15
    return { value: `${Number(out.toFixed(2))} °${to.toUpperCase()}`, detail: `${val} °${from.toUpperCase()} → °${to.toUpperCase()}` }
  }
  const u1 = LINEAR_UNITS[from]
  const u2 = LINEAR_UNITS[to]
  if (!u1 || !u2 || u1.group !== u2.group) return null
  const res = (val * u1.factor) / u2.factor
  const formatted = Math.abs(res) >= 0.01 ? Number(res.toFixed(4)) : Number(res.toPrecision(4))
  return { value: `${formatted} ${u2.label}`, detail: `${val} ${u1.label} → ${u2.label}` }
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

  // Require an operator, function, percent or leading '=' so bare numbers/IPs don't trigger calculator
  const hasOp = q.startsWith('=') || /[+\-*/^%]/.test(q) || /^(sqrt|abs|round|floor|ceil|sin|cos|tan|log|ln)\(/i.test(q)
  if (!hasOp) return null
  // Avoid triggering on URLs or hostnames like 127.0.0.1 or foo-bar.de
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(q) || /^\d{1,3}(\.\d{1,3}){2,}$/.test(q) || /^https?:/i.test(q)) return null
  if (!q.startsWith('=') && SAFE_MATH.test(q) && /^\d+$/.test(q.trim())) return null

  const val = evalMath(q)
  if (val === null) return null
  const expr = q.replace(/^=\s*/, '')
  return { value: fmtNum(val), detail: `${expr} =` }
}
