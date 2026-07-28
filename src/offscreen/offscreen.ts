import type { EngineRequest, EngineResponse } from '@/shared/types'

const ENGINE_URL = chrome.runtime.getURL('engine/stockfish-18-lite-single.js')

interface RawEngineResult {
  evalCp: number | null
  mate: number | null
  bestMoveUci: string | null
}

let worker: Worker | null = null
let readyPromise: Promise<void> | null = null
let requestChain: Promise<unknown> = Promise.resolve()

/** The engine can pack multiple UCI output lines into a single postMessage call. */
function linesOf(data: unknown): string[] {
  return String(data).split('\n')
}

function createWorker(): Promise<void> {
  worker = new Worker(ENGINE_URL)
  return new Promise((resolve) => {
    const w = worker!
    const onUciOk = (e: MessageEvent) => {
      if (!linesOf(e.data).some((line) => line.trim() === 'uciok')) return
      w.removeEventListener('message', onUciOk)
      const onReadyOk = (e2: MessageEvent) => {
        if (!linesOf(e2.data).some((line) => line.trim() === 'readyok')) return
        w.removeEventListener('message', onReadyOk)
        resolve()
      }
      w.addEventListener('message', onReadyOk)
      w.postMessage('isready')
    }
    w.addEventListener('message', onUciOk)
    w.postMessage('uci')
  })
}

function ensureReady(): Promise<void> {
  if (!readyPromise) readyPromise = createWorker()
  return readyPromise
}

function parseInfoLine(line: string): { evalCp: number | null; mate: number | null; bestMoveUci: string | null } | null {
  const cpMatch = line.match(/score cp (-?\d+)/)
  const mateMatch = line.match(/score mate (-?\d+)/)
  const pvMatch = line.match(/ pv (\S+)/)
  if (!cpMatch && !mateMatch) return null
  return {
    evalCp: cpMatch ? Number(cpMatch[1]) : null,
    mate: mateMatch ? Number(mateMatch[1]) : null,
    bestMoveUci: pvMatch ? pvMatch[1] : null,
  }
}

function analyzePositionRaw(fen: string, depthMs: number): Promise<RawEngineResult> {
  return ensureReady().then(
    () =>
      new Promise<RawEngineResult>((resolve) => {
        const w = worker!
        let lastInfo: { evalCp: number | null; mate: number | null; bestMoveUci: string | null } | null = null

        const onMessage = (e: MessageEvent) => {
          for (const line of linesOf(e.data)) {
            const info = parseInfoLine(line)
            if (info) lastInfo = info
            if (line.startsWith('bestmove')) {
              w.removeEventListener('message', onMessage)
              const bestMoveMatch = line.match(/^bestmove (\S+)/)
              resolve({
                evalCp: lastInfo?.evalCp ?? null,
                mate: lastInfo?.mate ?? null,
                bestMoveUci: lastInfo?.bestMoveUci ?? bestMoveMatch?.[1] ?? null,
              })
              return
            }
          }
        }
        w.addEventListener('message', onMessage)
        w.postMessage(`position fen ${fen}`)
        w.postMessage(`go movetime ${depthMs}`)
      }),
  )
}

/** Requests are serialized - the engine is single-threaded and can only search one position at a time. */
function analyzePosition(fen: string, depthMs: number): Promise<RawEngineResult> {
  const result = requestChain.then(() => analyzePositionRaw(fen, depthMs))
  requestChain = result.catch(() => undefined)
  return result
}

chrome.runtime.onMessage.addListener((message: EngineRequest, _sender, sendResponse) => {
  if (message.type === 'ENGINE_READY_CHECK') {
    ensureReady().then(() => sendResponse({ type: 'ENGINE_READY' } satisfies EngineResponse))
    return true
  }
  if (message.type === 'ENGINE_ANALYZE') {
    analyzePosition(message.fen, message.depthMs).then((result) => {
      const response: EngineResponse = {
        type: 'ENGINE_RESULT',
        id: message.id,
        evalCp: result.evalCp,
        mate: result.mate,
        bestMove: result.bestMoveUci,
      }
      sendResponse(response)
    })
    return true
  }
  return false
})
