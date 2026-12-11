// Runs the bundled Tor client for the built-in VPN (see core/vpn.ts). Off unless asked; stopping it kills the process.
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseTorLine, torrc, VPN_OFF, type VpnState } from '../core/vpn.ts'

const MAX_BIND_RETRIES = 3

export class Vpn {
  state: VpnState
  port = 0 // 0 = no tunnel; the browser must not route through it
  rebound?: () => void // called when a retry picked a new port, so the caller re-points the sessions
  private proc: ChildProcess | undefined
  private gen = 0 // bumped on every start/stop, so a late event of an older process is ignored
  private buf = ''

  // binDir holds the Tor expert bundle: tor/tor(.exe) and data/geoip (npm run tor puts it into dist/tor).
  private binDir: string
  private dataDir: string
  private onChange: () => void

  constructor(binDir: string, dataDir: string, onChange: () => void) {
    this.binDir = binDir
    this.dataDir = dataDir
    this.onChange = onChange
    this.state = { ...VPN_OFF, available: this.available() }
  }

  private exe(): string { return join(this.binDir, 'tor', process.platform === 'win32' ? 'tor.exe' : 'tor') }
  available(): boolean { return existsSync(this.exe()) }
  get active(): boolean { return this.state.phase === 'connecting' || this.state.phase === 'on' }

  private set(s: Partial<VpnState>): void {
    this.state = { ...this.state, ...s }
    this.onChange()
  }

  // Synchronous on purpose: the port is known the moment this returns, so the caller can point every session at the tunnel before the first request.
  start(country: string, attempt = 0): void {
    this.kill()
    const gen = ++this.gen
    if (!this.available()) { this.port = 0; this.set({ phase: 'error', percent: 0, message: 'Tor fehlt. Einmal „npm run tor“ ausführen und neu bauen.', available: false }); return }
    this.port = 20000 + Math.floor(Math.random() * 30000)
    this.set({ phase: 'connecting', percent: 0, message: '', available: true })
    try {
      mkdirSync(join(this.dataDir, 'data'), { recursive: true })
      const geoip = join(this.binDir, 'data', 'geoip')
      const geoip6 = join(this.binDir, 'data', 'geoip6')
      const rc = join(this.dataDir, 'torrc')
      writeFileSync(rc, torrc({ port: this.port, dataDir: join(this.dataDir, 'data'), geoip: existsSync(geoip) ? geoip : undefined, geoip6: existsSync(geoip6) ? geoip6 : undefined, country, ownerPid: process.pid }))
      const p = spawn(this.exe(), ['-f', rc], { cwd: join(this.binDir, 'tor'), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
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
