import { Chess } from 'chess.js'
import type { AnnotatedMove, MoveClassification, PositionEval } from './types'

/** Converts a UCI move (e.g. "e7e8q") played from `fen` into SAN (e.g. "e8=Q+"). Returns null if illegal. */
export function uciToSan(fen: string, uci: string): string | null {
  try {
    const chess = new Chess(fen)
    const from = uci.slice(0, 2)
    const to = uci.slice(2, 4)
    const promotion = uci.length > 4 ? uci.slice(4, 5) : undefined
    const move = chess.move({ from, to, promotion })
    return move?.san ?? null
  } catch {
    return null
  }
}

/** Side to move from a FEN string ('w' or 'b'). */
export function sideToMove(fen: string): 'w' | 'b' {
  const field = fen.split(' ')[1]
  return field === 'b' ? 'b' : 'w'
}

/**
 * Replays SAN moves from the start position and returns the FEN after each ply (ply 0 = start
 * position). chess.js throws on an illegal move, so a corrupted scrape stops early rather than
 * crashing the caller - the valid prefix is still usable.
 */
export function fensForMoves(moves: string[]): string[] {
  const chess = new Chess()
  const fens = [chess.fen()]
  for (const san of moves) {
    try {
      chess.move(san)
    } catch {
      break
    }
    fens.push(chess.fen())
  }
  return fens
}

/** Whether every move in the list replays legally from the start position. */
export function isValidMoveSequence(moves: string[]): boolean {
  const chess = new Chess()
  for (const san of moves) {
    try {
      chess.move(san)
    } catch {
      return false
    }
  }
  return true
}

export function movesToPgn(moves: string[], headers: Record<string, string> = {}): string {
  const chess = new Chess()
  for (const [key, value] of Object.entries(headers)) chess.setHeader(key, value)
  for (const san of moves) chess.move(san)
  return chess.pgn()
}

/** Centipawn loss thresholds, roughly matching common lichess-style classification. */
const THRESHOLDS: { max: number; label: MoveClassification }[] = [
  { max: 20, label: 'best' },
  { max: 50, label: 'good' },
  { max: 100, label: 'inaccuracy' },
  { max: 200, label: 'mistake' },
  { max: Infinity, label: 'blunder' },
]

function classificationForLoss(lossCp: number): MoveClassification {
  return THRESHOLDS.find((t) => lossCp <= t.max)!.label
}

/** Turns a mate score into an effective centipawn number for loss comparisons (capped, signed by side to move). */
function effectiveCp(evalu: PositionEval): number {
  if (evalu.mate !== null) return evalu.mate > 0 ? 10000 : -10000
  return evalu.evalCp ?? 0
}

/**
 * Given per-ply engine evals (index 0 = start position, index i = position after move i),
 * classify each played move by how much centipawn eval the mover gave up.
 */
export function classifyMoves(moves: string[], evals: PositionEval[]): AnnotatedMove[] {
  const annotated: AnnotatedMove[] = []
  for (let i = 0; i < moves.length; i++) {
    const before = evals[i]
    const after = evals[i + 1]
    if (!before || !after) {
      annotated.push({ ply: i + 1, san: moves[i], evalAfter: after ?? before, classification: null })
      continue
    }
    const whiteToMove = i % 2 === 0
    const cpBefore = effectiveCp(before)
    const cpAfter = effectiveCp(after)
    // Loss is measured from the perspective of the side that just moved.
    const loss = whiteToMove ? cpBefore - cpAfter : cpAfter - cpBefore
    const classification = classificationForLoss(Math.max(0, loss))
    annotated.push({ ply: i + 1, san: moves[i], evalAfter: after, classification })
  }
  return annotated
}
