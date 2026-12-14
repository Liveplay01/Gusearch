// Parsing the lists takes seconds: it runs here, off the main thread (main/listupdate.ts).
import { join } from 'node:path'
import { parentPort, workerData } from 'node:worker_threads'
import { buildBrave } from '../core/brave.ts'

const { dir, lists } = workerData as { dir: string; lists: [string, string][] }
parentPort!.postMessage(buildBrave(require(join(dir, 'index.js')), lists))
