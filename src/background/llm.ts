import type { AgentContext, AgentSettings, ChatTurn } from '@/shared/types'
import { buildSystemPrompt } from '@/shared/prompt'

async function askAnthropic(settings: AgentSettings, systemPrompt: string, history: ChatTurn[], question: string): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': settings.anthropicApiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: settings.anthropicModel,
      max_tokens: 1024,
      system: systemPrompt,
      messages: [...history.map((h) => ({ role: h.role, content: h.content })), { role: 'user', content: question }],
    }),
  })
  if (!res.ok) throw new Error(`Anthropic API error ${res.status}: ${await res.text()}`)
  const data = await res.json()
  const text = (data.content ?? []).map((block: { text?: string }) => block.text ?? '').join('')
  if (!text) throw new Error('Anthropic API returned an empty response.')
  return text
}

async function askOpenAI(settings: AgentSettings, systemPrompt: string, history: ChatTurn[], question: string): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${settings.openaiApiKey}`,
    },
    body: JSON.stringify({
      model: settings.openaiModel,
      messages: [
        { role: 'system', content: systemPrompt },
        ...history.map((h) => ({ role: h.role, content: h.content })),
        { role: 'user', content: question },
      ],
    }),
  })
  if (!res.ok) throw new Error(`OpenAI API error ${res.status}: ${await res.text()}`)
  const data = await res.json()
  const text = data.choices?.[0]?.message?.content
  if (!text) throw new Error('OpenAI API returned an empty response.')
  return text
}

export async function askAgent(
  settings: AgentSettings,
  context: AgentContext,
  history: ChatTurn[],
  question: string,
): Promise<string> {
  const systemPrompt = buildSystemPrompt(context)
  if (settings.provider === 'anthropic') {
    if (!settings.anthropicApiKey) throw new Error('No Anthropic API key configured. Set one in the extension options.')
    return askAnthropic(settings, systemPrompt, history, question)
  }
  if (!settings.openaiApiKey) throw new Error('No OpenAI API key configured. Set one in the extension options.')
  return askOpenAI(settings, systemPrompt, history, question)
}
