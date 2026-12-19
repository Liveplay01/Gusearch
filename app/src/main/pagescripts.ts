// Small scripts run inside a page on request (hide element, reading mode, picture-in-picture). Each is one expression returning a value.
import { locate } from '../core/anchor.ts'

export const PICKER = `new Promise((resolve) => {
  const box = document.createElement('div')
  box.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;outline:2px solid #E8651A;background:rgba(232,101,26,.15)'
  document.documentElement.append(box)
  let el = null
  const pick = (e) => {
    if (e.id && /^[\\w-]+$/.test(e.id) && document.querySelectorAll('#' + e.id).length === 1) return '#' + e.id
    const parts = []
    for (let n = e; n && n.nodeType === 1 && n !== document.body && parts.length < 4; n = n.parentElement) {
      let p = n.tagName.toLowerCase()
      const cls = [...n.classList].filter((c) => /^[\\w-]+$/.test(c)).slice(0, 2)
      if (cls.length) p += '.' + cls.join('.')
      const same = [...n.parentElement.children].filter((x) => x.tagName === n.tagName)
      if (same.length > 1) p += ':nth-of-type(' + (same.indexOf(n) + 1) + ')'
      parts.unshift(p)
    }
    return parts.join(' > ')
  }
  const move = (e) => { el = e.target; const r = el.getBoundingClientRect(); Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }) }
  const done = (v) => { removeEventListener('mousemove', move, true); removeEventListener('click', click, true); removeEventListener('keydown', key, true); box.remove(); resolve(v) }
  const click = (e) => { e.preventDefault(); e.stopPropagation(); done(el && el !== document.body && el !== document.documentElement ? pick(el) : null) }
  const key = (e) => { if (e.key === 'Escape') done(null) }
  addEventListener('mousemove', move, true); addEventListener('click', click, true); addEventListener('keydown', key, true)
})`

