import { classifyMoves, movesToPgn } from './chess'
import type { AgentContext } from './types'

export function buildSystemPrompt(context: AgentContext): string {
  const { site, white, black, whiteElo, blackElo, result, moves, currentPly, evals } = context

  const pgn = movesToPgn(moves, {
    White: white,
    Black: black,
    ...(whiteElo ? { WhiteElo: whiteElo } : {}),
    ...(blackElo ? { BlackElo: blackElo } : {}),
    ...(result ? { Result: result } : {}),
  })

  let annotationBlock = ''
  if (evals && evals.length === moves.length + 1) {
    const annotated = classifyMoves(moves, evals)
    const notable = annotated.filter((a) => a.classification && a.classification !== 'best' && a.classification !== 'good')
    const lines = notable.map((a) => {
      const mover = a.ply % 2 === 1 ? white : black
      const moveNo = Math.ceil(a.ply / 2)
      const moveNoLabel = `${moveNo}${a.ply % 2 === 1 ? '.' : '...'}`
      const evalStr =
        a.evalAfter.mate !== null ? `mate in ${Math.abs(a.evalAfter.mate)}` : `${(a.evalAfter.evalCp! / 100).toFixed(2)}`
      return `${moveNoLabel} ${a.san} by ${mover}: ${a.classification!.toUpperCase()} (eval after: ${evalStr}, engine preferred ${a.evalAfter.bestMove ?? '?'})`
    })
    annotationBlock =
      lines.length > 0
        ? `\n\nLocal Stockfish analysis flagged these moves as inaccuracies or worse (positive eval favors White):\n${lines.join('\n')}`
        : '\n\nLocal Stockfish analysis found no significant inaccuracies, mistakes, or blunders in this game.'
  } else {
    annotationBlock = '\n\nNo engine analysis has been run yet for this game - reason about it from the moves alone, and mention that running "Analyze Game" would give grounded evaluations.'
  }

  return `You are a chess coach discussing a specific game played on ${site}. Answer the user's questions about this game clearly and concisely, referencing move numbers and SAN notation. When engine analysis is available, ground your claims in it rather than inventing evaluations that contradict it.

Game: ${white}${whiteElo ? ` (${whiteElo})` : ''} vs ${black}${blackElo ? ` (${blackElo})` : ''}${result ? `, result: ${result}` : ''}

PGN:
${pgn}

The user is currently viewing the position after ply ${currentPly} of ${moves.length}.${annotationBlock}`
}
