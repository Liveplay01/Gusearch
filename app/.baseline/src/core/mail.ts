// mailto: links opened in a webmail. The template is an https address; %s is the recipient, %subject and %body are optional. Pure.
export function validMailTemplate(t: string): boolean {
  return t === '' || (t.startsWith('https://') && t.includes('%s') && t.length <= 500)
}

export function mailUrl(mailto: string, template: string): string | null {
  if (!/^mailto:/i.test(mailto) || !validMailTemplate(template) || template === '') return null
  const rest = mailto.slice(7)
  const q = rest.indexOf('?')
  const dec = (s: string): string => { try { return decodeURIComponent(s.replace(/\+/g, ' ')) } catch { return s } }
  const to = dec(q < 0 ? rest : rest.slice(0, q))
  const params = new URLSearchParams(q < 0 ? '' : rest.slice(q + 1))
  const enc = encodeURIComponent
  // %subject and %body first: "%s" is a prefix of "%subject".
  return template
    .replaceAll('%subject', enc(params.get('subject') ?? ''))
    .replaceAll('%body', enc(params.get('body') ?? ''))
    .replaceAll('%s', enc(to))
}
