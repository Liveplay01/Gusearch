// Search engines offered as a pick list in the settings. `url` is what [search] engine holds; %s is the query. Pure data.
export type EnginePreset = { id: string; name: string; url: string }

export const ENGINES: readonly EnginePreset[] = [
  { id: 'duckduckgo', name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
  { id: 'google', name: 'Google', url: 'https://www.google.com/search?q=%s' },
  { id: 'bing', name: 'Bing', url: 'https://www.bing.com/search?q=%s' },
  { id: 'brave', name: 'Brave Search', url: 'https://search.brave.com/search?q=%s' },
  { id: 'ecosia', name: 'Ecosia', url: 'https://www.ecosia.org/search?q=%s' },
  { id: 'startpage', name: 'Startpage', url: 'https://www.startpage.com/do/search?q=%s' },
  { id: 'qwant', name: 'Qwant', url: 'https://www.qwant.com/?q=%s' },
  { id: 'kagi', name: 'Kagi', url: 'https://kagi.com/search?q=%s' },
  { id: 'mojeek', name: 'Mojeek', url: 'https://www.mojeek.com/search?q=%s' },
  { id: 'yahoo', name: 'Yahoo', url: 'https://search.yahoo.com/search?p=%s' },
  { id: 'perplexity', name: 'Perplexity', url: 'https://www.perplexity.ai/search?q=%s' },
  { id: 'wikipedia', name: 'Wikipedia', url: 'https://de.wikipedia.org/w/index.php?search=%s' },
]

/** The preset whose address equals `url`, or undefined for a custom engine. */
export const engineByUrl = (url: string): EnginePreset | undefined => ENGINES.find((e) => e.url === url)
