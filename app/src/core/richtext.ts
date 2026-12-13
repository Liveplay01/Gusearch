// The Markdown the note editor reads and writes. One line is one line, as in a notes app: no paragraphs joined, blank lines kept.
// Pure; the editor turns these blocks into DOM and back, so nothing but what is listed here can ever be in a note.
export type Run = { text: string; b?: boolean; i?: boolean; u?: boolean; s?: boolean; code?: boolean; href?: string }
export type Block =
  | { type: 'p' | 'h1' | 'h2' | 'quote'; runs: Run[] }
  | { type: 'bullet' | 'number'; level: number; runs: Run[] }
  | { type: 'check'; level: number; done: boolean; runs: Run[] }
  | { type: 'code'; text: string }
  | { type: 'table'; rows: Run[][][] }
  | { type: 'image'; name: string }

type Flag = 'b' | 'i' | 'u' | 's'
const MARKS: [string, Flag][] = [['**', 'b'], ['++', 'u'], ['~~', 's'], ['*', 'i']]
const SPECIAL = '\\`*~+[]#>|-.!'
const LINK = /^\[((?:\\.|[^\]\\])*)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/
const BARE = /^https?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)\]]/
const IMAGE = /^!\[[^\]]*\]\(gusimg:([a-z0-9~-]{2,80}\.png)\)\s*$/i

// Where the closing mark is, or -1. "*" and "**" must hug their text, so "2 * 3 * 4" stays arithmetic.
function closing(src: string, from: number, mark: string): number {
  const hug = mark[0] === '*'
  if (hug && /^\s|^$/.test(src.slice(from, from + 1))) return -1
  for (let i = from; i < src.length; i++) {
    if (src[i] === '\\') { i++; continue }
    if (!src.startsWith(mark, i) || i === from) continue
    if (mark === '*' && (src[i + 1] === '*' || src[i - 1] === '*')) continue
    if (hug && /\s/.test(src[i - 1]!)) continue
    return i
  }
  return -1
}

export function parseInline(src: string, base: Omit<Run, 'text'> = {}): Run[] {
  const out: Run[] = []
  let text = ''
  const flush = () => { if (text) out.push({ ...base, text }); text = '' }
  for (let i = 0; i < src.length;) {
    const c = src[i]!
    if (c === '\\' && SPECIAL.includes(src[i + 1] ?? ' ')) { text += src[i + 1]; i += 2; continue }
    if (c === '`') {
      const end = src.indexOf('`', i + 1)
      if (end > i + 1) { flush(); out.push({ ...base, code: true, text: src.slice(i + 1, end) }); i = end + 1; continue }
    }
    const link = c === '[' && !base.href ? LINK.exec(src.slice(i)) : null
    if (link) { flush(); out.push(...parseInline(link[1]!, { ...base, href: link[2]! })); i += link[0].length; continue }
    const bare = c === 'h' && !base.href ? BARE.exec(src.slice(i)) : null
    if (bare) { flush(); out.push({ ...base, text: bare[0], href: bare[0] }); i += bare[0].length; continue }
    const mark = MARKS.find(([m]) => src.startsWith(m, i))
    if (mark) {
      const [m, flag] = mark
      const end = closing(src, i + m.length, m)
      if (end >= 0) { flush(); out.push(...parseInline(src.slice(i + m.length, end), { ...base, [flag]: true })); i = end + m.length; continue }
      text += m
      i += m.length
      continue
    }
    text += c
    i++
  }
  flush()
  return out
}

