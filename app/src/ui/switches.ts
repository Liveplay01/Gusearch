// Every on/off control of the shell is a round button that carries the symbol of what it switches
// (settings draft D). The button keeps class "switch", role and aria-checked; this only draws the symbol.

// Keyed by the last part of data-set / data-part / data-group, else data-icon or id. 24×24, stroked like .ico.
const ICONS: Record<string, string> = {
  auto_translate: '<path d="M4 6h8M8 4v2M11 6c-1 5-4 7-7 8M6 9c1 2 3 4 5 5M13 20l4-9 4 9M14.5 17h5"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  shelf: '<path d="M5 5v14M9 5v14M13 6l5 13M4 19h16"/>',
  recent: '<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4M12 8v4l3 2"/>',
  auto_sleep: '<path d="M9 8h6l-6 8h6"/><circle cx="12" cy="12" r="9"/>',
  sleep_pinned: '<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>',
  restore_session: '<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4"/>',
  mouse_gestures: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 7v4"/>',
  auto_pip: '<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="12" width="7" height="5" rx="1"/>',
  'ui-profile': '<circle cx="12" cy="9" r="3.5"/><path d="M5 20c1-4 4-5 7-5s6 1 7 5"/>',
  'ui-spaces': '<rect x="3" y="9" width="18" height="6" rx="3"/><path d="M9 9v6M15 9v6"/>',
  passwords: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v4M15 12v3"/>',
  pdf_dark: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 13h5M10 16h5"/>',
  accent_from_page: '<path d="M12 4a8 8 0 1 0 0 16c2 0 1-2 2-3s6 1 6-5-3.5-8-8-8z"/><path d="M8 11h.01M11 8h.01M15 9h.01"/>',
  fast_mode: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  liquid: '<path d="M12 3c3.5 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 2.5-6.5 6-11z"/>',
  hide_controls: '<path d="M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6z"/><path d="M5 19 19 5"/>',
  collapse_bar: '<rect x="3" y="6" width="18" height="6" rx="3"/><path d="m9 16 3 3 3-3"/>',
  scroll_hide_bar: '<path d="M4 5h16M12 9v10M8 13l4-4 4 4M8 15l4 4 4-4"/>',
  close_button: '<rect x="3" y="7" width="18" height="10" rx="3"/><path d="m14 10 4 4M18 10l-4 4M7 12h3"/>',
  immersive: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  shortcut_hints: '<rect x="3" y="7" width="18" height="10" rx="3"/><path d="M7 11h.01M11 11h.01M15 11h.01M8 14h8"/>',
  blocker: '<circle cx="12" cy="12" r="8"/><path d="m6.5 6.5 11 11"/>',
  tracker_blocker: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  update_lists: '<path d="M5 9a7 7 0 0 1 12-3l2 2M19 15a7 7 0 0 1-12 3l-2-2M19 4v4h-4M5 20v-4h4"/>',
  block_third_party_cookies: '<path d="M12 4a8 8 0 1 0 8 8 4 4 0 0 1-4-4 4 4 0 0 1-4-4z"/><path d="M9 10h.01M10 15h.01M15 14h.01"/>',
  https_upgrade: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  block_popups: '<rect x="3" y="8" width="13" height="12" rx="2"/><path d="M8 8V4h13v12h-5"/>',
  vpn: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c3 3 3 13 0 16M12 4c-3 3-3 13 0 16"/>',
  clean_links: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  send_gpc: '<path d="M7 11V6a1.5 1.5 0 0 1 3 0v4-6a1.5 1.5 0 0 1 3 0v6-5a1.5 1.5 0 0 1 3 0v7-3a1.5 1.5 0 0 1 3 0v5c0 4-3 7-7 7-3 0-4-1-7-6-1-2 1-3 2-1z"/>',
  fingerprint_shield: '<path d="M7 19c1-2 1-4 1-7a4 4 0 0 1 8 0c0 3 0 6-1 9M12 12c0 4-1 7-2 9M5 16V12a7 7 0 0 1 14 0v3"/>',
  drm: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>',
  clear_on_exit: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>',
  enabled: '<path d="M8 4v5M16 4v5M6 9h12v2a6 6 0 0 1-12 0zM12 17v4"/>',
  allow_control: '<path d="m6 4 12 8-5 1 3 6-3 1-3-6-4 3z"/>',
  remote_debugging: '<path d="m9 8-5 4 5 4M15 8l5 4-5 4"/>',
  'code-toggle': '<path d="M7 3h7l4 4v14H7z"/><path d="m11 12-2 2 2 2M14 12l2 2-2 2"/>',
  check: '<path d="M12 4v10M8 10l4 4 4-4M5 20h14"/>',
  nightly: '<path d="M19 14.5A8 8 0 0 1 9.5 5 8 8 0 1 0 19 14.5z"/>',
  bookmarks: '<path d="M7 4h10v16l-5-4-5 4z"/>',
  spaces: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  sessions: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M6 6h12M8 3h8"/>',
  notes: '<path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h3"/>',
  history: '<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4M12 8v4l3 2"/>',
  extensions: '<path d="M9 5a2 2 0 0 1 4 0h5v5a2 2 0 0 0 0 4v5H5v-5a2 2 0 0 0 0-4V5z"/>',
  appearance: '<path d="M14 4l6 6-8 8H6v-6z"/>',
  start: '<path d="M4 11 12 4l8 7v9H4z"/>',
  tabs: '<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M4 10h16"/>',
  keys: '<rect x="3" y="7" width="18" height="10" rx="3"/><path d="M7 11h.01M11 11h.01M15 11h.01M8 14h8"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
  privacy: '<path d="M12 3l7 3v5c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6z"/>',
  'ext-auto': '<path d="M5 9a7 7 0 0 1 12-3l2 2M19 15a7 7 0 0 1-12 3l-2-2M19 4v4h-4M5 20v-4h4"/>',
  pin: '<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>',
  power: '<path d="M12 3v8M7 6a8 8 0 1 0 10 0"/>',
  'si-awake': '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M6 6l1 1M17 17l1 1M6 18l1-1M17 7l1-1"/>',
  'si-dusk': '<path d="M19 14.5A8 8 0 0 1 9.5 5 8 8 0 1 0 19 14.5z"/>',
}

const NS = 'http://www.w3.org/2000/svg'

function decorate(b: HTMLElement): void {
  if (b.firstElementChild) return
  const d = b.dataset
  const key = (d.set ?? d.part ?? d.group ?? d.icon ?? b.id).split('.').pop() ?? ''
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', 'ico')
  svg.setAttribute('aria-hidden', 'true')
  svg.innerHTML = ICONS[key] ?? ICONS.power!
  b.append(svg)
}

const decorateIn = (n: Element | Document): void => n.querySelectorAll<HTMLElement>('.switch').forEach(decorate)

/** Draws all switches of the document, and those that lists build later (extensions). */
export function decorateSwitches(): void {
  decorateIn(document)
  new MutationObserver((records) => {
    for (const r of records) for (const n of r.addedNodes) {
      if (!(n instanceof HTMLElement)) continue
      if (n.matches('.switch')) decorate(n)
      decorateIn(n)
    }
  }).observe(document.body, { childList: true, subtree: true })
}
