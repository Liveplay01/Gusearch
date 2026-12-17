// "Look teilen": the whole look of the browser as one JSON file: appearance settings, a theme, custom CSS and blocks.
// A file from someone else is data, not code: CSS may not load anything from the network, every setting is checked again by the config loader.
import { parseBlock, validId } from './blocks.ts'

export const LOOK_KEYS = ['theme', 'accent', 'accent_from_page', 'sidebar_tint', 'style', 'icon', 'tab_radius', 'layout', 'density', 'ui_scale', 'sidebar_width', 'dark_from', 'dark_until', 'liquid', 'hide_controls', 'collapse_bar', 'scroll_hide_bar'] as const
export type LookPack = {
  format: 'gusearch-look'
  version: 1
  name: string
  appearance: Record<string, string | number | boolean>
  startBackground?: string
  theme?: { name: string; css: string }
  customCss?: string
  blocks: { id: string; toml: string }[]
  styles?: string[] // ids of the style blocks that were switched on, built-in ones included: they are part of the look
}

const MAX_CSS = 60_000
const MAX_BLOCKS = 40
/** CSS from a shared file: no @import, no url() to anything but data:, no scripts. */
export const safeLookCss = (css: string): boolean => css.length <= MAX_CSS && !/@import/i.test(css) && !/url\(\s*['"]?(?!data:)/i.test(css) && !/expression\(|javascript:|<\/?script/i.test(css)

export function packLook(i: { name: string; appearance: Record<string, unknown>; startBackground?: string; theme?: { name: string; css: string }; customCss?: string; blocks?: { id: string; toml: string }[]; styles?: string[] }): LookPack {
  const appearance: LookPack['appearance'] = {}
  for (const k of LOOK_KEYS) { const v = i.appearance[k]; if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') appearance[k] = v }
  return {
    format: 'gusearch-look', version: 1, name: i.name.slice(0, 60) || 'Mein Look', appearance,
    ...(i.startBackground && i.startBackground !== 'image' ? { startBackground: i.startBackground } : {}),
    ...(i.theme && i.theme.css.trim() ? { theme: i.theme } : {}),
    ...(i.customCss?.trim() ? { customCss: i.customCss } : {}),
    blocks: (i.blocks ?? []).slice(0, MAX_BLOCKS),
    ...(i.styles ? { styles: i.styles.slice(0, MAX_BLOCKS) } : {}),
  }
}

export type Unpacked = { ok: true; pack: LookPack; summary: string } | { ok: false; error: string }

export function unpackLook(text: string): Unpacked {
  let o: Record<string, unknown>
  try { o = JSON.parse(text) as Record<string, unknown> } catch { return { ok: false, error: 'Keine gültige Look-Datei (JSON)' } }
  if (!o || o.format !== 'gusearch-look' || o.version !== 1) return { ok: false, error: 'Das ist keine Gusearch-Look-Datei' }
  const appearance: LookPack['appearance'] = {}
  const a = (o.appearance && typeof o.appearance === 'object' ? o.appearance : {}) as Record<string, unknown>
  for (const k of LOOK_KEYS) { const v = a[k]; if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') appearance[k] = v }
  const pack: LookPack = { format: 'gusearch-look', version: 1, name: typeof o.name === 'string' ? o.name.slice(0, 60) : 'Look', appearance, blocks: [] }
  if (typeof o.startBackground === 'string' && /^[a-z]{2,12}$/.test(o.startBackground) && o.startBackground !== 'image') pack.startBackground = o.startBackground
  if (o.theme && typeof o.theme === 'object') {
    const t = o.theme as { name?: unknown; css?: unknown }
    if (typeof t.name !== 'string' || !/^[\w-]{1,40}$/.test(t.name) || typeof t.css !== 'string') return { ok: false, error: 'Theme: ungültiger Name oder Inhalt' }
    if (!safeLookCss(t.css)) return { ok: false, error: 'Das Theme lädt etwas aus dem Netz (@import oder url) oder ist zu groß. Abgelehnt' }
    pack.theme = { name: t.name, css: t.css }
  }
  if (typeof o.customCss === 'string' && o.customCss.trim()) {
    if (!safeLookCss(o.customCss)) return { ok: false, error: 'Das eigene CSS lädt etwas aus dem Netz oder ist zu groß. Abgelehnt' }
    pack.customCss = o.customCss
  }
  if (Array.isArray(o.blocks)) {
    for (const b of o.blocks.slice(0, MAX_BLOCKS) as { id?: unknown; toml?: unknown }[]) {
      if (typeof b?.id !== 'string' || typeof b?.toml !== 'string' || !validId(b.id) || b.toml.length > 8000) return { ok: false, error: 'Ein Baustein in der Datei ist ungültig' }
      const r = parseBlock(b.id, b.toml)
      if (r.error) return { ok: false, error: `Baustein ${b.id}: ${r.error}` }
      pack.blocks.push({ id: b.id, toml: b.toml })
    }
  }
  if (Array.isArray(o.styles)) pack.styles = o.styles.slice(0, MAX_BLOCKS).filter((x): x is string => typeof x === 'string' && validId(x))
  const bits = [`${Object.keys(appearance).length} Einstellungen`, pack.theme ? `Theme „${pack.theme.name}“` : '', pack.customCss ? 'eigenes CSS' : '', pack.blocks.length ? `${pack.blocks.length} Bausteine` : ''].filter(Boolean)
  return { ok: true, pack, summary: bits.join(', ') }
}