export const READER = `(() => {
  if (document.getElementById('gus-reader')) { location.reload(); return 'off' }
  const roots = [...document.querySelectorAll('article, main, [role="main"]')]
  const density = (n) => [...n.querySelectorAll('p')].reduce((a, p) => a + p.textContent.length, 0)
  const root = roots.sort((a, b) => density(b) - density(a))[0] || [...document.querySelectorAll('div, section')].sort((a, b) => density(b) - density(a))[0]
  if (!root || density(root) < 200) return 'none'
  const clone = root.cloneNode(true)
  clone.querySelectorAll('script, style, iframe, form, nav, aside, noscript, object, embed, button, input, [aria-hidden="true"]').forEach((n) => n.remove())
  clone.querySelectorAll('*').forEach((n) => { for (const a of [...n.attributes]) if (/^on/i.test(a.name) || /^\\s*javascript:/i.test(a.value)) n.removeAttribute(a.name) })
  const words = (clone.textContent || '').trim().split(/\\s+/).filter(Boolean).length
  const mins = Math.max(1, Math.round(words / 220))
  const wrap = document.createElement('div')
  wrap.id = 'gus-reader'
  wrap.dataset.rtheme = matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light'
  const css = document.createElement('style')
  css.textContent = \`
    html,body{margin:0;padding:0}
    #gus-reader{--rf:system-ui,-apple-system,sans-serif;--rs:18px;--rw:66ch;--rbg:#ffffff;--rfg:#1d1d1f;--rm:#66666c;--rl:rgba(0,0,0,.1);min-height:100vh;background:var(--rbg);color:var(--rfg);padding:56px 24px 96px;font:var(--rs)/1.7 var(--rf);transition:background .2s,color .2s}
    #gus-reader[data-rtheme="sepia"]{--rbg:#f6f0e4;--rfg:#2b241d;--rm:#706253;--rl:rgba(43,36,29,.12)}
    #gus-reader[data-rtheme="dark"]{--rbg:#141210;--rfg:#ede8e0;--rm:#9c9187;--rl:rgba(255,255,255,.12)}
    #gus-reader .gus-rbar{position:fixed;top:14px;right:18px;display:flex;align-items:center;gap:6px;padding:6px 10px;border-radius:999px;background:var(--rbg);border:1px solid var(--rl);box-shadow:0 6px 20px rgba(0,0,0,.12);font:13px/1 system-ui,sans-serif;z-index:2147483647}
    #gus-reader .gus-rbar button{border:0;background:transparent;color:var(--rfg);padding:4px 8px;border-radius:999px;cursor:pointer;font:inherit}
    #gus-reader .gus-rbar button:hover{background:var(--rl)}
    #gus-reader .gus-rbar .meta{color:var(--rm);padding:0 6px;font-size:12px}
    #gus-reader .gus-rbody{max-width:var(--rw);margin:0 auto}
    #gus-reader img,#gus-reader video{max-width:100%;height:auto;border-radius:8px}
    #gus-reader pre,#gus-reader code{font-family:ui-monospace,Consolas,monospace;font-size:.9em}
    #gus-reader a{color:#e8651a}
    @keyframes gus-fade{from{opacity:0}}
    @keyframes gus-rise{from{opacity:0;transform:translateY(14px)}}
    @keyframes gus-drop{from{opacity:0;transform:translateY(-14px) scale(.96)}}
    #gus-reader{animation:gus-fade .35s ease-out}
    #gus-reader .gus-rbody{animation:gus-rise .6s cubic-bezier(.22,1,.36,1) .08s backwards}
    #gus-reader .gus-rbar{animation:gus-drop .5s cubic-bezier(.34,1.56,.64,1) .2s backwards}
    #gus-reader .gus-rbar button{transition:background .15s,transform .15s cubic-bezier(.22,1,.36,1)}
    #gus-reader .gus-rbar button:active{transform:scale(.92)}
    @media (prefers-reduced-motion:reduce){#gus-reader,#gus-reader *{animation:none!important;transition:none!important}}
  \`
  const bar = document.createElement('div')
  bar.className = 'gus-rbar'
  const meta = document.createElement('span')
  meta.className = 'meta'
  meta.textContent = '~' + mins + ' Min. Lesezeit'
  let sz = 18
  const mk = (txt, fn) => { const b = document.createElement('button'); b.textContent = txt; b.onclick = fn; return b }
  const bSans = mk('Sans', () => wrap.style.setProperty('--rf', 'system-ui,-apple-system,sans-serif'))
  const bSerif = mk('Serif', () => wrap.style.setProperty('--rf', 'Georgia,Cambria,serif'))
  const bMono = mk('Mono', () => wrap.style.setProperty('--rf', 'ui-monospace,Consolas,monospace'))
  const bDec = mk('A-', () => { sz = Math.max(13, sz - 2); wrap.style.setProperty('--rs', sz + 'px') })
  const bInc = mk('A+', () => { sz = Math.min(28, sz + 2); wrap.style.setProperty('--rs', sz + 'px') })
  const themes = ['light', 'sepia', 'dark']
  const bTheme = mk('Thema', () => { const i = (themes.indexOf(wrap.dataset.rtheme) + 1) % themes.length; wrap.dataset.rtheme = themes[i] })
  const bClose = mk('✕', () => location.reload())
  bar.append(meta, bSans, bSerif, bMono, bDec, bInc, bTheme, bClose)
  const bodyWrap = document.createElement('div')
  bodyWrap.className = 'gus-rbody'
  bodyWrap.append(clone)
  wrap.append(css, bar, bodyWrap)
  for (const c of [...document.body.children]) c.hidden = true
  document.body.append(wrap)
  scrollTo(0, 0)
  return 'on'
})()`

/** The OpenSearch description of the page, if it has one: resolves to the https search template or null. */
export const OPENSEARCH = `(async () => {
  const l = document.querySelector('link[rel="search"][type="application/opensearchdescription+xml"]')
  if (!l) return null
  const xml = new DOMParser().parseFromString(await (await fetch(l.href)).text(), 'application/xml')
  const u = [...xml.querySelectorAll('Url')].find((x) => (x.getAttribute('type') || '').includes('html') && (x.getAttribute('method') || 'get').toLowerCase() === 'get')
  const name = xml.querySelector('ShortName')?.textContent || ''
  return u ? { template: new URL(u.getAttribute('template'), location.href).href.replace(/%7B/gi, '{').replace(/%7D/gi, '}'), name } : null
})()`

