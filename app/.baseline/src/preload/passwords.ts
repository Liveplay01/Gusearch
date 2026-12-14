// Frame preload for the password store. Runs in the isolated world: the page cannot call these channels.
// Filling needs a real click (a script cannot fake `isTrusted`), so a page cannot pull a saved password by itself.
// shortcut: main frame only, and no filling on keyboard focus. Widen it when a real login form needs that.
import { ipcRenderer } from 'electron'

const TEXT = new Set(['text', 'email', 'tel'])
const shown = (i: HTMLInputElement): boolean => i.getClientRects().length > 0

const passwordFields = (): HTMLInputElement[] => [...document.querySelectorAll<HTMLInputElement>('input[type=password]')].filter(shown)

function userField(password: HTMLInputElement | undefined): HTMLInputElement | undefined {
  const all = [...(password?.form ?? document).querySelectorAll<HTMLInputElement>('input')]
  const before = password ? all.slice(0, all.indexOf(password)).reverse() : all
  return before.find((i) => TEXT.has(i.type) && shown(i))
}

// Two-step logins (Google, Microsoft) keep the address in a hidden field on the password page.
const userName = (password: HTMLInputElement): string =>
  userField(password)?.value || document.querySelector<HTMLInputElement>('input[autocomplete~=username], input[type=email], input[name=identifier]')?.value || ''

let sent = ''
// `later`: a button click may only be "show password". Read now, send if the field is still a password field.
function offer(later = false): void {
  const field = passwordFields().filter((i) => i.value).pop() // sign-up and change forms: the last one is the new password
  if (!field) return
  const login = { user: userName(field), password: field.value }
  const send = (): void => {
    const key = JSON.stringify(login)
    if (field.type !== 'password' || key === sent) return
    sent = key
    ipcRenderer.send('pw:offer', login)
  }
  if (later) setTimeout(send, 100)
  else send()
}

function set(input: HTMLInputElement, value: string): void {
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

async function fill(clicked: HTMLInputElement): Promise<void> {
  const password = passwordFields()[0]
  if (!password || password.value || (clicked !== password && clicked !== userField(password))) return
  const login = await ipcRenderer.invoke('pw:fill') as { user: string; password: string } | null
  if (!login || password.value) return
  const user = userField(password)
  if (user && login.user && !user.value) set(user, login.user)
  set(password, login.password)
}

const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1'
if (process.isMainFrame && (location.protocol === 'https:' || local)) {
  addEventListener('click', (e) => {
    if (!e.isTrusted) return
    const t = e.composedPath()[0]
    if (t instanceof HTMLInputElement) void fill(t)
    else if (t instanceof Element && t.closest('button, input[type=submit], [role=button]')) offer(true)
  }, true)
  addEventListener('keydown', (e) => { if (e.isTrusted && e.key === 'Enter') offer() }, true)
  addEventListener('submit', () => offer(), true)
}
