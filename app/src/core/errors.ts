// Plain-language page load errors. Pure.
export function friendlyError(desc: string): { title: string; hint: string } {
  const d = desc.toUpperCase()
  if (d.includes('NAME_NOT_RESOLVED')) return { title: 'Adresse nicht gefunden', hint: 'Prüfe die Schreibweise oder deine Verbindung.' }
  if (d.includes('INTERNET_DISCONNECTED') || d.includes('NETWORK_CHANGED')) return { title: 'Keine Internetverbindung', hint: 'Verbinde dich mit dem Netz und versuche es erneut.' }
  if (d.includes('CONNECTION_REFUSED')) return { title: 'Verbindung abgelehnt', hint: 'Der Server nimmt keine Verbindung an.' }
  if (d.includes('TIMED_OUT')) return { title: 'Zeitüberschreitung', hint: 'Der Server antwortet nicht.' }
  if (d.includes('CONNECTION_RESET') || d.includes('CONNECTION_CLOSED') || d.includes('EMPTY_RESPONSE')) return { title: 'Verbindung abgebrochen', hint: 'Der Server hat die Verbindung beendet.' }
  if (d.includes('CERT') || d.includes('SSL')) return { title: 'Sichere Verbindung nicht möglich', hint: 'Das Zertifikat der Seite ist ungültig. Aus Sicherheitsgründen wird sie nicht geöffnet.' }
  if (d.includes('BLOCKED_BY_CLIENT')) return { title: 'Vom Blocker verhindert', hint: 'Schalte den Blocker in den Einstellungen aus, wenn du die Seite öffnen willst.' }
  return { title: 'Seite nicht erreichbar', hint: desc.replace(/^net::/i, '') }
}
