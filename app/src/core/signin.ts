// Google refuses sign-in ("This browser or app may not be secure") from a user agent that looks like Chrome but is not
// Chrome, and from disguises such as Firefox. The engine's own one, with its Electron token, is let through. Pure.
// shortcut: Google's rule is undocumented and can change; if sign-in breaks again, test this first.

/** The user agent to present at `url`: the engine's own on Google's sign-in host, or null for the normal one. */
export function signInUa(url: string, engineUa: string): string | null {
  return url.startsWith('https://accounts.google.com/') ? engineUa : null
}
