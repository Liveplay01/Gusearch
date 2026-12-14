// Password store: asks before saving, fills on a click into the form, encrypted with the Windows account (safeStorage).
// The origin always comes from the sending frame, never from the message. Private tabs have no preload and are refused.
import { BaseWindow, Menu, clipboard, dialog, ipcMain, safeStorage, type IpcMainEvent, type IpcMainInvokeEvent, type Session } from 'electron'
import { readFileSync, statSync } from 'node:fs'
import { dropLogin, loginOrigin, loginsFor, neverFor, parseLoginCsv, parseVault, putLogin, type Login, type Vault } from '../core/passwords.ts'
import type { Data } from './data.ts'
import { askBox } from './menus.ts'

type Host = { data: () => Data; win: () => BaseWindow; isPrivate: (s: Session) => boolean; say: (text: string) => void; enabled: () => boolean }

const FILE = 'passwords.json'
const BITWARDEN = 'nngceckbapebfimnlniiiahkandclblb'
let host: Host
const asking = new Set<string>() // origins with an open question, so one submit does not ask twice

const load = (): Vault => parseVault(host.data().read(FILE))
const save = (v: Vault): void => host.data().write(FILE, JSON.stringify(v, null, 1))
const reveal = async (l: Login): Promise<string | null> => {
  try { return (await safeStorage.decryptStringAsync(Buffer.from(l.secret, 'base64'))).result } catch { return null }
}

function senderOrigin(e: IpcMainEvent | IpcMainInvokeEvent): string | null {
  const frame = e.senderFrame
  if (!host.enabled() || !frame || frame !== e.sender.mainFrame || host.isPrivate(e.sender.session)) return null
  // Bitwarden saves and fills where it runs: a second prompt is noise, and our older copy of a password could be stale.
  if (e.sender.session.extensions.getExtension(BITWARDEN)) return null
  return loginOrigin(frame.url)
}

function pick(logins: Login[]): Promise<Login | null> {
  if (logins.length < 2) return Promise.resolve(logins[0] ?? null)
  return new Promise((resolve) => {
    let chosen: Login | null = null
    const menu = Menu.buildFromTemplate(logins.map((l) => ({ label: l.user || '(ohne Benutzername)', click: () => { chosen = l } })))
    menu.popup({ callback: () => setTimeout(() => resolve(chosen), 50) })
  })
}

async function offer(origin: string, user: string, password: string): Promise<void> {
  const vault = load()
  if (vault.never.includes(origin) || asking.has(origin)) return
  asking.add(origin)
  try {
    if (!await safeStorage.isAsyncEncryptionAvailable()) return
    const old = loginsFor(vault, origin).find((l) => l.user === user)
    if (old && await reveal(old) === password) return
    const { response } = await askBox({
      buttons: ['Speichern', 'Nicht jetzt', 'Nie für diese Seite'], defaultId: 0, cancelId: 1,
      message: old ? 'Gespeichertes Passwort ersetzen?' : 'Passwort speichern?',
      detail: `${user || '(ohne Benutzername)'}\n${origin}`,
    })
    if (response === 0) {
      const secret = (await safeStorage.encryptStringAsync(password)).toString('base64')
      save(putLogin(load(), { origin, user, secret }))
    } else if (response === 2) save(neverFor(load(), origin))
  } finally { asking.delete(origin) }
}

export function setupPasswords(h: Host): void {
  host = h
  ipcMain.handle('pw:fill', async (e) => {
    const origin = senderOrigin(e)
    if (!origin) return null
    const login = await pick(loginsFor(load(), origin))
    const password = login && await reveal(login)
    return login && password !== null ? { user: login.user, password } : null
  })
  ipcMain.on('pw:offer', (e, m: { user?: unknown; password?: unknown }) => {
    const origin = senderOrigin(e)
    if (!origin || typeof m?.user !== 'string' || typeof m.password !== 'string') return
    if (!m.password || m.user.length > 320 || m.password.length > 1000) return
    void offer(origin, m.user, m.password)
  })
}

/** Takes over the CSV file another browser exported. A login that is already saved is replaced. */
export async function importPasswords(): Promise<void> {
  const r = await dialog.showOpenDialog(host.win() as never, { title: 'Passwörter importieren (CSV-Datei aus dem anderen Browser)', properties: ['openFile'], filters: [{ name: 'CSV', extensions: ['csv'] }] })
  const file = r.filePaths[0]
  if (r.canceled || !file) return
  try {
    if (statSync(file).size > 10_000_000) throw new Error('Datei zu groß')
    const found = parseLoginCsv(readFileSync(file, 'utf8'))
    if (!found) throw new Error('Keine Spalten für Adresse, Benutzername und Passwort gefunden')
    if (!await safeStorage.isAsyncEncryptionAvailable()) throw new Error('Windows kann gerade nicht verschlüsseln')
    let vault = load()
    for (const l of found) vault = putLogin(vault, { origin: l.origin, user: l.user, secret: (await safeStorage.encryptStringAsync(l.password)).toString('base64') })
    save(vault)
    host.say(`${found.length} Passwörter importiert. Lösche die CSV-Datei jetzt: darin stehen sie im Klartext`)
  } catch (e) { host.say(`Import fehlgeschlagen: ${e instanceof Error ? e.message : 'Datei nicht lesbar'}`) }
}

/** Menu entry listing what is saved: copy a password or delete a login. */
export function passwordMenu(): Electron.MenuItemConstructorOptions {
  const logins = load().logins.slice().sort((a, b) => a.origin.localeCompare(b.origin) || a.user.localeCompare(b.user))
  const saved: Electron.MenuItemConstructorOptions[] = logins.length ? logins.map((l) => ({
    label: `${new URL(l.origin).host} – ${l.user || '(ohne Benutzername)'}`,
    submenu: [
      { label: 'Passwort kopieren', click: () => void reveal(l).then((p) => { if (p !== null) clipboard.writeText(p) }) },
      { label: 'Löschen', click: () => save(dropLogin(load(), l.origin, l.user)) },
    ],
  })) : [{ label: 'Noch nichts gespeichert', enabled: false }]
  return { label: 'Passwörter', submenu: [{ label: 'Aus CSV-Datei importieren …', click: () => void importPasswords() }, { type: 'separator' }, ...saved] }
}
