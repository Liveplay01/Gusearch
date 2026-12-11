// What the command line of a second start (or the first one) asks us to open. Pure except for the injected file check.
import { pathToFileURL } from 'node:url'

// Files the system hands to its default browser: web documents, PDFs and pictures.
const OPENABLE = /\.(html?|xhtml|mhtml?|pdf|svg|webp|png|jpe?g|gif|avif)$/i

export function urlsFromArgv(argv: string[], fileExists: (path: string) => boolean = () => true): string[] {
  const out: string[] = []
  for (const raw of argv) {
    const a = raw.trim().replace(/^"(.*)"$/, '$1')
    if (!a || a.startsWith('-')) continue
    if (/^https?:\/\//i.test(a)) { out.push(a); continue }
    if (/^file:\/\//i.test(a)) { out.push(a); continue }
    // An absolute path (C:\x\a.html or /home/a.pdf), never a relative one: electron's own arguments look like those.
    if (/^([a-z]:[\\/]|\\\\|\/)/i.test(a) && OPENABLE.test(a) && fileExists(a)) out.push(pathToFileURL(a).href)
  }
  return out
}
