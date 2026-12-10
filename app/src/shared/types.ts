// Types shared by main, preload and UI. Types only, no runtime code.
import type { Config, Issue } from '../core/config.ts'
import type { Pin, Space } from '../core/spaces.ts'

export type TabInfo = {
  id: number
  url: string
  title: string
  sleeping: boolean
  audible: boolean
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
  active: number | null; tabs: TabInfo[]; canBack: boolean; canForward: boolean; bookmarked: boolean; zoom: number; blocked: number; split: [number, number] | null }

export type Suggestion = {
  kind: 'go' | 'search' | 'tab' | 'bookmark' | 'history' | 'command'
  title: string
  url: string
  tabId?: number
}

export type BlockInfo = { id: string; name: string; description: string; slot: string; type: string; label: string; category: string; icon: string; url: string; command: string; order: number; builtin: boolean; enabled: boolean; error?: string }

export type ConfigState = { config: Config; issues: Issue[]; text: string; path: string; dark: boolean; platform: string; blocks: BlockInfo[] }

export type SyncStatus = { enabled: boolean; url: string; lastSync: number | null; lastError: string | null; busy: boolean; blocked: ('bookmark' | 'space' | 'pin')[] }

export type PermissionPrompt = { id: number; origin: string; text: string }

export type FindState = { open: boolean; active: number; total: number }

export type Toast = { id: string; text: string; progress?: number; done?: boolean; ok?: boolean; undo?: boolean }

export type Screen = 'browse' | 'command' | 'settings' | 'layout'
export type ScreenEvent = { screen: Screen; prefill?: string }

// Everything the UI may ask main to do. Anything else is rejected in the preload and in main.
export const INVOKE_CHANNELS = [
  'tab:new', 'tab:new-private', 'tab:activate', 'tab:close', 'tab:reopen',
  'space:set', 'space:add', 'space:rename', 'space:remove', 'pin:toggle', 'pin:open', 'pin:remove',
  'nav:go', 'nav:back', 'nav:forward', 'nav:reload', 'nav:stop',
  'screen:set', 'page:rect', 'suggest',
  'find:start', 'find:next', 'find:stop',
  'config:set', 'config:open', 'config:state',
  'bookmark:toggle', 'toast:reveal', 'toast:dismiss', 'history:clear',
  'tab:move', 'lib:list', 'lib:remove', 'block:toggle', 'block:place', 'layout:reset', 'block:new', 'block:open',
  'cmd:run', 'permission:answer', 'perm:list', 'perm:forget', 'favicon:get',
  'sync:status', 'sync:enable', 'sync:now', 'sync:force', 'sync:disable', 'sync:wipe', 'sync:key',
  'menu:tab', 'menu:pin', 'keys:capture', 'custom:open', 'profile:open',
  'ext:list', 'ext:install', 'ext:remove',
  'test:key', // handler exists only when GUS_TEST_PORT is set; in normal runs the call is rejected
] as const
export type InvokeChannel = (typeof INVOKE_CHANNELS)[number]

export const EVENT_CHANNELS = ['tabs', 'screen', 'config', 'find', 'toast', 'fullscreen', 'sidebar', 'sync', 'permission', 'favicon'] as const
export type EventChannel = (typeof EVENT_CHANNELS)[number]
