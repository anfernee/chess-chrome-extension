import { isValidMoveSequence } from '@/shared/chess'
import type { ScrapedGame } from '@/shared/types'
import { cleanSanToken, fallbackFindMoves, isSanToken, registerGameProvider, textFromFirstMatch } from './common'

// Best-effort selectors for chess.com. Their frontend is redesigned frequently, so these are a
// first guess only - fallbackFindMoves() (a text-pattern scan for SAN-looking moves) is what
// actually carries most of the weight here and should keep working even if these drift.
const MOVE_CONTAINER_SELECTORS = [
  'wc-vertical-move-list',
  '.vertical-move-list',
  '.move-list-container',
  '.moves-table',
]
const MOVE_TEXT_SELECTORS = ['.node-highlight-content', '.move-text-component', '.node']
const WHITE_NAME_SELECTORS = [
  '.board-player-top .user-username-component',
  '.board-player-top .player-username',
]
const BLACK_NAME_SELECTORS = [
  '.board-player-bottom .user-username-component',
  '.board-player-bottom .player-username',
]
const RESULT_SELECTORS = ['.game-result', '.board-result-component']

function scrapeMovesFromContainer(): string[] {
  for (const containerSelector of MOVE_CONTAINER_SELECTORS) {
    const container = document.querySelector(containerSelector)
    if (!container) continue
    for (const textSelector of MOVE_TEXT_SELECTORS) {
      const els = Array.from(container.querySelectorAll(textSelector))
      const moves = els.map((el) => cleanSanToken(el.textContent ?? '')).filter((m) => isSanToken(m))
      if (moves.length > 0) return moves
    }
  }
  return fallbackFindMoves()
}

function parseNamesFromTitle(): { white?: string; black?: string } {
  const match = document.title.match(/^(.+?)\s+vs\.?\s+(.+?)\s*[-|•]/i)
  if (!match) return {}
  return { white: match[1].trim(), black: match[2].trim() }
}

function scrapeChesscomGame(): ScrapedGame | null {
  const moves = scrapeMovesFromContainer()
  // A mid-render DOM read (or a fallback-scanner false positive) can produce a move list that
  // doesn't actually replay legally - reject it rather than passing a poison move list downstream.
  if (moves.length === 0 || !isValidMoveSequence(moves)) return null

  const titleNames = parseNamesFromTitle()
  const white = textFromFirstMatch(WHITE_NAME_SELECTORS) ?? titleNames.white ?? 'White'
  const black = textFromFirstMatch(BLACK_NAME_SELECTORS) ?? titleNames.black ?? 'Black'
  const result = textFromFirstMatch(RESULT_SELECTORS)

  return {
    site: 'chess.com',
    url: location.href,
    white,
    black,
    result,
    moves,
  }
}

registerGameProvider(scrapeChesscomGame)
