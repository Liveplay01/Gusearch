# macOS und Linux

**Nicht getestet.** Entwickelt und geprüft ist nur Windows 11. Die Teile, die systemabhängig sind, sind vorbereitet, aber auf keiner anderen Plattform gelaufen:

- **Titelleiste:** Windows und Linux zeichnen die Fensterknöpfe über die Leiste (`titleBarOverlay`), macOS nutzt seine eigenen Ampelknöpfe, die Seitenleiste lässt 84 px Platz.
- **Tastenkürzel:** Auf macOS steht Cmd für Ctrl, dieselbe `config.toml` gilt überall. Die Anzeige sagt dort trotzdem „Strg".
- **Sync-Schlüssel:** `safeStorage` braucht unter Linux einen Schlüsselbund (libsecret/kwallet). Fehlt er, verweigert Gusearch den Sync, statt den Schlüssel unverschlüsselt abzulegen.
- **Paketierung und Updates:** Es gibt noch keinen Installer und keine signierten Updates. Das braucht ein Signaturzertifikat und einen Update-Ort, beides liegt bei dir.

Mobil ist ein eigenes Projekt und nicht Teil dieses Plans.
