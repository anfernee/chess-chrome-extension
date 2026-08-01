import { sideToMove, uciToSan } from '@/shared/chess'
import type {
  AgentSettings,
  AnalysisPortMessage,
  AnalysisStartRequest,
  AskAgentRequest,
  BackgroundResponse,
  EngineRequest,
  EngineResponse,
  PositionEval,
} from '@/shared/types'
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY } from '@/shared/types'
import { askAgent } from './llm'

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {})
})

// Register a distinct side panel document per tab (instead of the one shared window-level panel
// Chrome defaults to), so each tab keeps its own analysis/chat state when you switch away and back.
// The tabId is passed via the URL so each panel instance knows which tab it belongs to.
async function registerSidePanelForTab(tabId: number): Promise<void> {
  try {
    await chrome.sidePanel.setOptions({
      tabId,
      path: `src/sidepanel/index.html?tabId=${tabId}`,
      enabled: true,
    })
  } catch {
    // Tab may have closed already - ignore.
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const tabs = await chrome.tabs.query({})
  for (const tab of tabs) {
    if (tab.id !== undefined) void registerSidePanelForTab(tab.id)
  }
})

chrome.tabs.onCreated.addListener((tab) => {
  if (tab.id !== undefined) void registerSidePanelForTab(tab.id)
})

chrome.tabs.onUpdated.addListener((tabId) => {
  void registerSidePanelForTab(tabId)
})

async function getSettings(): Promise<AgentSettings> {
  const stored = await chrome.storage.local.get(SETTINGS_STORAGE_KEY)
  return { ...DEFAULT_SETTINGS, ...(stored[SETTINGS_STORAGE_KEY] ?? {}) }
}

async function ensureOffscreenDocument(): Promise<void> {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
  })
  if (contexts.length === 0) {
    await chrome.offscreen.createDocument({
      url: 'src/offscreen/index.html',
      reasons: [chrome.offscreen.Reason.WORKERS],
      justification: 'Runs a local Stockfish engine in a Web Worker to analyze chess positions.',
    })
  }

  // createDocument() resolving doesn't guarantee the page's script has registered its message
  // listener yet, so poll until it responds instead of racing the very first ENGINE_ANALYZE call.
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      const request: EngineRequest = { type: 'ENGINE_READY_CHECK' }
      const response = (await chrome.runtime.sendMessage(request)) as EngineResponse | undefined
      if (response?.type === 'ENGINE_READY') return
    } catch {
      // No listener registered yet - retry.
    }
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  throw new Error('The Stockfish engine did not become ready in time.')
}

chrome.runtime.onMessage.addListener((message: AskAgentRequest, _sender, sendResponse) => {
  if (message.type !== 'ASK_AGENT') return false
  ;(async () => {
    try {
      const settings = await getSettings()
      const answer = await askAgent(settings, message.context, message.history, message.question)
      const response: BackgroundResponse<{ answer: string }> = { ok: true, data: { answer } }
      sendResponse(response)
    } catch (err) {
      const response: BackgroundResponse<{ answer: string }> = {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      }
      sendResponse(response)
    }
  })()
  return true
})

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'analysis') return

  let disconnected = false
  port.onDisconnect.addListener(() => {
    disconnected = true
  })
  const postSafely = (message: AnalysisPortMessage) => {
    if (disconnected) return
    try {
      port.postMessage(message)
    } catch {
      // The side panel closed mid-analysis - nothing to do.
    }
  }

  port.onMessage.addListener((msg: AnalysisStartRequest) => {
    if (msg.type !== 'START') return
    void (async () => {
      try {
        await ensureOffscreenDocument()
        const evals: PositionEval[] = []
        for (let i = 0; i < msg.fens.length && !disconnected; i++) {
          const fen = msg.fens[i]
          const request: EngineRequest = { type: 'ENGINE_ANALYZE', id: i, fen, depthMs: msg.depthMs }
          const engineResponse = (await chrome.runtime.sendMessage(request)) as EngineResponse | undefined
          if (engineResponse?.type !== 'ENGINE_RESULT') continue

          // The engine reports scores relative to the side to move; flip to White's perspective.
          const sign = sideToMove(fen) === 'b' ? -1 : 1
          const result: PositionEval = {
            ply: i,
            fen,
            evalCp: engineResponse.evalCp !== null ? engineResponse.evalCp * sign : null,
            mate: engineResponse.mate !== null ? engineResponse.mate * sign : null,
            bestMove: engineResponse.bestMove ? uciToSan(fen, engineResponse.bestMove) : null,
          }
          evals.push(result)
          postSafely({ type: 'PROGRESS', index: i, total: msg.fens.length, result })
        }
        postSafely({ type: 'DONE', evals })
      } catch (err) {
        postSafely({ type: 'ERROR', message: err instanceof Error ? err.message : String(err) })
      }
    })()
  })
})
