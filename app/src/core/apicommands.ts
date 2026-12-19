// Which palette commands the local API may run. Pure.
// Everything that deletes data, changes the system or opens a dialog the user must answer stays out:
// a script (or an AI) with allow_control can drive the browser, but not wipe it or reconfigure the machine.
export const API_DENIED = new Set([
  'clear_history', 'clear_data', 'clear_site', 'history_hour', 'history_today', 'history_site',
  'import_bookmarks', 'import_cookies', 'import_cookies_firefox', 'import_cookies_extension', 'export_cookies', 'export_bookmarks', 'export_history', 'export_collected', 'export_look', 'import_look',
  'switch_profile', 'manage_profiles', 'default_browser', 'always_on_top', 'toggle_vpn',
  'open_config', 'open_profile', 'show_welcome', 'about', 'check_update', 'add_keyword', 'edit_layout', 'summarize', 'shrink', 'performance', 'today', 'phone', // phone opens the browser to the home network
])

const ACTION_DENIED = new Set(['wipe', 'settings', 'devtools', 'open_file', 'save_page', 'library', 'downloads'])

export type ApiCommand = { id: string; label: string }

/** The commands and shortcut actions a script may run: id plus label, without the denied ones. */
export function apiCommands(all: { id: string; label: string; action?: string }[]): ApiCommand[] {
  return all.filter((c) => !API_DENIED.has(c.id) && !(c.action && ACTION_DENIED.has(c.action)) && !ACTION_DENIED.has(c.id)).map(({ id, label }) => ({ id, label }))
}

export const canRunViaApi = (id: string, all: { id: string; label: string; action?: string }[]): boolean => apiCommands(all).some((c) => c.id === id)
