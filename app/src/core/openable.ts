// What a finished download may open with one click: files that are only shown or played. Programs, scripts, web pages and
// macro documents are never started from the browser, they are shown in the folder. Pure.
export const canOpen = (name: string): boolean => /\.(pdf|txt|md|csv|png|jpe?g|gif|webp|bmp|mp3|m4a|wav|ogg|flac|mp4|mkv|webm|mov|docx|xlsx|pptx|odt|ods|odp|zip)$/i.test(name)

/** "850 KB/s" or "2.4 MB/s"; nothing while no speed is known. */
export function formatSpeed(bytes: number | undefined, locale?: string): string {
  if (!bytes || bytes < 1) return ''
  return bytes < 1024 ** 2 ? `${Math.max(1, Math.round(bytes / 1024))} KB/s` : `${(bytes / 1024 ** 2).toLocaleString(locale, { maximumFractionDigits: 1 })} MB/s`
}
