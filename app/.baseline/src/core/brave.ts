// Glue for Brave's blocking engine (adblock-rust): resources, list preprocessing and request types. Pure.

export type UboResources = {
  scriptlets: { name: string; aliases: string[]; body: string; dependencies?: string[] }[]
  redirects: { name: string; aliases: string[]; body: string; contentType: string }[]
}
export type BraveResource = { name: string; aliases: string[]; kind: { mime: string }; content: string; dependencies?: string[]; permission?: number }

const b64 = (s: string): string => Buffer.from(s, 'utf8').toString('base64')

/** lists/resources.json (the format of the Ghostery engine) as adblock-rust reads it. */
export function toBraveResources(r: UboResources): BraveResource[] {
  const scripts = r.scriptlets.map((s): BraveResource => ({
    name: s.name,
    aliases: s.aliases,
    kind: { mime: s.name.endsWith('.fn') ? 'fn/javascript' : 'application/javascript' },
    content: b64(s.body),
    dependencies: s.dependencies ?? [],
    // uBlock runs `trusted-` scriptlets only for its own lists: such a resource needs a list that was granted bit 1.
    ...(s.name.startsWith('trusted-') ? { permission: 1 } : {}),
  }))
  const files = r.redirects.map((f): BraveResource => ({
    name: f.name,
    aliases: f.aliases,
    kind: { mime: f.contentType.split(';')[0]! },
    content: f.contentType.includes(';base64') ? f.body : b64(f.body),
  }))
  return [...scripts, ...files]
}

// What uBlock's `!#if` tokens answer for Gusearch. Every token not listed here is false.
const ENV = new Set(['env_chromium', 'ext_ublock', 'cap_user_stylesheet'])
const holds = (expr: string): boolean =>
  expr.split('||').some((any) => any.split('&&').every((part) => {
    const t = part.trim()
    return t.startsWith('!') ? !ENV.has(t.slice(1).trim()) : ENV.has(t)
  }))

/** Drops the `!#if` blocks meant for other browsers: adblock-rust reads those lines as comments and would take every rule. */
export function preprocess(text: string): string {
  const keep: boolean[] = []
  const out: string[] = []
  for (const line of text.split('\n')) {
    const l = line.trim()
    if (l.startsWith('!#if ')) keep.push(holds(l.slice(5)))
    else if (l === '!#else') { if (keep.length) keep.push(!keep.pop()) }
    else if (l === '!#endif') keep.pop()
    else if (keep.every(Boolean)) out.push(line)
  }
  return out.join('\n')
}

const TYPES: Record<string, string> = { subFrame: 'sub_frame', webSocket: 'websocket', cspReport: 'csp_report' }
/** Electron's resource type as the engine names it. */
export const braveType = (t: string): string => TYPES[t] ?? t

/** One rule per selector, so one the browser cannot read does not take the others with it. Braces would end the rule early. */
export const hideCss = (selectors: string[]): string =>
  selectors.filter((s) => !/[{}]/.test(s)).map((s) => `${s}{display:none!important}`).join('\n')

/** Parses the lists and returns the engine file. Takes seconds: run it at build time or in a worker. */
export function buildBrave(lib: any, lists: [name: string, text: string][]): Buffer {
  const set = new lib.FilterSet(false)
  // Bit 1 allows `trusted-` scriptlets: uBlock's and Brave's lists only, as in uBlock.
  for (const [name, text] of lists) set.addFilters(preprocess(text), { permissions: /^(ublock|brave)-/.test(name) ? 1 : 0 })
  return Buffer.from(new lib.Engine(set).serialize())
}

/** Adds a stylesheet without a <style> element, so the page's Content-Security-Policy has no say. */
export const sheetScript = (css: string): string =>
  `(() => { const s = new CSSStyleSheet(); s.replaceSync(${JSON.stringify(css)}); document.adoptedStyleSheets = [...document.adoptedStyleSheets, s] })()`

/** For a frame inside a page: scriptlets and hiding rules, then the frame's classes and ids for the generic rules. */
export const frameScript = (script: string, css: string): string => `${script};
${css ? sheetScript(css) : ''};
(() => { const classes = new Set(), ids = new Set(); for (const el of document.querySelectorAll('[id],[class]')) { if (el.id) ids.add(el.id); for (const c of el.classList) classes.add(c) } return [[...classes], [...ids]] })()`