// A typed character that would read as a mark gets a backslash; one that cannot (a lone "*") stays as typed.
function escapeText(s: string): string {
  return s.replace(/\\(?=[\\`*~+[\]#>|\-.!])|`|\*\*|~~|\+\+|\[(?=[^\]]*\]\()|\*(?=\S[^*]*(?<=\S)\*)/g, (m) => [...m].map((c) => `\\${c}`).join(''))
}

const FLAGS: Flag[] = ['b', 'u', 's', 'i']
const markOf = (f: Flag): string => MARKS.find((m) => m[1] === f)![0]

export function serializeInline(runs: Run[]): string {
  // White space at the edge of a marked stretch moves outside it.
  const parts = runs.flatMap((r) => {
    if (r.code || !r.text) return r.text ? [r] : []
    const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(r.text)!
    return [{ text: lead!, href: r.href }, ...(core ? [{ ...r, text: core }] : []), { text: trail!, href: r.href }].filter((p) => p.text)
  }) as Run[]
  parts.forEach((p, i) => {
    if (p.text.trim()) return
    for (const f of FLAGS) if (parts[i - 1]?.[f] && parts.slice(i + 1).find((n) => n.text.trim())?.[f]) p[f] = true
  })
  let out = ''
  let open: Flag[] = []
  let href: string | undefined
  let linkText = ''
  const close = (keep: number) => { while (open.length > keep) { const m = markOf(open.pop()!); if (href !== undefined) linkText += m; else out += m } }
  const emit = (s: string) => { if (href !== undefined) linkText += s; else out += s }
  const endLink = () => {
    if (href === undefined) return
    out += linkText === escapeText(href) || linkText === href ? href : `[${linkText}](${href})`
    href = undefined
    linkText = ''
  }
  for (const r of parts) {
    if (r.href !== href) { close(0); endLink(); href = r.href }
    let keep = 0
    while (keep < open.length && r[open[keep]!]) keep++
    close(keep)
    for (const f of FLAGS) if (r[f] && !open.includes(f)) { emit(markOf(f)); open.push(f) }
    emit(r.code ? `\`${r.text}\`` : r.href === r.text ? r.text : escapeText(r.text))
  }
  close(0)
  endLink()
  return out
}

const cells = (line: string): string[] => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim())

export function parse(md: string): Block[] {
  const lines = md.split('\n')
  const out: Block[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    let m: RegExpExecArray | null
    if (line.startsWith('```')) {
      const end = lines.indexOf('```', i + 1)
      if (end > i) { out.push({ type: 'code', text: lines.slice(i + 1, end).join('\n') }); i = end; continue }
    }
    if (line.startsWith('|') && /^\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? '')) {
      const rows = [cells(line)]
      for (i += 2; lines[i]?.startsWith('|'); i++) rows.push(cells(lines[i]!))
      i--
      out.push({ type: 'table', rows: rows.map((r) => r.map((c) => parseInline(c))) })
      continue
    }
    if ((m = IMAGE.exec(line))) out.push({ type: 'image', name: m[1]! })
    else if ((m = /^(#{1,6}) (.*)$/.exec(line))) out.push({ type: m[1]!.length === 1 ? 'h1' : 'h2', runs: parseInline(m[2]!) })
    else if ((m = /^> ?(.*)$/.exec(line))) out.push({ type: 'quote', runs: parseInline(m[1]!) })
    else if ((m = /^( *)[-*] \[([ xX])\](?: (.*))?$/.exec(line))) out.push({ type: 'check', level: Math.floor(m[1]!.length / 2), done: m[2] !== ' ', runs: parseInline(m[3] ?? '') })
    else if ((m = /^( *)[-*] (.*)$/.exec(line))) out.push({ type: 'bullet', level: Math.floor(m[1]!.length / 2), runs: parseInline(m[2]!) })
    else if ((m = /^( *)\d{1,3}\. (.*)$/.exec(line))) out.push({ type: 'number', level: Math.floor(m[1]!.length / 2), runs: parseInline(m[2]!) })
    else out.push({ type: 'p', runs: parseInline(line) })
  }
  return out
}

// What goes to the clipboard as plain text: no Markdown marks, but list items keep their bullet, number or box.
export function plainText(blocks: Block[]): string {
  const counts: number[] = []
  const words = (runs: Run[]) => runs.map((r) => r.text).join('')
  return blocks.map((b) => {
    if (b.type !== 'number') counts.length = 'level' in b ? b.level : 0
    if (b.type === 'image') return ''
    if (b.type === 'code') return b.text
    if (b.type === 'table') return b.rows.map((r) => r.map(words).join('\t')).join('\n')
    if (!('level' in b)) return words(b.runs)
    let mark = '•'
    if (b.type === 'check') mark = b.done ? '[x]' : '[ ]'
    if (b.type === 'number') { counts.length = b.level + 1; mark = `${(counts[b.level] = (counts[b.level] ?? 0) + 1)}.` }
    return `${'  '.repeat(b.level)}${mark} ${words(b.runs)}`
  }).join('\n')
}

// A line of plain text that starts like a list or a heading keeps being plain text.
const guard = (s: string): string => s.replace(/^(\s*)(#{1,6} |> ?|[-*] |\||```)/, '$1\\$2').replace(/^(\s*\d{1,3})(\. )/, '$1\\$2')

export function serialize(blocks: Block[]): string {
  return blocks.map((b) => {
    if (b.type === 'image') return `![](gusimg:${b.name})`
    if (b.type === 'code') return `\`\`\`\n${b.text}\n\`\`\``
    if (b.type === 'table') {
      const row = (r: Run[][]) => `| ${r.map((c) => serializeInline(c).replace(/(?<!\\)\|/g, '\\|')).join(' | ')} |`
      return [row(b.rows[0]!), `| ${b.rows[0]!.map(() => '---').join(' | ')} |`, ...b.rows.slice(1).map(row)].join('\n')
    }
    const text = serializeInline(b.runs)
    if (b.type === 'h1') return `# ${text}`
    if (b.type === 'h2') return `## ${text}`
    if (b.type === 'quote') return `> ${text}`
    if (!('level' in b)) return guard(text)
    const pad = '  '.repeat(b.level)
    if (b.type === 'check') return `${pad}- [${b.done ? 'x' : ' '}] ${text}`
    return `${pad}${b.type === 'bullet' ? '-' : '1.'} ${text}`
  }).join('\n')
}
