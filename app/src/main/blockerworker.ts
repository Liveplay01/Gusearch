import { parentPort, workerData } from 'node:worker_threads'
import { FiltersEngine, Request, type ElectronRequestType } from '@ghostery/adblocker'

type Details = { id: number; url: string; resourceType: ElectronRequestType; referrer: string; webContentsId?: number }
type Message = { id?: number; stop?: boolean; details?: Details }

const engine = FiltersEngine.deserialize(Buffer.from(workerData.serialized as Uint8Array))

parentPort!.on('message', (message: Message) => {
  if (message.stop) { parentPort!.close(); return }
  if (message.id === undefined || !message.details) return
  const { id, url, resourceType, referrer, webContentsId } = message.details
  try {
    const request = Request.fromRawDetails({
      requestId: String(id),
      tabId: webContentsId,
      url,
      sourceUrl: referrer,
      type: resourceType || 'other',
    })
    if (engine.config.guessRequestTypeFromUrl && request.type === 'other') request.guessTypeOfRequest()
    if (request.isMainFrame()) {
      parentPort!.postMessage({ id: message.id, response: {} })
      return
    }
    const { redirect, match } = engine.match(request)
    parentPort!.postMessage({
      id: message.id,
      response: redirect ? { redirectURL: redirect.dataUrl } : match ? { cancel: true } : {},
      blocked: match && !redirect,
      tabId: request.tabId,
      url,
    })
  } catch (error) {
    parentPort!.postMessage({ id: message.id, error: error instanceof Error ? error.message : String(error) })
  }
})
