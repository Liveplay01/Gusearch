// Small scripts run inside a page on request (hide element, reading mode, picture-in-picture). Each is one expression returning a value.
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

export const PIP = `(async () => {
  const v = [...document.querySelectorAll('video')].filter((x) => x.readyState > 0 && !x.disablePictureInPicture).sort((a, b) => b.videoWidth * b.videoHeight - a.videoWidth * a.videoHeight)[0]
  if (!v) return 'none'
  if (document.pictureInPictureElement === v) { await document.exitPictureInPicture(); return 'off' }
  await v.requestPictureInPicture()
  return 'on'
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

export const applyHighlightsScript = (texts: string[]) => `(() => {
  const list = ${JSON.stringify(texts)}
  if (!list.length || !document.body) return 0
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const nodes = []
  let n
  while ((n = walk.nextNode())) {
    const p = n.parentElement
    if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|INPUT|MARK)$/.test(p.tagName) || p.closest('[data-gus-hl]')) continue
    if (n.nodeValue && n.nodeValue.trim().length > 1) nodes.push(n)
  }
  let count = 0
  for (const needle of list) {
    const low = needle.toLowerCase()
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]
      if (!node || !node.parentNode) continue
      const val = node.nodeValue || ''
      const idx = val.toLowerCase().indexOf(low)
      if (idx < 0) continue
      const range = document.createRange()
      range.setStart(node, idx)
      range.setEnd(node, idx + needle.length)
      const mark = document.createElement('mark')
      mark.dataset.gusHl = needle
      mark.style.cssText = 'background:rgba(232,101,26,0.28);color:inherit;border-radius:3px;padding:0 2px'
      range.surroundContents(mark)
      nodes.splice(i, 1)
      count++
      break
    }
  }
  return count
})()`

export const scrollHighlightScript = (text: string) => `(() => {
  const marks = [...document.querySelectorAll('mark[data-gus-hl]')]
  const m = marks.find((x) => x.dataset.gusHl === ${JSON.stringify(text)})
  if (!m) return false
  m.scrollIntoView({ behavior: 'smooth', block: 'center' })
  m.style.outline = '2px solid #E8651A'
  setTimeout(() => { m.style.outline = '' }, 1600)
  return true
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
