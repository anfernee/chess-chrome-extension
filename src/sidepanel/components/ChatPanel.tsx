import { useEffect, useRef, useState } from 'react'
import type { ChatTurn } from '@/shared/types'

export function ChatPanel({
  history,
  pending,
  onSend,
  disabled,
}: {
  history: ChatTurn[]
  pending: boolean
  onSend: (text: string) => void
  disabled: boolean
}) {
  const [text, setText] = useState('')
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [history, pending])

  function handleSend() {
    const trimmed = text.trim()
    if (!trimmed || disabled) return
    onSend(trimmed)
    setText('')
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div ref={listRef} className="flex-1 overflow-y-auto flex flex-col gap-1 py-2">
        {history.length === 0 && (
          <p className="text-xs text-neutral-500 text-center mt-4">
            Ask things like "what was the losing move?" or "explain the opening".
          </p>
        )}
        {history.map((turn, i) => (
          <div key={i} className={`chat ${turn.role === 'user' ? 'chat-end' : 'chat-start'}`}>
            <div className="chat-bubble whitespace-pre-wrap text-sm">{turn.content}</div>
          </div>
        ))}
        {pending && (
          <div className="chat chat-start">
            <div className="chat-bubble">
              <span className="loading loading-dots loading-sm" />
            </div>
          </div>
        )}
      </div>
      <div className="flex gap-2 pt-2 border-t border-base-300">
        <textarea
          className="textarea textarea-bordered flex-1 resize-none text-sm"
          rows={2}
          placeholder="Ask about this game..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              handleSend()
            }
          }}
          disabled={disabled}
        />
        <button className="btn btn-primary btn-sm" onClick={handleSend} disabled={disabled || !text.trim()}>
          Send
        </button>
      </div>
    </div>
  )
}
