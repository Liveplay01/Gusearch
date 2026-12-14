// Files in the profile folder. Atomic writes, JSONL history, debounced session.
import { mkdirSync, readFileSync, renameSync, writeFileSync, appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { History, Bookmarks, type Visit, type Bookmark } from '../core/history.ts'

export class Data {
  readonly history = new History()
  readonly bookmarks = new Bookmarks()
  private timers = new Map<string, NodeJS.Timeout>()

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
  }

  debounced(name: string, produce: () => string, ms = 800): void {
    clearTimeout(this.timers.get(name))
    this.timers.set(name, setTimeout(() => { this.timers.delete(name); this.write(name, produce()) }, ms))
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
    appendFileSync(this.path('history.jsonl'), JSON.stringify(v) + '\n')
  }

  saveHistory(): void {
    this.write('history.jsonl', this.history.all().map((v) => JSON.stringify(v)).join('\n') + (this.history.all().length ? '\n' : ''))
  }

  saveBookmarks(): void {
    this.write('bookmarks.json', JSON.stringify(this.bookmarks.all(), null, 1))
  }

  has(name: string): boolean {
    return existsSync(this.path(name))
  }
}
