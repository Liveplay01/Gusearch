// File names that come from a server are untrusted. Pure.
import { basename, extname } from 'node:path'

// Windows hands these names to a device, not a file.
const RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\..*)?$/i
// Invisible and direction-changing characters: "invoice\u202Efdp.exe" would show as "invoiceexe.pdf".
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g
const MAX_NAME = 150

/** No path, no reserved or invisible characters, no trailing dots or spaces, no device names, a sane length with the extension kept. */
export function safeName(raw: string): string {
  let n = basename(raw).replace(INVISIBLE, '').replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '_').replace(/[. ]+$/, '').replace(/^ +/, '')
  if (n.length > MAX_NAME) {
    const ext = extname(n)
    const keep = ext.length <= 20 ? ext : ''
    n = n.slice(0, MAX_NAME - keep.length).replace(/[. ]+$/, '') + keep
  }
  if (RESERVED.test(n)) n = `_${n}`
  return n || 'download'
}
