// "Hide element": selectors the user picked, stored per host, applied as CSS. Pure.
// The selector comes from page-controlled script, so it is checked before it ever reaches a stylesheet.
const SAFE = /^[\w\s.#>:()\-[\]="'*+~,]+$/

export function validSelector(s: unknown): s is string {
  return typeof s === 'string' && s.length > 0 && s.length <= 300 && SAFE.test(s) && !/[{};\\]|\/\*/.test(s)
}

export function cssFor(selectors: string[]): string {
  return selectors.filter(validSelector).map((s) => `${s} { display: none !important; }`).join('\n')
}

export type HiddenRules = Record<string, string[]>

export function addHidden(rules: HiddenRules, host: string, selector: string): HiddenRules {
  if (!validSelector(selector) || !host) return rules
  const cur = rules[host] ?? []
  return cur.includes(selector) ? rules : { ...rules, [host]: [...cur, selector].slice(-100) }
}

export function resetHidden(rules: HiddenRules, host: string): HiddenRules {
  const { [host]: _gone, ...rest } = rules
  return rest
}