/** Link hints: labels on everything clickable in view. Resolves when the user has typed a label or pressed Esc. */
export const linkHintsScript = (labels: string[]) => `new Promise((resolve) => {
  if (window.__gusHints) { window.__gusHints(); }
  const LABELS = ${JSON.stringify(labels)}
  const sel = 'a[href], button, input:not([type=hidden]), textarea, select, summary, [role=button], [role=link], [role=tab], [onclick], [tabindex]:not([tabindex="-1"])'
  const vis = (el) => { const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return null; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return null; const top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))); return top && (top === el || el.contains(top) || top.contains(el)) ? r : null }
  const items = []
  for (const el of document.querySelectorAll(sel)) { const r = vis(el); if (r) items.push({ el, r }); if (items.length >= LABELS.length) break }
  if (!items.length) { resolve('none'); return }
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none'
  const tags = items.map((it, i) => {
    const t = document.createElement('span')
    t.textContent = LABELS[i].toUpperCase()
    t.style.cssText = 'position:fixed;padding:1px 4px;border-radius:4px;background:#E8651A;color:#1D1D1F;font:700 11px/1.3 system-ui,sans-serif;box-shadow:0 1px 3px rgba(0,0,0,.4);left:' + Math.max(0, it.r.left) + 'px;top:' + Math.max(0, it.r.top) + 'px'
    host.append(t)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) t.animate([{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 200, delay: Math.min(i, 20) * 12, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'backwards' }) // the labels pop in one after another
    return t
  })
  document.documentElement.append(host)
  let typed = ''
  const finish = (v) => { removeEventListener('keydown', key, true); removeEventListener('mousedown', cancel, true); host.remove(); window.__gusHints = null; resolve(v) }
  const cancel = () => finish('cancel')
  window.__gusHints = () => finish('replaced')
  const key = (e) => {
    if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') return
    e.preventDefault(); e.stopPropagation()
    if (e.key === 'Escape') return finish('cancel')
    if (e.key === 'Backspace') { typed = typed.slice(0, -1) } else if (e.key.length === 1) typed += e.key.toLowerCase(); else return
    let hits = 0, hitIdx = -1
    items.forEach((_, i) => { const on = LABELS[i].startsWith(typed); tags[i].style.display = on ? '' : 'none'; if (on) { hits++; hitIdx = i } })
    if (hits === 0) return finish('cancel')
    const exact = LABELS.findIndex((l, i) => i < items.length && l === typed)
    if (hits === 1 || exact >= 0) {
      const el = items[hits === 1 ? hitIdx : exact].el
      const link = el.closest && el.closest('a[href]')
      finish('clicked')
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) && !['checkbox', 'radio', 'button', 'submit'].includes((el.type || '').toLowerCase())) el.focus()
      else el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, ctrlKey: e.shiftKey && !!link, metaKey: false }))
    }
  }
  addEventListener('keydown', key, true); addEventListener('mousedown', cancel, true)
})`

export const PIP = `(async () => {
  const v = [...document.querySelectorAll('video')].filter((x) => x.readyState > 0 && !x.disablePictureInPicture).sort((a, b) => b.videoWidth * b.videoHeight - a.videoWidth * a.videoHeight)[0]
  if (!v) return 'none'
  if (document.pictureInPictureElement === v) { await document.exitPictureInPicture(); return 'off' }
  await v.requestPictureInPicture()
  return 'on'
})()`

// The sidebar's mini player. Answers 'playing', 'paused' or 'none'. Clips under 30 s (message pings) and muted background videos do not count.
export const mediaScript = (toggle: boolean) => `(async () => {
  const all = [...document.querySelectorAll('video,audio')].filter((x) => x.readyState > 0 && !x.muted && !x.ended && !(x.duration < 30) && (!x.paused || x.currentTime > 0))
  const m = all.find((x) => !x.paused) || all[0]
  if (!m) return 'none'
  if (${toggle}) { if (m.paused) await m.play(); else m.pause() }
  return m.paused ? 'paused' : 'playing'
})()`

export const AUTO_PIP_ENTER = `(async () => {
  if (document.pictureInPictureElement) return 'already'
  const v = [...document.querySelectorAll('video')].find((x) => !x.paused && !x.ended && x.readyState > 2 && !x.disablePictureInPicture)
  if (!v) return 'none'
  v.dataset.gusAutoPip = '1'
  await v.requestPictureInPicture()
  return 'on'
})()`

export const AUTO_PIP_EXIT = `(async () => {
  const el = document.pictureInPictureElement
  if (el && el.dataset && el.dataset.gusAutoPip === '1') {
    delete el.dataset.gusAutoPip
    await document.exitPictureInPicture()
    return 'off'
  }
  return 'none'
})()`

export const EXTRACT_TEXT = `(() => document.body ? document.body.innerText.replace(/\\s+/g, ' ').trim().slice(0, 12000) : '')()`

