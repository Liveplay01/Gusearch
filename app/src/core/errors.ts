// Plain-language page load errors. Pure.
/** Errors where the page itself may be gone or the server down: an archived copy can help. Not for "no internet", certificates or the blocker. */
export const offersArchive = (title: string): boolean => ['Seite nicht erreichbar', 'Adresse nicht gefunden', 'Verbindung abgelehnt', 'Zeitüberschreitung', 'Verbindung abgebrochen', 'Verbindungsfehler', 'Antwort nicht lesbar'].includes(title)

export function friendlyError(desc: string): { title: string; hint: string } {
  const d = desc.toUpperCase()
  if (d.includes('NAME_NOT_RESOLVED')) return { title: 'Adresse nicht gefunden', hint: 'Prüfe die Schreibweise oder deine Verbindung.' }
  if (d.includes('INTERNET_DISCONNECTED') || d.includes('NETWORK_CHANGED')) return { title: 'Keine Internetverbindung', hint: 'Verbinde dich mit dem Netz und versuche es erneut.' }
  if (d.includes('CONNECTION_REFUSED')) return { title: 'Verbindung abgelehnt', hint: 'Der Server nimmt keine Verbindung an.' }
  if (d.includes('TIMED_OUT')) return { title: 'Zeitüberschreitung', hint: 'Der Server antwortet nicht.' }
  if (d.includes('CONNECTION_RESET') || d.includes('CONNECTION_CLOSED') || d.includes('EMPTY_RESPONSE')) return { title: 'Verbindung abgebrochen', hint: 'Der Server hat die Verbindung beendet.' }
  if (d.includes('TOO_MANY_REDIRECTS')) return { title: 'Zu viele Weiterleitungen', hint: 'Die Seite leitet im Kreis. Oft hilft es, die Cookies dieser Website zu löschen (Befehl „Daten dieser Website löschen“).' }
  if (d.includes('ADDRESS_UNREACHABLE') || d.includes('NETWORK_ACCESS_DENIED')) return { title: 'Adresse nicht erreichbar', hint: 'Der Weg zu diesem Rechner ist versperrt (Firewall, VPN oder falsches Netz).' }
  if (d.includes('PROXY') || d.includes('TUNNEL_CONNECTION_FAILED')) return { title: 'Proxy oder VPN antwortet nicht', hint: 'Prüfe den Proxy in der config.toml (privacy.proxy) oder schalte das VPN aus.' }
  if (d.includes('INVALID_URL') || d.includes('ADDRESS_INVALID')) return { title: 'Ungültige Adresse', hint: 'Diese Adresse ist keine gültige Webadresse.' }
  if (d.includes('FILE_NOT_FOUND')) return { title: 'Datei nicht gefunden', hint: 'Die Datei gibt es an diesem Ort nicht mehr.' }
  if (d.includes('UNSAFE_PORT')) return { title: 'Port gesperrt', hint: 'Dieser Port wird aus Sicherheitsgründen nicht geöffnet.' }
  if (d.includes('BLOCKED_BY_RESPONSE') || d.includes('BLOCKED_BY_CSP') || d.includes('BLOCKED_BY_XSS')) return { title: 'Von der Seite nicht erlaubt', hint: 'Die Website erlaubt es nicht, so geöffnet zu werden.' }
  if (d.includes('HTTP2') || d.includes('QUIC') || d.includes('SPDY')) return { title: 'Verbindungsfehler', hint: 'Die Verbindung zum Server wurde gestört. Neu laden hilft oft.' }
  if (d.includes('CONTENT_DECODING') || d.includes('INVALID_RESPONSE')) return { title: 'Antwort nicht lesbar', hint: 'Der Server hat eine fehlerhafte Antwort geschickt.' }
  if (d.includes('CERT') || d.includes('SSL')) return { title: 'Sichere Verbindung nicht möglich', hint: 'Das Zertifikat der Seite ist ungültig. Aus Sicherheitsgründen wird sie nicht geöffnet.' }
  if (d.includes('BLOCKED_BY_CLIENT')) return { title: 'Vom Blocker verhindert', hint: 'Schalte den Blocker in den Einstellungen aus, wenn du die Seite öffnen willst.' }
  return { title: 'Seite nicht erreichbar', hint: desc.replace(/^net::/i, '') }
}
