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
  const wrap = document.createElement('div')
  wrap.id = 'gus-reader'
  const css = document.createElement('style')
  css.textContent = 'html,body{background:Canvas;color:CanvasText}#gus-reader{max-width:68ch;margin:48px auto;padding:0 24px;font:18px/1.65 system-ui,sans-serif}#gus-reader img,#gus-reader video{max-width:100%;height:auto}#gus-reader a{color:LinkText}'
  wrap.append(css, clone)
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