// The tab-search index, taken after every load: stops at 12000 characters, where innerText lays out and reads the whole document first (250 ms on very large pages).
export const INDEX_TEXT = `new Promise((done) => {
  const read = () => {
    if (!document.body) return ''
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, (n) => n.parentElement?.checkVisibility() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT)
    let out = ''
    for (let n; out.length < 12000 && (n = walk.nextNode());) { const t = n.data.replace(/\\s+/g, ' ').trim(); if (t) out += t + ' ' }
    return out.slice(0, 12000).trim()
  }
  // checkVisibility lays the page out: when the page is busy right after its load, this waits for a quiet moment instead of taking the person's first click.
  if (window.requestIdleCallback) requestIdleCallback(() => done(read()), { timeout: 3000 })
  else setTimeout(() => done(read()), 0)
})`

// Kept passages are marked in the page. Only the mark goes there: a note's own text never enters a web page, which could read it.
type Mark = { id: string; quote: string; prefix?: string; suffix?: string }

export const markPassagesScript = (marks: Mark[]) => `(() => {
  const locate = ${locate.toString()}
  if (!document.body) return 0
  let count = 0
  for (const p of ${JSON.stringify(marks)}) {
    if (document.querySelector('mark[data-gus-hl="' + p.id + '"]')) { count++; continue }
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, (n) => /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA)$/.test(n.parentElement?.tagName ?? '') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
    const parts = []
    let full = ''
    for (let n; (n = walk.nextNode());) { parts.push({ n, from: full.length }); full += n.data }
    const hit = locate(full, p.quote, p.prefix, p.suffix)
    if (!hit) continue
    for (let i = parts.length - 1; i >= 0; i--) { // from the end, so earlier offsets stay true
      const { n, from } = parts[i]
      const a = Math.max(0, hit[0] - from), b = Math.min(n.data.length, hit[1] - from)
      if (a >= b || !n.data.slice(a, b).trim()) continue
      const range = document.createRange()
      range.setStart(n, a)
      range.setEnd(n, b)
      const mark = document.createElement('mark')
      mark.dataset.gusHl = p.id
      mark.style.cssText = 'background:rgba(232,101,26,0.16);color:inherit;border-bottom:4px double #E8651A;padding:0;cursor:pointer'
      range.surroundContents(mark)
    }
    count++
  }
  return count
})()`

// Where the marked passages are, so the shell can set each note beside its own. With wait: after the next scroll.
export const markTopsScript = (wait: boolean) => `new Promise((done) => {
  const read = () => {
    const out = {}
    for (const m of document.querySelectorAll('mark[data-gus-hl]')) out[m.dataset.gusHl] ??= m.getBoundingClientRect().top
    done(out)
  }
  if (!${wait}) return read()
  const go = () => { removeEventListener('scroll', go, true); removeEventListener('resize', go); requestAnimationFrame(read) }
  addEventListener('scroll', go, { capture: true, passive: true })
  addEventListener('resize', go)
})`

export const unmarkScript = (id: string) => `(() => {
  for (const m of document.querySelectorAll('mark[data-gus-hl="' + ${JSON.stringify(id)} + '"]')) { const p = m.parentNode; m.replaceWith(...m.childNodes); p.normalize() }
})()`

export const scrollPassageScript = (id: string) => `(() => {
  const marks = [...document.querySelectorAll('mark[data-gus-hl="' + ${JSON.stringify(id)} + '"]')]
  if (!marks.length) return false
  marks[0].scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
  for (const m of marks) { m.style.outline = '2px solid #E8651A'; setTimeout(() => { m.style.outline = '' }, 1600) }
  return true
})()`

// Boxes on the picture view. They are marks like the passages of a text, so jumping, clicking and the margin treat them alike.
export const markAreasScript = (areas: { id: string; area: number[] }[]) => `(() => {
  const box = document.querySelector('.gus-shot')
  if (!box) return 0
  for (const a of ${JSON.stringify(areas)}) {
    if (box.querySelector('mark[data-gus-hl="' + a.id + '"]')) continue
    const m = document.createElement('mark')
    m.dataset.gusHl = a.id
    const [x, y, w, h] = a.area.map((v) => v * 100 + '%')
    m.style.cssText = 'position:absolute;left:' + x + ';top:' + y + ';width:' + w + ';height:' + h + ';box-sizing:border-box;padding:0;cursor:pointer;background:rgba(232,101,26,.16);border:2px solid #E8651A;border-radius:4px'
    box.append(m)
  }
  return box.querySelectorAll('mark').length
})()`

