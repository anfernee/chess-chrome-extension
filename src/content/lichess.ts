import { isValidMoveSequence } from '@/shared/chess'
import type { ScrapedGame } from '@/shared/types'
import { cleanSanToken, fallbackFindMoves, isSanToken, registerGameProvider, textFromFirstMatch } from './common'

// Best-effort selectors for lichess.org. Lichess renders the move tree with custom
// `<move>`/`<index>` elements inside a `.tview2` container - this has been stable for years,
// but if lichess redesigns and this stops matching, fallbackFindMoves() below still catches it.
const MOVE_CONTAINER_SELECTORS = ['.analyse__moves .tview2', '.tview2', '.replay']
const WHITE_NAME_SELECTORS = ['.ruser-top .name', '.game__meta .player.color-white .user-link', '.ruser-top a.user-link']
const BLACK_NAME_SELECTORS = ['.ruser-bottom .name', '.game__meta .player.color-black .user-link', '.ruser-bottom a.user-link']
const RESULT_SELECTORS = ['.result', '.game__meta .result']

function scrapeMovesFromContainer(): string[] {
  for (const selector of MOVE_CONTAINER_SELECTORS) {
    const container = document.querySelector(selector)
    if (!container) continue
    const moveEls = Array.from(container.querySelectorAll('move'))
    const moves = moveEls.map((el) => cleanSanToken(el.textContent ?? '')).filter((m) => isSanToken(m))
    if (moves.length > 0) return moves
  }
  return fallbackFindMoves()
}

function parseNamesFromTitle(): { white?: string; black?: string } {
  const match = document.title.match(/^(.+?)\s+vs\.?\s+(.+?)\s*(?:•|-|\|)/i)
  if (!match) return {}
  return { white: match[1].trim(), black: match[2].trim() }
}

function scrapeLichessGame(): ScrapedGame | null {
  const moves = scrapeMovesFromContainer()
  // A mid-render DOM read (or a fallback-scanner false positive) can produce a move list that
  // doesn't actually replay legally - reject it rather than passing a poison move list downstream.
  if (moves.length === 0 || !isValidMoveSequence(moves)) return null

  const titleNames = parseNamesFromTitle()
  const white = textFromFirstMatch(WHITE_NAME_SELECTORS) ?? titleNames.white ?? 'White'
  const black = textFromFirstMatch(BLACK_NAME_SELECTORS) ?? titleNames.black ?? 'Black'
  const result = textFromFirstMatch(RESULT_SELECTORS)

  return {
    site: 'lichess.org',
    url: location.href,
    white,
    black,
    result,
    moves,
  }
}

registerGameProvider(scrapeLichessGame)
