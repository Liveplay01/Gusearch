// One proxy for everything the browser fetches, pages and the browser's own requests alike. Empty = the system's setting. Pure.
export function validProxy(v: string): boolean {
  return v === '' || /^(https?|socks4|socks5):\/\/[a-z0-9.-]+:\d{1,5}$/i.test(v)
}

export function proxyConfig(v: string): { mode: 'system' } | { mode: 'fixed_servers'; proxyRules: string } {
  return v === '' ? { mode: 'system' } : { mode: 'fixed_servers', proxyRules: v }
}

// DNS over HTTPS. "auto" is Chromium's own default: encrypted when the system's resolver offers it.
// A named provider is strict: no fallback to plain DNS.
export const SECURE_DNS = ['auto', 'quad9', 'cloudflare', 'off'] as const
export type SecureDns = (typeof SECURE_DNS)[number]
const DOH = { quad9: 'https://dns.quad9.net/dns-query', cloudflare: 'https://cloudflare-dns.com/dns-query' }
export function hostResolver(v: SecureDns): { secureDnsMode: 'off' | 'automatic' | 'secure'; secureDnsServers: string[] } {
  if (v === 'off') return { secureDnsMode: 'off', secureDnsServers: [] }
  if (v === 'auto') return { secureDnsMode: 'automatic', secureDnsServers: [] }
  return { secureDnsMode: 'secure', secureDnsServers: [DOH[v]] }
}
