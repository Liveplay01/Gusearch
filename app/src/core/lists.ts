// The filter lists of the blocker: where they come from and whether a download looks like one. Pure.
// Used by `npm run lists` at build time and by the running app to keep the lists fresh.

export const LISTS: Record<string, string> = {
  'easylist.txt': 'https://easylist.to/easylist/easylist.txt',
  'easyprivacy.txt': 'https://easylist.to/easylist/easyprivacy.txt',
  'ublock-filters.txt': 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/filters.txt',
  'ublock-privacy.txt': 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/privacy.txt',
  'ublock-cookies.txt': 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/annoyances-cookies.txt', // cookie banners
  'ublock-quick-fixes.txt': 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/quick-fixes.txt', // YouTube and friends, changes often
  'ublock-unbreak.txt': 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/unbreak.txt',
  'ublock-badware.txt': 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/badware.txt',
}

/** Brave's own two lists, for the Brave engine only. */
export const BRAVE_LISTS: Record<string, string> = {
  'brave-unbreak.txt': 'https://raw.githubusercontent.com/brave/adblock-lists/master/brave-unbreak.txt',
  'brave-specific.txt': 'https://raw.githubusercontent.com/brave/adblock-lists/master/brave-lists/brave-specific.txt',
}

/** The code behind `##+js(…)` and `$redirect` rules. It runs inside pages, so it only changes with a release, never at runtime. */
export const RESOURCES_URL = 'https://raw.githubusercontent.com/ghostery/adblocker/master/packages/adblocker/assets/ublock-origin/resources.json'

/** A captive portal or an error page answers with HTML: that must never replace a list. */
export const looksLikeList = (text: string): boolean => text.length > 1000 && /^(!|\[Adblock)/.test(text.trimStart())

const DAY = 86_400_000
/** True when the engine in use (built at `builtAt`) is older than two days. */
export const listsDue = (builtAt: number, now: number): boolean => now - builtAt > 2 * DAY
