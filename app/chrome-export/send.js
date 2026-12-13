// Encrypts the cookies with the one-time code from Gusearch and hands them to Gusearch on this computer, nowhere else.
// Whatever else listens on that port cannot read them: the key never travels.

export async function send(code, cookies, fetchFn = fetch) {
  const m = /^\s*(\d{1,5})-([0-9a-f]{64})\s*$/.exec(code)
  if (!m) throw new Error('Das ist kein Code aus Gusearch')
  const raw = Uint8Array.from(m[2].match(/../g), (h) => parseInt(h, 16))
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(cookies)))
  let r
  try { r = await fetchFn(`http://127.0.0.1:${m[1]}/`, { method: 'POST', body: new Blob([iv, box]) }) }
  catch { throw new Error('Gusearch wartet nicht mehr. Dort noch einmal auf „Aus Chrome, Edge, Brave“ klicken.') }
  if (r.status === 403) throw new Error('Falscher Code')
  if (!r.ok) throw new Error('Gusearch konnte die Cookies nicht übernehmen')
  return (await r.json()).ok
}
