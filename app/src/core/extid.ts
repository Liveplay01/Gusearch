// Pure helper, kept out of main/extensions.ts so unit tests do not load Electron.
// A Web Store id is 32 letters a-p. Accepts the bare id or any store URL that contains one.
export function parseExtensionId(input: string): string | null {
  const m = /(?:^|[/=])([a-p]{32})(?:[/?#]|$)/.exec(input.trim())
  return m?.[1] ?? null
}

// The id shown by a Web Store detail page (old and new store address); null for every other page. The name in the
// address is ignored: any link can put any word there.
export function storeExtension(url: string): string | null {
  const m = /^https:\/\/(?:chromewebstore\.google\.com|chrome\.google\.com\/webstore)\/detail\/(?:[^/?#]+\/)?([a-p]{32})(?:[/?#]|$)/.exec(url)
  return m?.[1] ?? null
}

