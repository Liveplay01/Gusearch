// Dark pages for sites that have no dark look of their own: the page is inverted, pictures and video are turned back. Pure.
import { hostMatches } from './sites.ts'

const FLIP = 'invert(1) hue-rotate(180deg)'
export const DUSK_CSS = `html { filter: ${FLIP} !important; background: #fff; }
img, picture, video, canvas, svg image, iframe, [style*="background-image"] { filter: ${FLIP} !important; }`

export const duskOn = (hosts: string[], host: string): boolean => hosts.some((h) => hostMatches(host, h))

export function toggleDusk(hosts: string[], host: string): { hosts: string[]; on: boolean } {
  if (duskOn(hosts, host)) return { hosts: hosts.filter((h) => !hostMatches(host, h)), on: false }
  return { hosts: [...hosts, host.toLowerCase()].slice(-500), on: true }
}

/** Chromium's built-in PDF viewer. Its pages are one plugin element: inverting that leaves the toolbar as it is. */
export const PDF_VIEWER = 'chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai/'
export const pdfDarkScript = (on: boolean): string => `(() => { let tries = 0; const go = () => {
  const page = document.querySelector('pdf-viewer')?.shadowRoot?.querySelector('embed')
  if (page) page.style.filter = ${JSON.stringify(on ? 'invert(.9) hue-rotate(180deg)' : '')}
  else if (++tries < 40) setTimeout(go, 100)
}; go() })()`
