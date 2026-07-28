import type { AnnotatedMove, MoveClassification } from '@/shared/types'

const CLASS_COLORS: Partial<Record<MoveClassification, string>> = {
  blunder: 'text-error font-semibold',
  mistake: 'text-warning font-semibold',
  inaccuracy: 'text-yellow-400',
}

interface MovePair {
  moveNo: number
  white?: { ply: number; san: string }
  black?: { ply: number; san: string }
}

export function MoveList({
  moves,
  currentPly,
  onSelectPly,
  annotations,
}: {
  moves: string[]
  currentPly: number
  onSelectPly: (ply: number) => void
  annotations?: AnnotatedMove[]
}) {
  const pairs: MovePair[] = []
  for (let i = 0; i < moves.length; i++) {
    const ply = i + 1
    if (i % 2 === 0) {
      pairs.push({ moveNo: Math.floor(i / 2) + 1, white: { ply, san: moves[i] } })
    } else {
      pairs[pairs.length - 1].black = { ply, san: moves[i] }
    }
  }

  const classificationFor = (ply: number) => annotations?.find((a) => a.ply === ply)?.classification

  return (
    <div className="flex flex-col gap-0.5 overflow-y-auto max-h-40 text-sm font-mono">
      {pairs.map((pair) => (
        <div key={pair.moveNo} className="flex gap-1 items-center">
          <span className="text-neutral-500 w-6 shrink-0 text-right">{pair.moveNo}.</span>
          {pair.white && (
            <button
              className={`btn btn-ghost btn-xs justify-start ${
                pair.white.ply === currentPly ? 'btn-active' : ''
              } ${CLASS_COLORS[classificationFor(pair.white.ply) as MoveClassification] ?? ''}`}
              onClick={() => onSelectPly(pair.white!.ply)}
            >
              {pair.white.san}
            </button>
          )}
          {pair.black && (
            <button
              className={`btn btn-ghost btn-xs justify-start ${
                pair.black.ply === currentPly ? 'btn-active' : ''
              } ${CLASS_COLORS[classificationFor(pair.black.ply) as MoveClassification] ?? ''}`}
              onClick={() => onSelectPly(pair.black!.ply)}
            >
              {pair.black.san}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