// The video a note's moment belongs to: the biggest one with something loaded. Run in every frame until one answers.
const VIDEO = `[...document.querySelectorAll('video')].filter((v) => v.readyState > 0 && v.duration > 1).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0]`
export const VIDEO_TIME = `(() => { const v = ${VIDEO}; return v ? v.currentTime : -1 })()`
export const seekScript = (seconds: number) => `(() => { const v = ${VIDEO}; if (!v) return false; v.currentTime = ${Number(seconds) || 0}; v.scrollIntoView({ block: 'center' }); return true })()`

export const markAtScript = (x: number, y: number) => `document.elementFromPoint(${x}, ${y})?.closest('mark[data-gus-hl]')?.dataset.gusHl ?? ''`

// The words around the selection, so the same passage is found again when the phrase occurs twice.
export const SELECTION_CONTEXT = `(() => {
  const s = getSelection()
  if (!s || !s.rangeCount) return null
  const r = s.getRangeAt(0)
  const before = document.createRange()
  before.selectNodeContents(document.body)
  before.setEnd(r.startContainer, r.startOffset)
  const after = document.createRange()
  after.selectNodeContents(document.body)
  after.setStart(r.endContainer, r.endOffset)
  return { prefix: before.toString().slice(-32), suffix: after.toString().slice(0, 32) }
})()`

// The address of the link under the mouse, bottom left like in Chrome; it hops to the right when the mouse comes close.
// Runs in the page's world and touches only one element: inline styles only, so a page CSP cannot stop it.
export const linkStatusScript = (url: string) => `(() => {
  const K = '__gusStatus'
  const root = document.documentElement
  if (!root) return
  const text = ${JSON.stringify(url.slice(0, 600))}
  let h = root[K]
  if (!text) { if (h) h.style.display = 'none'; return }
  if (!h) {
    h = document.createElement('div')
    Object.defineProperty(root, K, { value: h, configurable: true })
    const dark = matchMedia('(prefers-color-scheme: dark)').matches
    h.style.cssText = 'all:initial;position:fixed;bottom:0;left:0;z-index:2147483647;max-width:min(60vw,720px);padding:3px 10px;font:12px/1.4 system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;border-top-right-radius:6px;border:1px solid ' + (dark ? '#4a4540' : '#cfcac2') + ';border-left:0;border-bottom:0;background:' + (dark ? '#1c1a17' : '#f6f4f0') + ';color:' + (dark ? '#ede8e0' : '#1d1d1f')
    root.appendChild(h)
    addEventListener('mousemove', (e) => {
      const near = e.clientY > innerHeight - 44 && e.clientX < h.offsetWidth + 24
      h.style.left = near ? 'auto' : '0'
      h.style.right = near ? '0' : 'auto'
      h.style.borderRadius = near ? '6px 0 0 0' : '0 6px 0 0'
    }, { capture: true, passive: true })
  }
  h.textContent = text
  h.style.display = 'block'
})()`

// Reads the selection, or the article, aloud with the system voices; a second run stops it.
export const READ_ALOUD = `(() => {
  const s = window.speechSynthesis
  if (!s) return 'unsupported'
  if (s.speaking || s.pending) { s.cancel(); return 'stopped' }
  const sel = String(getSelection() || '').trim()
  const root = document.querySelector('article, main, [role=main]') || document.body
  const text = (sel || (root && root.innerText) || '').replace(/\\s+/g, ' ').trim().slice(0, 30000)
  if (!text) return 'empty'
  const lang = document.documentElement.lang || navigator.language
  const chunks = []
  let cur = ''
  for (const part of text.match(/[^.!?…]+[.!?…]*\\s*/g) || [text]) {
    if (cur.length + part.length > 220 && cur) { chunks.push(cur); cur = '' }
    cur += part
  }
  if (cur) chunks.push(cur)
  s.cancel()
  for (const c of chunks) { const u = new SpeechSynthesisUtterance(c); u.lang = lang; s.speak(u) }
  return 'speaking'
})()`

