// End-to-end encryption for sync. The key never leaves the device; the server sees opaque ids and blobs. Node crypto only.
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto'

export type Keys = { enc: Buffer; idKey: Buffer; token: string }

export function newKey(): string {
  return randomBytes(32).toString('base64url')
}

export function deriveKeys(key: string): Keys {
  const raw = Buffer.from(key.trim(), 'base64url')
  if (raw.length !== 32) throw new Error('Ungültiger Sync-Schlüssel')
  const k = (info: string) => Buffer.from(hkdfSync('sha256', raw, Buffer.alloc(0), info, 32))
  // Three independent keys from one secret: content, id hiding, and the login token for the server.
  return { enc: k('gusearch-sync-enc'), idKey: k('gusearch-sync-id'), token: k('gusearch-sync-auth').toString('base64url') }
}

export function opaqueId(keys: Keys, recordId: string): string {
  return createHmac('sha256', keys.idKey).update(recordId).digest('hex')
}

export function encrypt(keys: Keys, value: unknown): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', keys.enc, iv)
  const ct = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()])
  return Buffer.concat([iv, ct, c.getAuthTag()]).toString('base64url')
}

// Throws when the blob was changed or the key is wrong (GCM tag check).
export function decrypt<T = unknown>(keys: Keys, blob: string): T {
  const b = Buffer.from(blob, 'base64url')
  if (b.length < 29) throw new Error('Datensatz zu kurz')
  const d = createDecipheriv('aes-256-gcm', keys.enc, b.subarray(0, 12))
  d.setAuthTag(b.subarray(b.length - 16))
  return JSON.parse(Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()]).toString('utf8')) as T
}
