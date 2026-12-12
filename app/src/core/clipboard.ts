export async function copyToClipboard(write: () => Promise<unknown>): Promise<boolean> {
  try { return await write() !== false } catch { return false }
}
