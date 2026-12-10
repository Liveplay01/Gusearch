// Types shared by main, preload and UI. Types only, no runtime code.
import type { Config, Issue } from '../core/config.ts'

export type TabInfo = {
  id: number
  url: string
  title: string
  sleeping: boolean
  audible: boolean
  loading: boolean
}

export type TabsState = { active: number | null; tabs: TabInfo[]; canBack: boolean; canForward: boolean; bookmarked: boolean; zoom: number }

export type Suggestion = {
  kind: 'go' | 'search' | 'tab' | 'bookmark' | 'history'
  title: string
  url: string
  tabId?: number
}

export type ConfigState = { config: Config; issues: Issue[]; text: string; path: string }

export type FindState = { open: boolean; active: number; total: number }

export type Toast = { id: string; text: string; progress?: number; done?: boolean; ok?: boolean }

export type Screen = 'browse' | 'command' | 'settings'
export type ScreenEvent = { screen: Screen; prefill?: string }

// Everything the UI may ask main to do. Anything else is rejected in the preload and in main.
export const INVOKE_CHANNELS = [
  'tab:new', 'tab:activate', 'tab:close', 'tab:reopen',
  'nav:go', 'nav:back', 'nav:forward', 'nav:reload', 'nav:stop',
  'screen:set', 'page:rect', 'suggest',
  'find:start', 'find:next', 'find:stop',
  'config:set', 'config:open', 'config:state',
  'bookmark:toggle', 'toast:reveal', 'toast:dismiss', 'history:clear',
] as const
export type InvokeChannel = (typeof INVOKE_CHANNELS)[number]

export const EVENT_CHANNELS = ['tabs', 'screen', 'config', 'find', 'toast', 'fullscreen', 'sidebar'] as const
export type EventChannel = (typeof EVENT_CHANNELS)[number]
