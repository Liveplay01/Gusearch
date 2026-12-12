// Sites whose video only plays with Widevine (DRM). Pure.
const DRM_SITES: [host: string, name: string][] = [
  ['netflix.com', 'Netflix'],
  ['disneyplus.com', 'Disney+'],
  ['primevideo.com', 'Prime Video'],
  ['max.com', 'Max'],
  ['hbomax.com', 'Max'],
  ['spotify.com', 'Spotify'],
  ['tv.apple.com', 'Apple TV'],
  ['paramountplus.com', 'Paramount+'],
  ['joyn.de', 'Joyn'],
  ['tvnow.de', 'RTL+'],
  ['plus.rtl.de', 'RTL+'],
  ['dazn.com', 'DAZN'],
]

/** Name of the DRM service at `url`, or null. Only the sites that need Widevine to play, not their marketing pages' reach. */
export function drmService(url: string): string | null {
  let host: string
  try { host = new URL(url).hostname.toLowerCase() } catch { return null }
  for (const [h, name] of DRM_SITES) if (host === h || host.endsWith('.' + h)) return name
  return null
}
