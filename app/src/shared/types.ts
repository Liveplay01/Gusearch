// Types shared by main, preload and UI. Types only, no runtime code.
import type { Config, Issue } from '../core/config.ts'
import type { Pin, Space } from '../core/spaces.ts'
import type { StartLink } from '../core/start.ts'
import type { TabGroup } from '../core/groups.ts'
import type { VpnState } from '../core/vpn.ts'
import type { Profile } from '../core/profiles.ts'
import type { CollectedRow } from '../core/collected.ts'

import type { Note } from '../core/notes.ts'
import type { RepairId, RepairItem, RepairState } from '../core/repair.ts'
export type { Note, RepairId, RepairItem, RepairState }

export type TabInfo = {
  id: number
  url: string
  title: string
  customTitle?: string
  sleeping: boolean
  audible: boolean
  muted?: boolean
  loading: boolean
  claude?: 'open' | 'working' // Claude for Chrome: its side panel belongs to the tab, or it is driving it
  spaceId: string
  pinId?: string
  groupId?: string
  priv: boolean
  keepAwake?: boolean
  paged?: true // a note tab drawn by a page of its own (main/notepage.ts), over the shell
  pdf?: true // a PDF in our view: the shell puts the notebook and its notes beside it
  themeColor?: string
  error?: { title: string; hint: string; bypass?: 'cert' | 'http' | 'breathe'; wait?: number } // breathe: the pause before a chosen website, `wait` seconds
  age?: 1 | 2 | 3 // not looked at for a while: it fades
  unsafeCert?: boolean // the certificate is bad and was let through: not to be shown as secure
}

/** An entry of the notebook's right-click menu (ui/notesmenu.ts → main/notesmenu.ts). */
export type NoteMenuItem = 'sep' | { label: string; id?: string; enabled?: boolean; sub?: NoteMenuItem[] }

/** What the sidebar lets the person drag, and where it can land. */
export type DragItem = { kind: 'tab'; id: number } | { kind: 'pin'; id: string } | { kind: 'folder'; path: string[] } | { kind: 'group'; id: string }
export type DropTarget = { zone: 'essential'; before?: string } | { zone: 'pinned'; folder: string[]; before?: string } | { zone: 'tabs'; before?: number; group?: string }

export type TabsState = {
  priv: boolean // a private window
  spaces: Space[]
  pins: Pin[]
  groups: TabGroup[]
  space: string
  active: number | null; tabs: TabInfo[]; canBack: boolean; canForward: boolean; bookmarked: boolean; notes: number; zoom: number; blocked: number; split: [number, number] | null; splitRatio: number; peekUrl: string | null
  media: { id: number; playing: boolean } | null } // the background tab the sidebar's mini player controls

export type Suggestion = {
  kind: 'go' | 'search' | 'tab' | 'bookmark' | 'history' | 'command' | 'calc' | 'note'
  noteId?: string // a kept note of a page: the hit opens the page with that note beside it
  pinId?: string // a pinned page: the hit goes to its tab
  title: string
  url: string
  tabId?: number
  snippet?: string
  swatch?: string
  /** Inline completion: the text the address field fills in, the typed part kept as typed. */
  fill?: string
}

export type BlockInfo = { id: string; name: string; description: string; slot: string; type: string; label: string; category: string; icon: string; url: string; command: string; order: number; builtin: boolean; enabled: boolean; error?: string }

export type ConfigState = { config: Config; issues: Issue[]; text: string; path: string; dark: boolean; platform: string; blocks: BlockInfo[]; glass: boolean; glassStyle: 'solid' | 'aero' | 'mica' | 'acrylic'; vpn: VpnState } // glassStyle: the active native glass mode

export type { StartLink }
export type StartData = { links: StartLink[]; bg: string | null } // bg: data URL of the chosen background picture
/** One row of a menu the shell draws (see main/menus.ts and ui/menu.ts). `id` is 0 for separators. */
export type MenuNode = { id: number; type: 'normal' | 'checkbox' | 'radio' | 'separator' | 'submenu'; label: string; enabled: boolean; checked: boolean; accel?: string; submenu?: MenuNode[]; tile?: string; sub?: string }
export type ShelfItem = { title: string; url: string; note: string }
export type Shelf = { later: ShelfItem[]; closed: ShelfItem[] }
export type ApiInfo = { enabled: boolean; url: string; token: string; mcp: string; debugUrl: string }

