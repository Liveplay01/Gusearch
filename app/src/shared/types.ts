// Types shared by main, preload and UI. Types only, no runtime code.
import type { Config, Issue } from '../core/config.ts'
import type { Pin, Space } from '../core/spaces.ts'

export type TabInfo = {
  id: number
  url: string
  title: string
  customTitle?: string
  sleeping: boolean
  audible: boolean
  muted?: boolean
  loading: boolean
  spaceId: string
  pinId?: string
  priv: boolean
  keepAwake?: boolean
  error?: { title: string; hint: string }
}

export type TabsState = {
  spaces: Space[]
  pins: Pin[]
  space: string
  active: number | null; tabs: TabInfo[]; canBack: boolean; canForward: boolean; bookmarked: boolean; zoom: number; blocked: number; split: [number, number] | null; splitRatio: number; peekUrl: string | null }

export type Suggestion = {
  kind: 'go' | 'search' | 'tab' | 'bookmark' | 'history' | 'command' | 'calc'
  title: string
  url: string
  tabId?: number
  snippet?: string
  swatch?: string
}

export type BlockInfo = { id: string; name: string; description: string; slot: string; type: string; label: string; category: string; icon: string; url: string; command: string; order: number; builtin: boolean; enabled: boolean; error?: string }

export type ConfigState = { config: Config; issues: Issue[]; text: string; path: string; dark: boolean; platform: string; blocks: BlockInfo[] }

export type SyncStatus = { enabled: boolean; url: string; lastSync: number | null; lastError: string | null; busy: boolean; blocked: ('bookmark' | 'space' | 'pin')[] }

export type PermissionPrompt = { id: number; origin: string; text: string }

export type FindState = { open: boolean; active: number; total: number }

export type Toast = { id: string; text: string; progress?: number; done?: boolean; ok?: boolean; undo?: boolean; saved?: boolean }

export type Screen = 'browse' | 'command' | 'settings' | 'layout'
export type ScreenEvent = { screen: Screen; prefill?: string }

export type SiteInfoState = {
  url: string
  host: string
  secure: boolean
  local: boolean
  blocked: number
  dusk: boolean
  blockerOff: boolean
  jsOff: boolean
}

export type NotesPayload = {
  url: string
  title: string
  pageNote: string
  scratchpad: string
  highlights: { id: string; text: string; note?: string; ts: number }[]
}

// Everything the UI may ask main to do. Anything else is rejected in the preload and in main.
export const INVOKE_CHANNELS = [
  'tab:new', 'tab:new-private', 'tab:activate', 'tab:close', 'tab:reopen', 'tab:mute', 'tab:rename', 'tab:split-with', 'win:min', 'win:max', 'win:close',
  'space:set', 'space:add', 'space:rename', 'space:remove', 'space:isolate', 'pin:toggle', 'pin:open', 'pin:remove',
  'nav:go', 'nav:back', 'nav:forward', 'nav:reload', 'nav:stop',
  'screen:set', 'page:rect', 'suggest', 'split:ratio', 'peek:keep', 'peek:close', 'clipboard:copy', 'ui:top',
  'find:start', 'find:next', 'find:stop',
  'config:set', 'config:open', 'config:state',
  'bookmark:toggle', 'toast:reveal', 'toast:dismiss', 'history:clear',
  'download:reveal', 'tab:move', 'lib:list', 'lib:remove', 'block:toggle', 'block:place', 'layout:reset', 'menu:layout', 'drag:set', 'lib:close', 'block:new', 'block:open',
  'cmd:run', 'permission:answer', 'perm:list', 'perm:forget', 'favicon:get',
  'sync:status', 'sync:enable', 'sync:now', 'sync:force', 'sync:disable', 'sync:wipe', 'sync:key',
  'menu:tab', 'menu:pin', 'keys:capture', 'custom:open', 'profile:open',
  'ext:list', 'ext:install', 'ext:remove',
  'qr:get', 'notes:get', 'notes:save', 'notes:highlight-rm', 'notes:scroll',
  'site:info', 'site:toggle-blocker', 'site:toggle-dusk', 'site:toggle-js', 'site:clear',
  'snap:list', 'snap:save', 'snap:open', 'snap:remove',
  'test:lib', // handler exists only when GUS_TEST_PORT is set: is the library window visible
  'test:key', // handler exists only when GUS_TEST_PORT is set; in normal runs the call is rejected
] as const
export type InvokeChannel = (typeof INVOKE_CHANNELS)[number]

export const EVENT_CHANNELS = ['tabs', 'screen', 'config', 'find', 'toast', 'fullscreen', 'sidebar', 'sync', 'drag', 'permission', 'favicon', 'library', 'window', 'rename', 'qr', 'notes', 'site-info'] as const
export type EventChannel = (typeof EVENT_CHANNELS)[number]
