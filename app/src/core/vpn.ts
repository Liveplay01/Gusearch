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

export type VpnState = { phase: 'off' | 'connecting' | 'on' | 'error'; percent: number; message: string; available: boolean }
export const VPN_OFF: VpnState = { phase: 'off', percent: 0, message: '', available: true }