export type SyncGroup = 'bookmarks' | 'spaces' | 'sessions' | 'notes' | 'history' | 'passwords' | 'extensions' | 'appearance' | 'start' | 'tabs' | 'keys' | 'search' | 'privacy'
export type SyncStatus = { groups: SyncGroup[]; enabled: boolean; url: string; lastSync: number | null; lastError: string | null; busy: boolean; blocked: ('bookmark' | 'space' | 'pin' | 'snapshot' | 'note' | 'history' | 'password' | 'ext' | 'file')[] }

export type ProfileState = { active: Profile; list: Profile[]; defaultId: string }

// Auto-update status shown in Settings > Über. "off" is the normal state outside an installed build.
export type UpdateState = {
  phase: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'none' | 'error' | 'off'
  current: string
  version: string
  percent: number
  message: string
  notes: string // plain-text release notes of the new version, may be empty
  packaged: boolean
  auto: boolean
}

// Windows keeps the real choice in UserChoice, so status reads that instead of trusting our own registration.
export type DefaultBrowserState = {
  platform: string
  packaged: boolean
  registered: boolean
  http: string | null
  https: string | null
  isDefault: boolean
  canSet: boolean
}

export type PermissionPrompt = { id: number; origin: string; text: string; install?: boolean; perm?: string } // install: an extension offer; text is then the whole question

export type FindState = { open: boolean; active: number; total: number; focus?: boolean } // focus: asked for again (Ctrl+F), take the field

export type Toast = { id: string; text: string; progress?: number; pausable?: boolean; paused?: boolean; open?: string; done?: boolean; ok?: boolean; undo?: boolean; saved?: boolean; cancellable?: boolean; speed?: number; stay?: boolean; gone?: boolean } // speed: bytes a second of a running download
export type { CollectedRow }

export type Screen = 'browse' | 'command' | 'settings' | 'layout' | 'notes'
export type HomeState = { phase: 'loading' | 'live' | 'error'; text?: string } // the person's website on the start page (main/homecard.ts)
export type ScreenEvent = { screen: Screen; prefill?: string }

export type SiteInfoState = {
  url: string
  host: string
  secure: boolean
  local: boolean
  blocked: number
  blockedHosts: { host: string; count: number }[]
  hiddenElements: number
  zoom: number
  dusk: boolean
  blockerOff: boolean // switched off for the whole browser
  blockerSiteOff: boolean // switched off for this website only
  jsOff: boolean
  keepAwake: boolean
  noHistory: boolean
  permissions: { label: string; decision: 'allow' | 'deny' }[]
}

// A note as the notebook lists it: no full text, so the list stays small.
export type NoteRow = { id: string; title: string; preview: string; image?: string; url?: string; folder?: string; updated: number; hit: boolean }
export type NotesPayload = {
  url: string
  title: string
  notes: Note[] // of this page, oldest first
  focus?: string // the note to put the caret in
}

