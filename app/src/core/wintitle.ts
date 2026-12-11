// The title of the window, which the taskbar and Alt+Tab show: "Page title – Gusearch". Pure.
const APP = 'Gusearch'

export function windowTitle(tab: { title: string; customTitle?: string; url: string; priv: boolean; sleeping?: boolean } | undefined): string {
  if (!tab) return APP
  if (tab.priv) return `${APP} (privat)` // a private page never names itself outside the window
  const own = (tab.customTitle || tab.title || '').trim().replace(/\s+/g, ' ')
  let host = ''
  try { host = new URL(tab.url).hostname.replace(/^www\./, '') } catch { /* about:blank and the like: no host */ }
  const name = own || host
  if (!name) return APP
  return `${name.length > 70 ? `${name.slice(0, 69)}…` : name} – ${APP}`
}
