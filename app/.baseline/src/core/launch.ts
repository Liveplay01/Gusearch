// What the command line of a second start (or the first one) asks us to open. Pure except for the injected file check.
import { pathToFileURL } from 'node:url'

// Files the system hands to its default browser: web documents, PDFs and pictures.
const OPENABLE = /\.(html?|xhtml|mhtml?|pdf|svg|webp|png|jpe?g|gif|avif)$/i

export const MAX_LAUNCH_URLS = 20

export function urlsFromArgv(argv: string[], fileExists: (path: string) => boolean = () => true): string[] {
  const out: string[] = []
  for (const raw of argv) {
    if (out.length >= MAX_LAUNCH_URLS) break // a command line with hundreds of links is a mistake or an attack, not a wish
    const a = raw.trim().replace(/^"(.*)"$/, '$1')
    if (!a || a.startsWith('-') || out.includes(a)) continue
    if (/^https?:\/\//i.test(a)) { out.push(a); continue }
    if (/^file:\/\//i.test(a)) { out.push(a); continue }
    // An absolute path (C:\x\a.html or /home/a.pdf), never a relative one: electron's own arguments look like those.
    if (/^([a-z]:[\\/]|\\\\|\/)/i.test(a) && OPENABLE.test(a) && fileExists(a)) out.push(pathToFileURL(a).href)
  }
  return out
}

export type LaunchOptions = { priv: boolean; space: string; newTab: boolean }

/** Switches of the command line: --private, --space=Name (or --space Name), --new-tab. Unknown switches are ignored. */
export function launchOptions(argv: string[]): LaunchOptions {
  const o: LaunchOptions = { priv: false, space: '', newTab: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!.trim().replace(/^"(.*)"$/, '$1')
    if (a === '--private') o.priv = true
    else if (a === '--new-tab') o.newTab = true
    else if (a.startsWith('--space=')) o.space = a.slice(8).trim().slice(0, 24)
    else if (a === '--space' && argv[i + 1] && !argv[i + 1]!.startsWith('-')) { o.space = argv[i + 1]!.trim().replace(/^"(.*)"$/, '$1').slice(0, 24); i++ }
  }
  return o
}

/** The jump list entries (Windows taskbar right-click): new tab, private tab and one per space. */
export function jumpTasks(spaces: { name: string }[], exe: string): { program: string; arguments: string; title: string; description: string; iconPath: string; iconIndex: number }[] {
  const t = (args: string, title: string, description: string) => ({ program: exe, arguments: args, title, description, iconPath: exe, iconIndex: 0 })
  return [
    t('--new-tab', 'Neuer Tab', 'Öffnet einen neuen Tab'),
    t('--private', 'Privates Fenster', 'Öffnet ein privates Fenster'),
    ...spaces.slice(0, 8).map((s) => t(`"--space=${s.name.replace(/"/g, '')}"`, `Space: ${s.name}`, `Öffnet einen neuen Tab im Space ${s.name}`)),
  ]
}
