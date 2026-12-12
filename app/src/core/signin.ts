// Google refuses sign-in from Chromium builds that are not Chrome ("This browser or app may not be secure"). Pure.
// shortcut: a fixed Firefox version and Google's own bot check can still refuse; raise the version when sign-in breaks again.
export const SIGN_IN_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:162.0) Gecko/20100101 Firefox/162.0'

/** The user agent to present at `url`, or null for the normal one. */
export function signInUa(url: string): string | null {
  return url.startsWith('https://accounts.google.com/') ? SIGN_IN_UA : null
}
