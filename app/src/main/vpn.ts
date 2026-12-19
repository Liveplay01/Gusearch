// Runs the bundled Tor client for the built-in VPN (see core/vpn.ts). Off unless asked; stopping it kills the process.
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { parseTorLine, TOR_VERSION, torBundle, torrc, VPN_OFF, type VpnState } from '../core/vpn.ts'

const MAX_BIND_RETRIES = 3

export class Vpn {
  state: VpnState
  port = 0 // 0 = no tunnel; the browser must not route through it
  rebound?: () => void // called when a retry picked a new port, so the caller re-points the sessions
  private proc: ChildProcess | undefined
  private gen = 0 // bumped on every start/stop, so a late event of an older process is ignored
  private buf = ''

  // binDir holds the Tor expert bundle: tor/tor(.exe) and data/geoip (npm run tor puts it into dist/tor).
  // Without it, start() downloads the pinned bundle once into <dataDir>/bundle (the install folder may be read-only).
  private binDir: string
  private dataDir: string
  private onChange: () => void

  constructor(binDir: string, dataDir: string, onChange: () => void) {
    this.binDir = binDir
    this.dataDir = dataDir
    this.onChange = onChange
    this.state = { ...VPN_OFF, available: this.available() }
  }

  private get installDir(): string { return join(this.dataDir, 'bundle') }
  private exeIn(root: string): string { return join(root, 'tor', process.platform === 'win32' ? 'tor.exe' : 'tor') }
  private get root(): string { return existsSync(this.exeIn(this.binDir)) ? this.binDir : this.installDir }
  private exe(): string { return this.exeIn(this.root) }
  // A downloaded bundle older than the pinned version does not count: the next start replaces it, so Tor gets its security fixes.
  available(): boolean { return existsSync(this.exe()) && (this.root !== this.installDir || this.installedVersion() === TOR_VERSION) }
  private installedVersion(): string {
    try { return readFileSync(join(this.installDir, 'version'), 'utf8') } catch { return '' }
  }
  get active(): boolean { return this.state.phase === 'installing' || this.state.phase === 'connecting' || this.state.phase === 'on' }

  private set(s: Partial<VpnState>): void {
    this.state = { ...this.state, ...s }
    this.onChange()
  }

  // Synchronous on purpose: the port is known the moment this returns, so the caller can point every session at the tunnel before the first request.
  start(country: string, attempt = 0): void {
    this.kill()
    const gen = ++this.gen
    if (!this.available()) { this.port = 0; void this.install(gen, country); return }
    this.port = 20000 + Math.floor(Math.random() * 30000)
    this.set({ phase: 'connecting', percent: 0, message: '', available: true })
    try {
      mkdirSync(join(this.dataDir, 'data'), { recursive: true })
      const geoip = join(this.root, 'data', 'geoip')
      const geoip6 = join(this.root, 'data', 'geoip6')
      const rc = join(this.dataDir, 'torrc')
      writeFileSync(rc, torrc({ port: this.port, dataDir: join(this.dataDir, 'data'), geoip: existsSync(geoip) ? geoip : undefined, geoip6: existsSync(geoip6) ? geoip6 : undefined, country, ownerPid: process.pid }))
      const p = spawn(this.exe(), ['-f', rc], { cwd: join(this.root, 'tor'), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
      this.proc = p
      this.buf = ''
      const onData = (chunk: Buffer) => {
        if (gen !== this.gen) return
        this.buf += chunk.toString('utf8')
        const lines = this.buf.split(/\r?\n/)
        this.buf = lines.pop() ?? ''
        for (const line of lines) this.line(line, gen, country, attempt)
      }
      p.stdout?.on('data', onData)
      p.stderr?.on('data', onData)
      p.on('error', (e) => { if (gen === this.gen) this.set({ phase: 'error', message: `Tor startet nicht: ${e.message}` }) })
      p.on('exit', (code) => { if (gen === this.gen && this.active) this.set({ phase: 'error', message: `Tor wurde beendet (Code ${code ?? '?'})` }) })
    } catch (e) {
      this.set({ phase: 'error', message: `Tor startet nicht: ${e instanceof Error ? e.message : String(e)}` })
    }
  }

  // Downloads the pinned Tor bundle (checksum in core/vpn.ts), unpacks it and starts the tunnel. Traffic stays blocked meanwhile (port 0 = dead proxy).
  private async install(gen: number, country: string): Promise<void> {
    const fail = (m: string) => { if (gen === this.gen) this.set({ phase: 'error', percent: 0, message: m }) }
    const b = torBundle(process.platform, process.arch)
    if (!b) return fail(`Für ${process.platform}/${process.arch} gibt es kein Tor-Paket.`)
    this.set({ phase: 'installing', percent: 0, message: '', available: false })
    const tmp = join(this.dataDir, 'bundle.tmp')
    try {
      const res = await fetch(b.url)
      if (!res.ok || !res.body) return fail(`Tor-Download fehlgeschlagen (HTTP ${res.status})`)
      const total = Number(res.headers.get('content-length')) || 0
      const parts: Buffer[] = []
      let got = 0
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        if (gen !== this.gen) return // cancelled
        parts.push(Buffer.from(chunk))
        got += chunk.length
        const percent = total ? Math.min(99, Math.floor((got / total) * 100)) : 0
        if (percent !== this.state.percent) this.set({ percent })
      }
      const buf = Buffer.concat(parts)
      if (createHash('sha256').update(buf).digest('hex') !== b.sha256) return fail('Tor-Download ist beschädigt (Prüfsumme stimmt nicht).')
      if (gen !== this.gen) return
      rmSync(tmp, { recursive: true, force: true })
      mkdirSync(tmp, { recursive: true })
      writeFileSync(join(tmp, b.name), buf)
      // Relative names plus cwd: GNU tar reads "C:" in a path as a remote host. Windows 10+ ships tar.exe.
      await promisify(execFile)('tar', ['-xzf', b.name], { cwd: tmp, windowsHide: true })
      rmSync(join(tmp, b.name), { force: true })
      if (!existsSync(this.exeIn(tmp))) return fail('Tor-Paket enthält kein Tor.')
      if (gen !== this.gen) return
      writeFileSync(join(tmp, 'version'), TOR_VERSION)
      rmSync(this.installDir, { recursive: true, force: true })
      renameSync(tmp, this.installDir)
    } catch (e) {
      return fail(`Tor konnte nicht geladen werden: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
    if (gen === this.gen) { this.start(country) }
  }

  private line(line: string, gen: number, country: string, attempt: number): void {
    const ev = parseTorLine(line)
    if (!ev || gen !== this.gen) return
    if (ev.kind === 'progress') this.set({ phase: ev.percent >= 100 ? 'on' : 'connecting', percent: ev.percent, message: '' })
    else if (/Could not bind|Address already in use/i.test(ev.message) && attempt < MAX_BIND_RETRIES) { this.start(country, attempt + 1); this.rebound?.() }
    else this.set({ phase: 'error', message: ev.message })
  }

  private kill(): void {
    const p = this.proc
    this.proc = undefined
    if (p && p.exitCode === null) { try { p.kill() } catch { /* already gone */ } }
  }

  stop(): void {
    this.gen++
    this.kill()
    this.port = 0
    this.set({ ...VPN_OFF, available: this.available() })
  }
}
