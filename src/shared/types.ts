// Shared message + data types used across content scripts, background,
// the offscreen engine host, and the side panel / options UIs.

export type Site = 'chess.com' | 'lichess.org'

export interface ScrapedGame {
  site: Site
  url: string
  white: string
  black: string
  whiteElo?: string
  blackElo?: string
  result?: string // '1-0' | '0-1' | '1/2-1/2' | '*'
  /** SAN moves in order, e.g. ['e4', 'e5', 'Nf3', ...] */
  moves: string[]
}

// ---- content script messages ----

/** Broadcast by content scripts whenever the scraped game changes. */
export interface GameUpdatedMessage {
  type: 'GAME_UPDATED'
  game: ScrapedGame
}

/** Sent to a specific tab's content script to ask for the current game. */
export interface RequestGameMessage {
  type: 'REQUEST_GAME'
}

// ---- engine / analysis types ----

export interface PositionEval {
  ply: number
  fen: string
  /** Centipawn eval from White's perspective, null if a forced mate was found instead. */
  evalCp: number | null
  /** Mate in N (positive = White mates), null if not a forced mate. */
  mate: number | null
  bestMove: string | null
}

export type MoveClassification = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'

export interface AnnotatedMove {
  ply: number
  san: string
  evalAfter: PositionEval
  classification: MoveClassification | null
}

// Port protocol for `chrome.runtime.connect({ name: 'analysis' })`
export interface AnalysisStartRequest {
  type: 'START'
  fens: string[]
  depthMs: number
}

export type AnalysisPortMessage =
  | { type: 'PROGRESS'; index: number; total: number; result: PositionEval }
  | { type: 'DONE'; evals: PositionEval[] }
  | { type: 'ERROR'; message: string }

// Background <-> offscreen document messages
export type EngineRequest =
  | { type: 'ENGINE_READY_CHECK' }
  | { type: 'ENGINE_ANALYZE'; id: number; fen: string; depthMs: number }

export type EngineResponse =
  | { type: 'ENGINE_READY' }
  | { type: 'ENGINE_RESULT'; id: number; evalCp: number | null; mate: number | null; bestMove: string | null }

// ---- chat / agent types ----

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface AgentContext {
  site: Site
  white: string
  black: string
  whiteElo?: string
  blackElo?: string
  result?: string
  moves: string[]
  currentPly: number
  evals?: PositionEval[]
}

export interface AskAgentRequest {
  type: 'ASK_AGENT'
  question: string
  context: AgentContext
  history: ChatTurn[]
}

export type BackgroundResponse<T> = { ok: true; data: T } | { ok: false; error: string }

export type LlmProvider = 'anthropic' | 'openai'

export interface AgentSettings {
  provider: LlmProvider
  anthropicApiKey: string
  anthropicModel: string
  openaiApiKey: string
  openaiModel: string
  analysisDepthMs: number
}

export const DEFAULT_SETTINGS: AgentSettings = {
  provider: 'anthropic',
  anthropicApiKey: '',
  anthropicModel: 'claude-sonnet-5',
  openaiApiKey: '',
  openaiModel: 'gpt-4o',
  analysisDepthMs: 800,
}

export const SETTINGS_STORAGE_KEY = 'chessAgentSettings'
