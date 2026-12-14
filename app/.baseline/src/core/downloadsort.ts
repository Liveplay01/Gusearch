// Sorting downloads into folders by kind (downloads.sort): Bilder, Dokumente, Archive, Programme, Audio, Video. Pure.
import { extname } from 'node:path'

const KINDS: Record<string, string[]> = {
  Bilder: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'avif', 'heic', 'tif', 'tiff', 'ico', 'raw'],
  Dokumente: ['pdf', 'doc', 'docx', 'odt', 'rtf', 'txt', 'md', 'xls', 'xlsx', 'ods', 'csv', 'ppt', 'pptx', 'odp', 'epub', 'json', 'xml'],
  Archive: ['zip', '7z', 'rar', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'iso'],
  Programme: ['exe', 'msi', 'msix', 'dmg', 'pkg', 'deb', 'rpm', 'appimage', 'apk', 'bat', 'ps1'],
  Audio: ['mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac', 'opus'],
  Video: ['mp4', 'mkv', 'webm', 'mov', 'avi', 'wmv', 'm4v'],
}
const BY_EXT = new Map<string, string>(Object.entries(KINDS).flatMap(([folder, exts]) => exts.map((e) => [e, folder] as const)))

/** The folder name for a file: by its ending, "Sonstiges" for what is unknown. */
export function kindFolder(fileName: string): string {
  return BY_EXT.get(extname(fileName).slice(1).toLowerCase()) ?? 'Sonstiges'
}
