// Files in the profile folder. Atomic writes, JSONL history, debounced session.
import { mkdirSync, readFileSync, renameSync, writeFileSync, appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { History, Bookmarks, type Visit, type Bookmark } from '../core/history.ts'

export class Data {
  readonly history = new History()
  readonly bookmarks = new Bookmarks()
  private timers = new Map<string, NodeJS.Timeout>()
  private saved = new Map<string, string>() // what `debounced` last wrote, so an unchanged session costs no disk write
  // Visits arrive in bursts (a page changes its title a few times while loading), and each one used to be its own
  // synchronous disk write in the main process. They wait here for a moment and are written as one block instead.
  private visits: string[] = []
  private visitTimer: NodeJS.Timeout | undefined

  readonly dir: string

  constructor(dir: string) {
    this.dir = dir
    mkdirSync(dir, { recursive: true })
    this.load()
  }

  path(name: string): string {
    return join(this.dir, name)
  }

  read(name: string): string | null {
    try { return readFileSync(this.path(name), 'utf8') } catch { return null }
  }

  // Write to a temp file, then rename: a crash never leaves a half-written file.
  write(name: string, text: string): void {
    const tmp = this.path(name + '.tmp')
    writeFileSync(tmp, text)
    renameSync(tmp, this.path(name))
    this.saved.delete(name)
  }

  // A waiting write is not pushed back by further calls: a page that changes its title every half second would otherwise
  // keep the file from ever being written. `produce` runs when the timer fires, so it still sees the latest state.
  debounced(name: string, produce: () => string, ms = 800): void {
    if (this.timers.has(name)) return
    this.timers.set(name, setTimeout(() => {
      this.timers.delete(name)
      const text = produce()
      if (text === this.saved.get(name) && this.has(name)) return
      this.write(name, text)
      this.saved.set(name, text)
    }, ms))
  }

  flush(name: string, produce: () => string): void {
    clearTimeout(this.timers.get(name))
    this.timers.delete(name)
    this.write(name, produce())
  }

  private load(): void {
    const lines = (this.read('history.jsonl') ?? '').split('\n').filter(Boolean)
    const visits: Visit[] = []
    for (const l of lines) {
      try { const v = JSON.parse(l) as Visit; if (typeof v.u === 'string') visits.push(v) } catch { /* skip a torn last line */ }
    }
    this.history.load(visits)
    if (lines.length > this.history.all().length * 2 + 1000) this.saveHistory()
    try { this.bookmarks.load(JSON.parse(this.read('bookmarks.json') ?? '[]') as Bookmark[]) } catch { /* corrupt file: start empty, keep the file until the next toggle */ }
  }

  appendVisit(v: Visit): void {
    this.visits.push(JSON.stringify(v) + '\n')
    if (this.visitTimer) return
    this.visitTimer = setTimeout(() => { this.visitTimer = undefined; this.flushVisits() }, 1000)
    this.visitTimer.unref()
  }

  /** Writes what is still waiting. Called before the app quits, so a normal exit loses nothing. */
  flushVisits(): void {
    if (this.visitTimer) { clearTimeout(this.visitTimer); this.visitTimer = undefined }
    if (!this.visits.length) return
    const text = this.visits.join('')
    this.visits = []
    try { appendFileSync(this.path('history.jsonl'), text) } catch { /* a full disk must not stop the browsing */ }
  }

  saveHistory(): void {
    // The whole file is rewritten from memory, and that memory already holds the waiting visits: drop them instead of writing twice.
    if (this.visitTimer) { clearTimeout(this.visitTimer); this.visitTimer = undefined }
    this.visits = []
    this.write('history.jsonl', this.history.all().map((v) => JSON.stringify(v)).join('\n') + (this.history.all().length ? '\n' : ''))
  }

  saveBookmarks(): void {
    this.write('bookmarks.json', JSON.stringify(this.bookmarks.all(), null, 1))
  }

  has(name: string): boolean {
    return existsSync(this.path(name))
  }
}
