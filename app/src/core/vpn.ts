// Built-in VPN: the browser's own traffic goes through a local Tor client (SOCKS5 on loopback). Free, no account, no third-party server of ours.
// It covers this browser only, not the whole computer. Pure: the process handling lives in main/vpn.ts.

export const VPN_COUNTRIES: Record<string, string> = {
  de: 'Deutschland', at: 'Österreich', ch: 'Schweiz', nl: 'Niederlande', fr: 'Frankreich', gb: 'Großbritannien',
  se: 'Schweden', no: 'Norwegen', fi: 'Finnland', is: 'Island', ie: 'Irland', es: 'Spanien', it: 'Italien',
  pl: 'Polen', cz: 'Tschechien', ro: 'Rumänien', ca: 'Kanada', us: 'USA', jp: 'Japan', sg: 'Singapur',
}

// "" = Tor picks the exit itself (fastest, best mix). A code pins the exit country; fewer relays, so slower.
export function validCountry(v: unknown): v is string {
  return typeof v === 'string' && (v === '' || Object.hasOwn(VPN_COUNTRIES, v))
}

export function vpnProxy(port: number): string { return `socks5://127.0.0.1:${port}` }

// What the browser's sessions must use right now. VPN on = always the tunnel, even while it is still connecting: until Tor is up, pages fail
// instead of leaving through the normal connection (fail closed). VPN off = the user's own proxy setting.
// VPN on but no tunnel (Tor missing, crashed before a port was chosen) points at a closed port: still no leak.
export const DEAD_PROXY = 'socks5://127.0.0.1:1'
export function effectiveProxy(userProxy: string, vpnOn: boolean, port: number): string {
  if (!vpnOn) return userProxy
  return port > 0 ? vpnProxy(port) : DEAD_PROXY
}

// The Tor Expert Bundle the browser downloads once when it is missing. Pinned: version and SHA-256 come from
// https://dist.torproject.org/torbrowser/<version>/sha256sums-signed-build.txt; to update, change both. Also used by scripts/fetch-tor.mjs.
export const TOR_VERSION = '16.0.4'
export const TOR_SUMS: Record<string, string> = {
  'windows-x86_64': 'a604c095282582fb7a466a47c945715f0ea148cbe8bbfe71a070970c702dbbd9',
  'linux-x86_64': 'a5ac5838df392c793e98170ff86b4de01d85e9ac11a6471e5c8b6b60c83fc6c7',
  'macos-x86_64': 'ef8d2b4e251b4649816caccac4b1006c0b44aa1d61ee7f08f3e10bb7724a6fd0',
  'macos-aarch64': 'cad68d130daeaa24a10a6dd3c42174f5c20cbc0a91e84a9e0a88422fafebf0c8',
  'linux-aarch64': 'e0d3c391e5e94a9052e2a88c3d37548923b6f4a1b6011645d399a0ee7932ce98',
}
export function torBundle(platform: string, arch: string): { key: string; name: string; url: string; sha256: string } | null {
  const os = ({ win32: 'windows', linux: 'linux', darwin: 'macos' } as Record<string, string>)[platform]
  const cpu = ({ x64: 'x86_64', arm64: 'aarch64' } as Record<string, string>)[arch]
  const key = `${os}-${cpu}`
  const sha256 = TOR_SUMS[key]
  if (!os || !cpu || !sha256) return null
  const name = `tor-expert-bundle-${key}-${TOR_VERSION}.tar.gz`
  return { key, name, url: `https://dist.torproject.org/torbrowser/${TOR_VERSION}/${name}`, sha256 }
}

export function torrc(o: { port: number; dataDir: string; geoip?: string; geoip6?: string; country: string; ownerPid?: number }): string {
  const q = (p: string) => `"${p.replace(/\\/g, '/')}"` // forward slashes work on Windows too and need no escaping
  const lines = [
    `SocksPort 127.0.0.1:${o.port}`,
    'ControlPort 0',
    `DataDirectory ${q(o.dataDir)}`,
    'ClientOnly 1',
    'AvoidDiskWrites 1',
    'Log notice stdout',
  ]
  if (o.geoip) lines.push(`GeoIPFile ${q(o.geoip)}`)
  if (o.geoip6) lines.push(`GeoIPv6File ${q(o.geoip6)}`)
  if (o.ownerPid) lines.push(`__OwningControllerProcess ${o.ownerPid}`) // Tor exits by itself when the browser dies without cleaning up
  if (o.country) lines.push(`ExitNodes {${o.country}}`, 'StrictNodes 1')
  return lines.join('\n') + '\n'
}

export type TorEvent = { kind: 'progress'; percent: number } | { kind: 'error'; message: string } | null

// One line of Tor's log: "Bootstrapped 45% (loading_descriptors): ..." or an error.
export function parseTorLine(line: string): TorEvent {
  const b = /Bootstrapped (\d{1,3})%/.exec(line)
  if (b) return { kind: 'progress', percent: Math.min(100, Number(b[1])) }
  const e = /\[(?:err|warn)\]\s*(.+)$/.exec(line)
  if (e && /(Could not bind|Address already in use|Failed to parse|Reading config failed|Unable to|cannot)/i.test(e[1]!)) return { kind: 'error', message: e[1]!.slice(0, 200) }
  return null
}

export type VpnState = { phase: 'off' | 'installing' | 'connecting' | 'on' | 'error'; percent: number; message: string; available: boolean }
export const VPN_OFF: VpnState = { phase: 'off', percent: 0, message: '', available: true }
