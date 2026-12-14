// One proxy for everything the browser fetches, pages and the browser's own requests alike. Empty = the system's setting. Pure.
export function validProxy(v: string): boolean {
  return v === '' || /^(https?|socks4|socks5):\/\/[a-z0-9.-]+:\d{1,5}$/i.test(v)
}

export function proxyConfig(v: string): { mode: 'system' } | { mode: 'fixed_servers'; proxyRules: string } {
  return v === '' ? { mode: 'system' } : { mode: 'fixed_servers', proxyRules: v }
}
