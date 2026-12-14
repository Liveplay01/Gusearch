// Registered while the Brave engine filters a session (main/brave.ts): runs its scriptlets before the page's own scripts
// and hides what its cosmetic rules name, also for elements that appear later.
import { ipcRenderer, webFrame } from 'electron'
import { applyRules, type Rule } from './procedural.ts'

type Page = { script: string; css: string; generic: boolean; exceptions: string[]; procedural: string[] }

function watch({ generic, exceptions }: Page, rules: Rule[]): void {
  const seen = { classes: new Set<string>(), ids: new Set<string>() }
  const classes: string[] = [], ids: string[] = []
  const trees = new Set<Element>(), single = new Set<Element>()
  let queued = false

  const take = (el: Element): void => {
    if (el.id && !seen.ids.has(el.id)) { seen.ids.add(el.id); ids.push(el.id) }
    for (const c of el.classList) if (!seen.classes.has(c)) { seen.classes.add(c); classes.push(c) }
  }
  const flush = async (): Promise<void> => {
    queued = false
    if (rules.length) applyRules(rules)
    if (generic) {
      for (const root of trees) { take(root); for (const el of root.querySelectorAll('[id],[class]')) take(el) }
      for (const el of single) take(el)
    }
    trees.clear(); single.clear()
    if (!classes.length && !ids.length) return
    const css = (await ipcRenderer.invoke('brave:classes', classes.splice(0), ids.splice(0), exceptions)) as string
    if (css) webFrame.insertCSS(css)
  }
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'attributes') single.add(r.target as Element)
      else for (const n of r.addedNodes) if (n.nodeType === Node.ELEMENT_NODE) trees.add(n as Element)
    }
    if (!queued && (trees.size || single.size)) { queued = true; setTimeout(() => void flush(), 100) }
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'id'] })
}

if (location.protocol === 'http:' || location.protocol === 'https:') {
  const page = ipcRenderer.sendSync('brave:page', location.href) as Page | null
  if (page) {
    if (page.script) void webFrame.executeJavaScript(page.script)
    if (page.css) webFrame.insertCSS(page.css)
    const rules = page.procedural.map((p) => JSON.parse(p) as Rule)
    if (page.generic || rules.length) watch(page, rules)
  }
}
