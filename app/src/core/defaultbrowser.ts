// Default browser status. Windows stores the person's real choice in UserChoice; our own registration only makes
// Gusearch an option. Pure parsing here, the registry reads happen in main.
import type { DefaultBrowserState } from '../shared/types.ts'

export const PROGID = 'GusearchURL'
export const HTML_PROGID = 'GusearchHTML'

// `reg query ... /v ProgId` prints "    ProgId    REG_SZ    ChromeHTML". Missing values print an error instead.
export function parseUserChoice(output: string): string | null {
  const m = /ProgId\s+REG_SZ\s+(\S+)/i.exec(output)
  return m ? m[1]! : null
}

// http and https must both point at us; one is not enough to call Gusearch the default browser.
export function isGusearchDefault(http: string | null, https: string | null): boolean {
  return http === PROGID && https === PROGID
}

// Windows updates and other programs can put their own browser back. We remember that Gusearch was the default and
// speak up once when it no longer is. Becoming the default again clears nothing; only the warning resets the memory.
export function resetTrap(wasDefault: boolean, isDefault: boolean): { remember: boolean; warn: boolean } {
  if (isDefault) return { remember: true, warn: false }
  return { remember: false, warn: wasDefault }
}

export function defaultState(p: Partial<DefaultBrowserState> & Pick<DefaultBrowserState, 'platform' | 'packaged'>): DefaultBrowserState {
  return {
    registered: false, http: null, https: null, isDefault: false, canSet: p.platform === 'win32' && p.packaged,
    ...p,
  }
}
