// Websites on which the blocker stands down. Pure.
import { hostMatches } from './sites.ts'

export const MAX_EXEMPT = 500

/** The host the person is looking at, lower case and without "www.". Empty when the URL has none. */
export function exemptHost(url: string): string {
  try { return new URL(url).hostname.toLowerCase().replace(/^www\./, '') } catch { return '' }
}

/** True when the page at `topUrl` is on the list. A listed domain covers its subdomains. */
export function isExempt(topUrl: string, hosts: readonly string[]): boolean {
  const h = exemptHost(topUrl)
  return !!h && hosts.some((x) => hostMatches(h, x))
}

/** Adds the host or, when it is there already, removes it. Only plain hostnames are kept. */
export function toggleExempt(hosts: readonly string[], host: string): string[] {
  const h = host.toLowerCase().replace(/^www\./, '')
  if (!/^[a-z0-9.-]+$/.test(h)) return [...hosts]
  return hosts.includes(h) ? hosts.filter((x) => x !== h) : [...hosts, h].slice(-MAX_EXEMPT)
}
