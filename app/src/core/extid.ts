// Pure helper, kept out of main/extensions.ts so unit tests do not load Electron.
// A Web Store id is 32 letters a-p. Accepts the bare id or any store URL that contains one.
export function parseExtensionId(input: string): string | null {
  const m = /(?:^|[/=])([a-p]{32})(?:[/?#]|$)/.exec(input.trim())
  return m?.[1] ?? null
}

