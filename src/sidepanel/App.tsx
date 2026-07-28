import { useCallback, useEffect, useRef, useState } from 'react'
import { classifyMoves, fensForMoves } from '@/shared/chess'
import type {
  AgentContext,
  AnalysisPortMessage,
  AnalysisStartRequest,
  AskAgentRequest,
  BackgroundResponse,
  ChatTurn,
  GameUpdatedMessage,
  PositionEval,
  RequestGameMessage,
  ScrapedGame,
} from '@/shared/types'
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY } from '@/shared/types'
import { Board } from './components/Board'
import { ChatPanel } from './components/ChatPanel'
import { EvalBar } from './components/EvalBar'
import { MoveList } from './components/MoveList'

export function App() {
  const [game, setGame] = useState<ScrapedGame | null>(null)
  const [currentPly, setCurrentPly] = useState(0)
  const [followLatest, setFollowLatest] = useState(true)
  const [evals, setEvals] = useState<PositionEval[] | null>(null)
  const [analyzing, setAnalyzing] = useState<{ index: number; total: number } | null>(null)
  const [chat, setChat] = useState<ChatTurn[]>([])
  const [asking, setAsking] = useState(false)
  const [analysisDepthMs, setAnalysisDepthMs] = useState(DEFAULT_SETTINGS.analysisDepthMs)
  const [hasApiKey, setHasApiKey] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)

  const prevGameRef = useRef<ScrapedGame | null>(null)

  const fetchGameFromActiveTab = useCallback(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id) return
    try {
      const message: RequestGameMessage = { type: 'REQUEST_GAME' }
      const res = (await chrome.tabs.sendMessage(tab.id, message)) as { game: ScrapedGame | null } | undefined
      if (res?.game) setGame(res.game)
    } catch {
      // No content script on this tab (not a chess site, or page hasn't loaded yet) - ignore.
    }
  }, [])

  // Track the game on the active tab, and follow along as the side panel stays open across tabs.
  useEffect(() => {
    fetchGameFromActiveTab()
    const onMessage = (message: GameUpdatedMessage) => {
      if (message.type === 'GAME_UPDATED') setGame(message.game)
    }
    chrome.runtime.onMessage.addListener(onMessage)
    chrome.tabs.onActivated.addListener(fetchGameFromActiveTab)
    chrome.tabs.onUpdated.addListener(fetchGameFromActiveTab)
    return () => {
      chrome.runtime.onMessage.removeListener(onMessage)
      chrome.tabs.onActivated.removeListener(fetchGameFromActiveTab)
      chrome.tabs.onUpdated.removeListener(fetchGameFromActiveTab)
    }
  }, [fetchGameFromActiveTab])

  // Track whether an API key is configured, so we can nudge the user toward Settings.
  useEffect(() => {
    const readKeyPresence = (settings: Record<string, unknown> | undefined) => {
      if (!settings) return false
      const key = settings.provider === 'openai' ? settings.openaiApiKey : settings.anthropicApiKey
      return Boolean(key)
    }
    const applySettings = (settings: unknown) => {
      const record = (settings as Record<string, unknown> | undefined) ?? undefined
      setHasApiKey(readKeyPresence(record))
      if (typeof record?.analysisDepthMs === 'number') setAnalysisDepthMs(record.analysisDepthMs)
    }
    chrome.storage.local.get(SETTINGS_STORAGE_KEY).then((stored) => {
      applySettings(stored[SETTINGS_STORAGE_KEY])
    })
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local' || !changes[SETTINGS_STORAGE_KEY]) return
      applySettings(changes[SETTINGS_STORAGE_KEY].newValue)
    }
    chrome.storage.onChanged.addListener(onChanged)
    return () => chrome.storage.onChanged.removeListener(onChanged)
  }, [])

  // When a genuinely new game shows up, reset view state; when the same game gains moves
  // (a live game in progress), follow along unless the user has manually stepped backward.
  useEffect(() => {
    if (!game) return
    const prev = prevGameRef.current
    const isSameGame =
      prev &&
      prev.white === game.white &&
      prev.black === game.black &&
      game.moves.length >= prev.moves.length &&
      prev.moves.every((m, i) => m === game.moves[i])

    if (!isSameGame) {
      setCurrentPly(game.moves.length)
      setFollowLatest(true)
      setEvals(null)
      setChat([])
      setError(null)
    } else if (followLatest) {
      setCurrentPly(game.moves.length)
    }
    prevGameRef.current = game
    // followLatest intentionally excluded: this effect should only react to `game` changing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game])

  const fens = game ? fensForMoves(game.moves) : []
  const currentFen = fens[currentPly] ?? fens[fens.length - 1]
  const currentEval = evals?.[currentPly] ?? null
  const annotations = game && evals && evals.length === game.moves.length + 1 ? classifyMoves(game.moves, evals) : undefined

  function selectPly(ply: number) {
    setCurrentPly(ply)
    setFollowLatest(game ? ply >= game.moves.length : false)
  }

  function analyzeGame() {
    if (!game) return
    setError(null)
    setAnalyzing({ index: 0, total: fens.length })
    const port = chrome.runtime.connect({ name: 'analysis' })
    port.onMessage.addListener((message: AnalysisPortMessage) => {
      if (message.type === 'PROGRESS') {
        setAnalyzing({ index: message.index + 1, total: message.total })
      } else if (message.type === 'DONE') {
        setEvals(message.evals)
        setAnalyzing(null)
        port.disconnect()
      } else if (message.type === 'ERROR') {
        setError(message.message)
        setAnalyzing(null)
        port.disconnect()
      }
    })
    const start: AnalysisStartRequest = { type: 'START', fens, depthMs: analysisDepthMs }
    port.postMessage(start)
  }

  async function sendQuestion(question: string) {
    if (!game) return
    const nextChat: ChatTurn[] = [...chat, { role: 'user', content: question }]
    setChat(nextChat)
    setAsking(true)
    setError(null)
    const context: AgentContext = {
      site: game.site,
      white: game.white,
      black: game.black,
      whiteElo: game.whiteElo,
      blackElo: game.blackElo,
      result: game.result,
      moves: game.moves,
      currentPly,
      evals: evals ?? undefined,
    }
    const request: AskAgentRequest = { type: 'ASK_AGENT', question, context, history: chat }
    try {
      const response = (await chrome.runtime.sendMessage(request)) as BackgroundResponse<{ answer: string }>
      if (response.ok) {
        setChat([...nextChat, { role: 'assistant', content: response.data.answer }])
      } else {
        setError(response.error)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setAsking(false)
    }
  }

  if (!game) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-3 p-6 text-center">
        <h1 className="text-lg font-semibold">Chess Agent</h1>
        <p className="text-sm text-neutral-400">Open a game on chess.com or lichess.org, then come back here.</p>
        <button className="btn btn-sm" onClick={fetchGameFromActiveTab}>
          Rescan current tab
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-screen p-3 gap-3">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-base font-semibold truncate">
          {game.white} vs {game.black}
        </h1>
        <button className="btn btn-ghost btn-xs shrink-0" onClick={() => chrome.runtime.openOptionsPage()}>
          Settings
        </button>
      </div>

      {hasApiKey === false && (
        <div className="alert alert-warning py-2 text-xs">
          No API key configured yet. Open Settings to add one before asking questions.
        </div>
      )}
      {error && <div className="alert alert-error py-2 text-xs">{error}</div>}

      <Board fen={currentFen} />

      <div className="flex items-center justify-center gap-1">
        <button className="btn btn-xs" onClick={() => selectPly(0)} disabled={currentPly === 0}>
          «
        </button>
        <button className="btn btn-xs" onClick={() => selectPly(Math.max(0, currentPly - 1))} disabled={currentPly === 0}>
          ‹
        </button>
        <span className="text-xs font-mono w-16 text-center">
          {currentPly} / {game.moves.length}
        </span>
        <button
          className="btn btn-xs"
          onClick={() => selectPly(Math.min(game.moves.length, currentPly + 1))}
          disabled={currentPly === game.moves.length}
        >
          ›
        </button>
        <button className="btn btn-xs" onClick={() => selectPly(game.moves.length)} disabled={currentPly === game.moves.length}>
          »
        </button>
      </div>

      <EvalBar evalu={currentEval} />

      <MoveList moves={game.moves} currentPly={currentPly} onSelectPly={selectPly} annotations={annotations} />

      <button className="btn btn-sm btn-outline" onClick={analyzeGame} disabled={!!analyzing}>
        {analyzing ? `Analyzing ${analyzing.index}/${analyzing.total}` : evals ? 'Re-analyze game' : 'Analyze game'}
      </button>
      {analyzing && <progress className="progress w-full" value={analyzing.index} max={analyzing.total} />}

      <div className="divider my-0" />

      <ChatPanel history={chat} pending={asking} onSend={sendQuestion} disabled={asking || hasApiKey === false} />
    </div>
  )
}
