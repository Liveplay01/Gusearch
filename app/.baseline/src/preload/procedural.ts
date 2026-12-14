// The cosmetic rules CSS cannot say (`:has-text()`, `:upward()`, `:remove()` and so on), as adblock-rust hands them out.
type Step = { type: string; arg: string }
export type Rule = { selector: Step[]; action?: { type: string; arg?: string } }

const test = (pattern: string): ((s: string) => boolean) => {
  const re = /^\/(.+)\/([imu]*)$/.exec(pattern)
  if (!re) return (s) => s.includes(pattern)
  const r = new RegExp(re[1]!, re[2])
  return (s) => r.test(s)
}
const unquote = (s: string): string => s.replace(/^"(.*)"$/, '$1')

function step(nodes: Element[] | null, { type, arg }: Step): Element[] | null {
  if (type === 'css-selector') {
    if (!nodes) return [...document.querySelectorAll(arg)]
    if (/^[\s>]/.test(arg)) return nodes.flatMap((n) => [...n.querySelectorAll(`:scope ${arg.trim()}`)])
    return /^[+~]/.test(arg) ? [] : nodes.filter((n) => n.matches(arg))
  }
  if (type === 'matches-path') return test(arg)(location.pathname + location.search) ? nodes : []
  if (type === 'xpath') {
    return (nodes ?? [document.documentElement]).flatMap((n) => {
      const found = document.evaluate(arg, n, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null)
      return Array.from({ length: found.snapshotLength }, (_, i) => found.snapshotItem(i)).filter((x): x is Element => x instanceof Element)
    })
  }
  const from = nodes ?? [...document.querySelectorAll('*')]
  if (type === 'has-text') { const hit = test(arg); return from.filter((n) => hit(n.textContent ?? '')) }
  if (type === 'min-text-length') return from.filter((n) => (n.textContent?.length ?? 0) >= Number(arg))
  if (type === 'upward') {
    return from.map((n) => {
      if (!/^\d+$/.test(arg)) return n.parentElement?.closest(arg) ?? null
      let up: Element | null = n
      for (let i = 0; i < Number(arg) && up; i++) up = up.parentElement
      return up
    }).filter((n): n is Element => n !== null)
  }
  if (type === 'matches-attr') {
    const [key, ...value] = arg.split('=')
    const name = test(unquote(key!)), val = value.length ? test(unquote(value.join('='))) : () => true
    return from.filter((n) => [...n.attributes].some((a) => name(a.name) && val(a.value)))
  }
  if (type.startsWith('matches-css')) {
    const at = arg.indexOf(':')
    const prop = arg.slice(0, at).trim(), value = arg.slice(at + 1).trim()
    const hit = value.startsWith('/') ? test(value) : (s: string) => s === value
    const pseudo = type.endsWith('-before') ? '::before' : type.endsWith('-after') ? '::after' : null
    return from.filter((n) => hit(getComputedStyle(n, pseudo).getPropertyValue(prop)))
  }
  return [] // an operator we do not know hides nothing
}

export function applyRules(rules: Rule[]): void {
  for (const rule of rules) {
    try {
      let nodes: Element[] | null = null
      for (const s of rule.selector) { nodes = step(nodes, s); if (nodes && !nodes.length) break }
      for (const el of (nodes ?? []) as HTMLElement[]) {
        const { type, arg = '' } = rule.action ?? { type: '' }
        if (type === 'remove') el.remove()
        else if (type === 'remove-attr') el.removeAttribute(arg)
        else if (type === 'remove-class') el.classList.remove(arg)
        else if (type === 'style') { if (!el.style.cssText.includes(arg)) el.style.cssText += `;${arg}` }
        else el.style.setProperty('display', 'none', 'important')
      }
    } catch { /* a selector this Chromium cannot read: the other rules still run */ }
  }
}