// Drag a rectangle over the page; resolves with {x, y, width, height} in CSS pixels, or null (Esc, or a click without a drag).
export const REGION = `new Promise((resolve) => {
  const o = document.createElement('div')
  o.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;cursor:crosshair;background:rgba(0,0,0,.28)'
  const b = document.createElement('div')
  b.style.cssText = 'position:fixed;border:2px solid #E8651A;background:rgba(255,255,255,.12);display:none;pointer-events:none'
  o.appendChild(b)
  let sx = 0, sy = 0, drag = false
  const done = (r) => { removeEventListener('keydown', key, true); o.remove(); resolve(r) }
  const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); done(null) } }
  const rect = (e) => ({ x: Math.min(sx, e.clientX), y: Math.min(sy, e.clientY), width: Math.abs(e.clientX - sx), height: Math.abs(e.clientY - sy) })
  o.addEventListener('mousedown', (e) => { drag = true; sx = e.clientX; sy = e.clientY; b.style.display = 'block'; e.preventDefault() })
  o.addEventListener('mousemove', (e) => { if (!drag) return; const r = rect(e); b.style.left = r.x + 'px'; b.style.top = r.y + 'px'; b.style.width = r.width + 'px'; b.style.height = r.height + 'px' })
  o.addEventListener('mouseup', (e) => { const r = rect(e); o.style.display = 'none'; setTimeout(() => done(drag && r.width > 4 && r.height > 4 ? r : null), 60) }) // one frame without the overlay, so it is not in the picture
  addEventListener('keydown', key, true)
  document.documentElement.appendChild(o)
})`

// "Meldungen gebündelt/aus": the page's notifications are written to the console instead of shown; main reads them there.
export const notificationScript = (mark: string): string => `(() => {
  const N = window.Notification
  if (!N || N.__gus) return
  const say = (title) => { if (Held.permission === 'granted') console.debug(${JSON.stringify(mark)} + String(title).slice(0, 200)) }
  function Held(title) { say(title); const t = new EventTarget(); t.title = String(title); t.close = () => {}; return t }
  Held.__gus = true
  Object.defineProperty(Held, 'permission', { get: () => N.permission, configurable: true })
  Held.requestPermission = (cb) => N.requestPermission(cb)
  window.Notification = Held
  const R = window.ServiceWorkerRegistration && window.ServiceWorkerRegistration.prototype
  if (R && R.showNotification) R.showNotification = function (title) { say(title); return Promise.resolve() }
})()`

// "Haltepunkt": after so many screen heights of scrolling the feed ends. Resolves with 'enough' when the person stops here.
// Built with DOM calls only: pages with Trusted Types refuse innerHTML.
export const stopPointScript = (screens: number): string => `new Promise((done) => {
  if (window.__gusStop) return
  window.__gusStop = true
  const step = ${Math.trunc(screens)}
  let limit = step
  let host = null
  const make = (tag, style, text) => { const e = document.createElement(tag); e.style.cssText = style; if (text) e.textContent = text; return e }
  const button = (text, solid) => make('button', 'font:600 14px/1 system-ui,sans-serif;padding:12px 20px;border-radius:999px;cursor:pointer;border:1px solid #8886;' + (solid ? 'background:#1c1a17;color:#fff' : 'background:transparent;color:inherit'), text)
  const show = () => {
    host = document.createElement('gus-stop')
    const root = host.attachShadow({ mode: 'closed' })
    const veil = make('div', 'position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:rgba(12,11,10,.55)')
    const card = make('div', 'background:#faf8f5;color:#1c1a17;border-radius:20px;padding:32px;max-width:320px;text-align:center;font:400 16px/1.5 system-ui,sans-serif')
    card.setAttribute('role', 'dialog')
    card.setAttribute('aria-label', 'Haltepunkt')
    const title = make('div', 'font-weight:700;font-size:24px;line-height:1.2;margin-bottom:8px', 'Hier war Schluss.')
    const text = make('div', 'margin-bottom:24px;opacity:.7', limit + ' Bildschirme weit gescrollt.')
    const row = make('div', 'display:flex;gap:8px;justify-content:center')
    const more = button('Weiter', false)
    const stop = button('Genug für jetzt', true)
    more.addEventListener('click', (e) => { if (!e.isTrusted) return; limit += step; host.remove(); host = null })
    stop.addEventListener('click', (e) => { if (e.isTrusted) done('enough') })
    for (const type of ['wheel', 'touchmove']) veil.addEventListener(type, (e) => e.preventDefault(), { passive: false })
    row.append(more, stop)
    card.append(title, text, row)
    veil.append(card)
    root.append(veil)
    document.documentElement.append(host)
    stop.focus()
  }
  addEventListener('scroll', (e) => {
    const el = e.target === document ? document.scrollingElement : e.target
    if (!host && el && el.clientHeight >= innerHeight * 0.6 && el.scrollTop > limit * innerHeight) show()
  }, { capture: true, passive: true })
})`
