// Mockup behaviour only: screen switching and live settings. No product logic.
const root = document.documentElement
const body = document.body
const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const cfg = { scheme: 'light', accent: 'orange', radius: 20, density: 'normal', layout: 'left' }

function press(group, v, attr) {
  $$('button', group).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === v)))
}

function setScreen(name) {
  // 'compact' is a layout, not a screen: it reuses the browse screen.
  if (name === 'compact') { cfg.layout = 'compact'; body.dataset.layout = 'compact'; name = 'browse' }
  else if (name === 'browse' && body.dataset.layout === 'compact' && !window.__keepCompact) { /* keep user's layout */ }
  body.dataset.screen = name
  $$('[data-screen-btn]').forEach((b) => {
    if (b.closest('.stage')) b.setAttribute('aria-pressed', String(b.dataset.screenBtn === (cfg.layout === 'compact' && name === 'browse' ? 'compact' : name)))
  })
  syncSettingsControls()
  render()
}

function setTheme(t) {
  const real = t === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t
  root.dataset.theme = real
  cfg.scheme = t
  press($('.stage [aria-label="Farbschema des Mockups"]'), real, 'themeBtn')
  press($('[data-set="scheme"]'), t, 'v')
  render()
}

function syncSettingsControls() {
  press($('[data-set="layout"]'), cfg.layout, 'v')
}

function render() {
  const r = cfg.radius >= 20 ? 'pille' : cfg.radius + 'px'
  $('#cfg').innerHTML =
    `<span class="c"># ~/.gusearch/config.toml</span>\n\n` +
    `[<span class="k">appearance</span>]\n` +
    `scheme     = "${cfg.scheme}"\n` +
    `accent     = "${cfg.accent}"\n` +
    `tab_radius = "${r}"\n` +
    `density    = "${cfg.density}"\n\n` +
    `[<span class="k">layout</span>]\n` +
    `sidebar    = "${cfg.layout}"\n\n` +
    `[<span class="k">keys</span>]\n` +
    `command_bar = "Ctrl+K"\n` +
    `sleep_tab   = "Ctrl+Shift+S"\n` +
    `toggle_side = "Ctrl+B"\n\n` +
    `<span class="c"># Änderungen gelten sofort.\n# Fehler in dieser Datei: letzte\n# funktionierende Fassung bleibt aktiv.</span>`
}

// stage buttons (and the gear in the sidebar)
$$('[data-screen-btn]').forEach((b) => b.addEventListener('click', () => {
  const n = b.dataset.screenBtn
  if (n === 'browse' && cfg.layout === 'compact') { cfg.layout = 'left'; body.dataset.layout = 'left' }
  setScreen(n)
}))
$$('[data-theme-btn]').forEach((b) => b.addEventListener('click', () => setTheme(b.dataset.themeBtn)))

// command bar
let prevFocus = null
function openCommand() { if (body.dataset.screen !== 'command') prevFocus = document.activeElement; setScreen('command'); const i = $('#cmd-input'); i.focus(); i.setSelectionRange(i.value.length, i.value.length) }
function closeCommand() { if (body.dataset.screen === 'command') { setScreen('browse'); prevFocus?.focus?.(); prevFocus = null } }
$$('[data-open-command]').forEach((b) => b.addEventListener('click', openCommand))
$('.overlay').addEventListener('mousedown', (e) => { if (e.target.classList.contains('overlay')) closeCommand() })
addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key.toLowerCase() === 'k') { e.preventDefault(); openCommand() }
  if (e.key === 'Escape') closeCommand()
})

// spaces
$$('[data-space-btn]').forEach((b) => b.addEventListener('click', () => {
  $('.spaces').dataset.space = b.dataset.spaceBtn
  $$('[data-space-btn]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
}))

// tabs: selection
$$('.tab').forEach((t) => t.addEventListener('click', (e) => {
  if (e.target.closest('.close')) {
    const wasSelected = t.getAttribute('aria-selected') === 'true'
    const next = t.nextElementSibling?.classList.contains('tab') ? t.nextElementSibling : t.previousElementSibling
    t.remove()
    if (wasSelected && next?.classList.contains('tab')) { next.setAttribute('aria-selected', 'true'); next.tabIndex = 0; next.focus() }
    return
  }
  $$('.tab').forEach((x) => { x.setAttribute('aria-selected', 'false'); x.tabIndex = -1 })
  t.setAttribute('aria-selected', 'true'); t.tabIndex = 0
  if (t.dataset.state === 'sleeping') { delete t.dataset.state; $('.state', t)?.remove() }
}))

// settings controls
$$('[data-set="scheme"] button').forEach((b) => b.addEventListener('click', () => setTheme(b.dataset.v)))
$$('[data-set="accent"] button').forEach((b) => b.addEventListener('click', () => {
  cfg.accent = b.dataset.v
  if (cfg.accent === 'orange') root.removeAttribute('data-accent'); else root.dataset.accent = cfg.accent
  press($('[data-set="accent"]'), cfg.accent, 'v'); render()
}))
$('[data-set="radius"]').addEventListener('input', (e) => {
  cfg.radius = +e.target.value
  root.style.setProperty('--radius-tab', cfg.radius >= 20 ? '999px' : cfg.radius + 'px')
  $('#radius-out').textContent = cfg.radius >= 20 ? 'Pille' : cfg.radius + ' px'
  render()
})
$$('[data-set="density"] button').forEach((b) => b.addEventListener('click', () => {
  cfg.density = b.dataset.v
  root.style.setProperty('--tab-h', { compact: '30px', normal: '36px', roomy: '44px' }[cfg.density])
  press($('[data-set="density"]'), cfg.density, 'v'); render()
}))
$$('[data-set="layout"] button').forEach((b) => b.addEventListener('click', () => {
  cfg.layout = b.dataset.v; body.dataset.layout = cfg.layout
  press($('[data-set="layout"]'), cfg.layout, 'v')
  $$('.stage [data-screen-btn]').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.screenBtn === (cfg.layout === 'compact' ? 'compact' : body.dataset.screen))))
  render()
}))

// settings nav: scroll within main, mark current
$$('.s-nav a').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault()
  $$('.s-nav a').forEach((x) => x.removeAttribute('aria-current')); a.setAttribute('aria-current', 'page')
  document.getElementById(a.getAttribute('href').slice(1))?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}))

// URL hash for direct links in tests: #command #settings #compact #dark
const h = location.hash.slice(1).split(',')
if (h.includes('dark')) setTheme('dark')
if (h.includes('right')) { cfg.layout = 'right'; body.dataset.layout = 'right' }
const first = ['command', 'settings', 'compact', 'browse'].find((x) => h.includes(x))
if (first) { setScreen(first); if (first === 'command') $('#cmd-input').focus() }
render()
