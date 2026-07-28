import { Chess } from 'chess.js'

const PIECE_GLYPH: Record<string, string> = {
  p: '♟',
  n: '♞',
  b: '♝',
  r: '♜',
  q: '♛',
  k: '♚',
}

export function Board({ fen }: { fen: string }) {
  const board = new Chess(fen).board()

  return (
    <div className="grid grid-cols-8 aspect-square w-full max-w-[320px] mx-auto rounded overflow-hidden shadow">
      {board.flatMap((row, rankIdx) =>
        row.map((cell, fileIdx) => {
          const isLight = (rankIdx + fileIdx) % 2 === 0
          const glyph = cell ? PIECE_GLYPH[cell.type] : ''
          return (
            <div
              key={`${rankIdx}-${fileIdx}`}
              className={`flex items-center justify-center text-2xl aspect-square ${isLight ? 'bg-amber-100' : 'bg-amber-700'}`}
            >
              {cell && (
                <span
                  className={
                    cell.color === 'w'
                      ? 'text-white [text-shadow:_0_1px_2px_rgb(0_0_0_/_70%)]'
                      : 'text-neutral-900'
                  }
                >
                  {glyph}
                </span>
              )}
            </div>
          )
        }),
      )}
    </div>
  )
}