// Everything the UI may ask main to do. Anything else is rejected in the preload and in main.
export const INVOKE_CHANNELS = [
  'cert:open', 'breathe:go', 'breathe:no', 'ui:used', 'perf:snapshot', 'perf:sleep', 'site:facts', 'tab:new', 'tab:new-private', 'tab:hint', 'tab:warm', 'tab:activate', 'tab:close', 'tab:unload', 'folder:look', 'notes:menu', 'notes:edit', 'notes:tops', 'tab:reopen', 'tab:mute', 'media:toggle', 'tab:rename', 'tab:rename-start', 'pin:rename-start', 'pin:home','tab:split-with', 'win:min', 'win:max', 'win:close', 'win:new',
  'space:set', 'space:menu', 'space:add', 'space:rename', 'space:remove', 'space:isolate', 'space:color', 'space:search-engine', 'space:sleep-after', 'pin:toggle', 'pin:open', 'pin:remove', 'pin:rename', 'folder:rename', 'menu:folder', 'item:move',
  'nav:go', 'nav:back', 'nav:forward', 'nav:reload', 'nav:stop',
  'screen:set', 'page:rect', 'home:rect', 'home:reload', 'home:open', 'suggest', 'split:ratio', 'peek:keep', 'peek:close', 'clipboard:copy', 'ui:top', 'ui:float', 'shield:menu', 'toast:paint',
  'find:start', 'find:next', 'find:stop', 'sidebar:hidden',
  'config:set', 'config:open', 'config:state',
  'bookmark:toggle', 'toast:reveal', 'toast:open-file', 'ui:focus', 'toast:dismiss', 'toast:pause', 'toast:cancel', 'toast:open', 'history:clear', 'menu:history',
  'download:reveal', 'tab:move', 'tab:group', 'group:toggle', 'group:rename', 'group:menu', 'lib:list', 'lib:remove', 'block:toggle', 'block:place', 'layout:reset', 'menu:layout', 'drag:set', 'lib:close', 'block:new', 'block:open',
  'cmd:run', 'permission:answer', 'perm:list', 'perm:forget', 'favicon:get',
  'sync:status', 'sync:enable', 'sync:now', 'sync:force', 'sync:group', 'sync:disable', 'sync:wipe', 'sync:key', 'sync:takeover',
  'menu:tab', 'menu:tab-list', 'menu:pin', 'menu:address', 'menu:start', 'menu:start-link', 'keys:capture', 'custom:open', 'profile:open',
  'ext:list', 'ext:install', 'ext:remove', 'ext:enable', 'ext:details', 'ext:options', 'ext:store', 'ext:update', 'ext:auto', 'side:width',
  'menu:main', 'menu:shell', 'menu:pick', 'ask:pick', 'widgets:data', 'widgets:read-done', 'widgets:task-done', 'widgets:stored', 'widgets:store', 'weather:get', 'start:get', 'start:shelf', 'tab:card', 'stats:get', 'import:detect', 'import:run', 'cookies:ext-start', 'cookies:ext-wait', 'cookies:ext-folder', 'welcome:state', 'welcome:done', 'start:links-set', 'start:pick-image', 'start:clear-image', 'api:info', 'api:rotate', 'peek:open',
  'qr:get', 'phone:stop', 'notes:get', 'notes:list', 'notes:read', 'notes:put', 'notes:meta', 'notes:image', 'notes:typing', 'notes:remove', 'notes:scroll', 'notes:new', 'notes:open', 'notes:shot', 'notes:shot-data', 'notes:copy', 'notes:export', 'collected:list',
  'site:info', 'site:toggle-blocker', 'site:toggle-dusk', 'site:toggle-js', 'site:set-zoom', 'site:toggle-awake', 'site:toggle-history', 'site:clear-permissions', 'site:clear',
  'profile:state', 'profile:menu', 'profile:create', 'profile:rename', 'profile:color', 'profile:switch', 'profile:remove',
  'update:state', 'update:check', 'update:install', 'default:status', 'default:open', 'repair:scan', 'repair:run',
  'snap:list', 'snap:save', 'snap:open', 'snap:remove',
  'test:hung', 'test:blank-tab', 'test:image', 'test:task', 'test:highlight', 'test:page-click', // handler exists only when GUS_TEST_PORT is set: opens a blank tab
  'test:essential', // handler exists only when GUS_TEST_PORT is set: turns a pin into an essential and back
  'test:external', // handler exists only when GUS_TEST_PORT is set: the last link that asked to open another app
  'test:lib', // handler exists only when GUS_TEST_PORT is set: is the library window visible
  'test:key', // handler exists only when GUS_TEST_PORT is set; in normal runs the call is rejected
] as const
export type InvokeChannel = (typeof INVOKE_CHANNELS)[number]

export const EVENT_CHANNELS = ['home', 'side-panel', 'settings-page', 'toast-act', 'tabs', 'screen', 'settings-page', 'config', 'find', 'toast', 'fullscreen', 'sidebar', 'focus', 'focus-set', 'sync', 'drag', 'permission', 'favicon', 'library', 'window', 'rename', 'group-rename', 'qr', 'notes', 'notes-changed', 'pin-rename', 'folder-rename', 'site-info', 'profile', 'update', 'welcome', 'near', 'reveal', 'widevine', 'arm-bar', 'menu:show', 'ask:show', 'cookie-guide', 'widgets-synced', 'settings-back'] as const
export type EventChannel = (typeof EVENT_CHANNELS)[number]

export type ExtInfo = { id: string; name: string; version: string; action: boolean; enabled: boolean; builtin: boolean } // action: it has a toolbar button, so it can be pinned
export type ExtDetails = { permissions: string[]; sites: string[]; shortcuts: { key: string; what: string }[]; options: boolean }

// What the page of a note tab may call and hear (preload/note.ts): the notebook, nothing else.
export const NOTE_INVOKE = ['notes:menu', 'notes:edit', 'notes:shot-data', 'notes:image', 'notes:put', 'notes:typing', 'notes:list', 'notes:read', 'notes:open', 'notes:new', 'notes:scroll', 'notes:meta', 'notes:remove', 'notes:copy', 'notes:export', 'nav:go'] as const
export const NOTE_EVENTS = ['config', 'notes-changed', 'notes', 'note-show'] as const
