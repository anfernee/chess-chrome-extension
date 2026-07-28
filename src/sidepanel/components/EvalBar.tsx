import type { PositionEval } from '@/shared/types'

export function EvalBar({ evalu }: { evalu: PositionEval | null }) {
  if (!evalu) return null

  let whitePct = 50
  if (evalu.mate !== null) {
    whitePct = evalu.mate > 0 ? 100 : 0
  } else if (evalu.evalCp !== null) {
    whitePct = 50 + Math.max(-50, Math.min(50, evalu.evalCp / 10))
  }

  const label = evalu.mate !== null ? `#${Math.abs(evalu.mate)}` : (evalu.evalCp! / 100).toFixed(2)

  return (
    <div className="w-full">
      <div className="h-3 w-full rounded overflow-hidden bg-neutral-800">
        <div className="h-full bg-neutral-100 transition-all" style={{ width: `${whitePct}%` }} />
      </div>
      <div className="text-xs text-center mt-1 font-mono text-neutral-400">
        {label}
        {evalu.bestMove && <span className="ml-2 text-neutral-500">best: {evalu.bestMove}</span>}
      </div>
    </div>
  )
}
