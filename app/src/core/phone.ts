// "Connect a phone": the little page the phone sees, and the choice of the home network address. Pure.
// The page is plain HTML without any script: links, one form, nothing else.

export type PhoneLink = { url: string; title: string }
export type PhoneData = { tabs: PhoneLink[]; pins: PhoneLink[]; later: PhoneLink[]; bookmarks: PhoneLink[] }
export type NetAddress = { family: string; address: string; internal: boolean }

export const MAX_PHONE_BOOKMARKS = 500

// Adapters of virtual machines, VPNs and containers: a phone cannot reach those.
const VIRTUAL = /vethernet|virtual|vmware|vbox|hyper-v|wsl|docker|tailscale|zerotier|wireguard|vpn|loopback|bluetooth|^(tun|tap|utun|veth|br-)/i

function rank(ip: string): number {
  if (ip.startsWith('192.168.56.') || ip.startsWith('192.168.137.')) return 4 // VirtualBox default, Windows hotspot
  if (ip.startsWith('192.168.')) return 1
  if (ip.startsWith('10.')) return 2
  return /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 3 : 0
}

/** The address of this computer in the home network, or null. Only private ranges: never a public address. */
export function pickLanHost(interfaces: Record<string, NetAddress[] | undefined>): string | null {
  const found = Object.entries(interfaces)
    .filter(([name]) => !VIRTUAL.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && rank(a.address) > 0)
    .sort((a, b) => rank(a.address) - rank(b.address))
  return found[0]?.address ?? null
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const isWeb = (l: PhoneLink): boolean => /^https?:\/\//i.test(l.url)

function host(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url }
}

function section(title: string, links: PhoneLink[], open: boolean): string {
  const list = links.filter(isWeb)
  if (!list.length) return ''
  const items = list.map((l) => `<li><a href="${esc(l.url)}" rel="noreferrer"><b>${esc(l.title || host(l.url))}</b><small>${esc(host(l.url))}</small></a></li>`).join('')
  return `<details${open ? ' open' : ''}><summary>${title} <span>${list.length}</span></summary><ul>${items}</ul></details>`
}

const STYLE = `:root{color-scheme:light dark;--bg:#faf8f5;--card:#fff;--text:#1d1b19;--muted:#6f6a64;--line:#e6e1da;--accent:#c85a17}
@media(prefers-color-scheme:dark){:root{--bg:#171513;--card:#221f1c;--text:#f2eee8;--muted:#a49d94;--line:#35302b;--accent:#ff8a3d}}
*{box-sizing:border-box}body{margin:0;padding:16px;background:var(--bg);color:var(--text);font:16px/1.4 system-ui,sans-serif;max-width:640px;margin-inline:auto}
h1{font-size:20px;margin:4px 0 16px}form{display:flex;gap:8px;margin-bottom:8px}input{flex:1;min-width:0;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:inherit;font:inherit}
button{padding:12px 16px;border:0;border-radius:12px;background:var(--accent);color:#fff;font:inherit;font-weight:600}.msg{color:var(--muted);margin:0 0 8px}
details{margin-top:12px;background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden}summary{padding:14px;font-weight:600}summary span{color:var(--muted);font-weight:400}
ul{list-style:none;margin:0;padding:0}li{border-top:1px solid var(--line)}a{display:block;padding:12px 14px;color:inherit;text-decoration:none;overflow-wrap:anywhere}a b{display:block;font-weight:500}a small{color:var(--muted)}`

export function phonePage(data: PhoneData, action: string, message = ''): string {
  const lists = section('Offene Tabs', data.tabs, true) + section('Angeheftet', data.pins, true)
    + section('Später lesen', data.later, false) + section('Lesezeichen', data.bookmarks.slice(0, MAX_PHONE_BOOKMARKS), false)
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Gusearch</title><style>${STYLE}</style></head><body>
<h1>Gusearch am Handy</h1>
<form method="post" action="${esc(action)}"><input name="url" type="text" inputmode="url" autocapitalize="off" autocorrect="off" placeholder="Link an den PC senden" aria-label="Link an den PC senden" required maxlength="2000"><button>Senden</button></form>
${message ? `<p class="msg" role="status">${esc(message)}</p>` : ''}${lists || '<p class="msg">Noch nichts zu zeigen.</p>'}
</body></html>`
}
