import type { GameUpdatedMessage, RequestGameMessage, ScrapedGame } from '@/shared/types'

/** Matches a single SAN move token, e.g. "Nf3", "exd5", "O-O", "e8=Q+". */
const SAN_TOKEN_RE = /^(O-O-O|O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?)[+#]?$/

export function cleanSanToken(raw: string): string {
  return raw.trim().replace(/[!?]+$/, '')
}

export function isSanToken(raw: string): boolean {
  const cleaned = cleanSanToken(raw)
  return cleaned.length > 0 && SAN_TOKEN_RE.test(cleaned)
}

/**
 * Site markup changes over time and we can't guarantee any single selector keeps working.
 * As a fallback, scan the page for leaf elements whose text looks like a SAN move, then find
 * the smallest ancestor that contains almost all of them — that's very likely the move list,
 * regardless of what CSS classes the site currently uses.
 */
export function fallbackFindMoves(root: ParentNode = document): string[] {
  const candidates = Array.from(root.querySelectorAll('div,span,li,td,a,move,san,kwdb,button'))
  const matches = candidates.filter((el) => el.children.length === 0 && isSanToken(el.textContent ?? ''))
  if (matches.length < 4) return []

  const countWithin = (ancestor: Element) => matches.filter((el) => ancestor.contains(el)).length

  let ancestor = matches[0].parentElement
  while (ancestor && ancestor.parentElement && countWithin(ancestor) < matches.length * 0.9) {
    ancestor = ancestor.parentElement
  }
  if (!ancestor) return []

  const within = matches.filter((el) => ancestor!.contains(el))
  return within.map((el) => cleanSanToken(el.textContent ?? ''))
}

/** Tries each selector in order and returns the elements matched by the first one that finds anything. */
export function queryFirstMatch(selectors: string[]): Element[] {
  for (const selector of selectors) {
    const found = Array.from(document.querySelectorAll(selector))
    if (found.length > 0) return found
  }
  return []
}

export function textFromFirstMatch(selectors: string[]): string | undefined {
  const [el] = queryFirstMatch(selectors)
  const text = el?.textContent?.trim()
  return text || undefined
}

function gamesEqual(a: ScrapedGame | null, b: ScrapedGame): boolean {
  if (!a) return false
  return (
    a.white === b.white &&
    a.black === b.black &&
    a.result === b.result &&
    a.moves.length === b.moves.length &&
    a.moves.every((m, i) => m === b.moves[i])
  )
}

/**
 * Wires up a scraper function to: respond to REQUEST_GAME messages from the side panel,
 * broadcast GAME_UPDATED whenever the scraped game changes, and re-scrape on DOM mutations
 * (both sites are SPAs that re-render the move list without a full page navigation).
 */
export function registerGameProvider(scrape: () => ScrapedGame | null) {
  let lastGame: ScrapedGame | null = null

  const rescan = () => {
    const game = scrape()
    if (game && game.moves.length > 0 && !gamesEqual(lastGame, game)) {
      lastGame = game
      const message: GameUpdatedMessage = { type: 'GAME_UPDATED', game }
      chrome.runtime.sendMessage(message).catch(() => {
        // No listener (e.g. side panel closed) - safe to ignore.
      })
    }
  }

  chrome.runtime.onMessage.addListener((message: RequestGameMessage, _sender, sendResponse) => {
    if (message.type === 'REQUEST_GAME') {
      rescan()
      sendResponse({ game: lastGame })
    }
    return false
  })

  let debounceHandle: ReturnType<typeof setTimeout> | undefined
  const debouncedRescan = () => {
    clearTimeout(debounceHandle)
    debounceHandle = setTimeout(rescan, 400)
  }

  new MutationObserver(debouncedRescan).observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  })

  // The move list often hydrates a moment after document_idle, so retry a few times early on.
  let attempts = 0
  const retryTimer = setInterval(() => {
    rescan()
    attempts += 1
    if ((lastGame && lastGame.moves.length > 0) || attempts >= 15) clearInterval(retryTimer)
  }, 1000)
}
