// Parsing the lists takes seconds: it runs here, off the main thread. The result has the format ElectronBlocker reads.
import { parentPort, workerData } from 'node:worker_threads'
import { FiltersEngine } from '@ghostery/adblocker'

const { lists, resources } = workerData as { lists: string; resources: string }
const engine = FiltersEngine.parse(lists)
engine.updateResources(resources, String(resources.length))
parentPort!.postMessage(engine.serialize())
