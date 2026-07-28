import { useEffect, useState } from 'react'
import type { AgentSettings } from '@/shared/types'
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY } from '@/shared/types'

const DEPTH_OPTIONS = [
  { label: 'Fast (~0.5s/move)', value: 500 },
  { label: 'Balanced (~0.8s/move)', value: 800 },
  { label: 'Deeper (~1.5s/move)', value: 1500 },
  { label: 'Thorough (~3s/move)', value: 3000 },
]

export function App() {
  const [settings, setSettings] = useState<AgentSettings>(DEFAULT_SETTINGS)
  const [loaded, setLoaded] = useState(false)
  const [savedAt, setSavedAt] = useState<number | null>(null)

  useEffect(() => {
    chrome.storage.local.get(SETTINGS_STORAGE_KEY).then((stored) => {
      setSettings({ ...DEFAULT_SETTINGS, ...(stored[SETTINGS_STORAGE_KEY] ?? {}) })
      setLoaded(true)
    })
  }, [])

  async function save() {
    await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: settings })
    setSavedAt(Date.now())
  }

  function update<K extends keyof AgentSettings>(key: K, value: AgentSettings[K]) {
    setSettings((s) => ({ ...s, [key]: value }))
  }

  if (!loaded) return null

  return (
    <div className="max-w-xl mx-auto p-6 flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">Chess Agent Settings</h1>
        <p className="text-sm text-neutral-400 mt-1">
          API keys are stored locally in your browser (chrome.storage.local) and only ever sent directly to the
          provider you choose below - never to any third-party server.
        </p>
      </div>

      <div className="form-control">
        <label className="label">
          <span className="label-text">LLM provider</span>
        </label>
        <div className="join">
          <button
            className={`btn join-item ${settings.provider === 'anthropic' ? 'btn-active' : ''}`}
            onClick={() => update('provider', 'anthropic')}
          >
            Anthropic (Claude)
          </button>
          <button
            className={`btn join-item ${settings.provider === 'openai' ? 'btn-active' : ''}`}
            onClick={() => update('provider', 'openai')}
          >
            OpenAI
          </button>
        </div>
      </div>

      <div className="card bg-base-200 p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-sm">Anthropic</h2>
        <label className="form-control">
          <span className="label-text text-xs">API key</span>
          <input
            type="password"
            className="input input-bordered input-sm"
            placeholder="sk-ant-..."
            value={settings.anthropicApiKey}
            onChange={(e) => update('anthropicApiKey', e.target.value)}
          />
        </label>
        <label className="form-control">
          <span className="label-text text-xs">Model</span>
          <input
            type="text"
            className="input input-bordered input-sm"
            value={settings.anthropicModel}
            onChange={(e) => update('anthropicModel', e.target.value)}
          />
        </label>
      </div>

      <div className="card bg-base-200 p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-sm">OpenAI</h2>
        <label className="form-control">
          <span className="label-text text-xs">API key</span>
          <input
            type="password"
            className="input input-bordered input-sm"
            placeholder="sk-..."
            value={settings.openaiApiKey}
            onChange={(e) => update('openaiApiKey', e.target.value)}
          />
        </label>
        <label className="form-control">
          <span className="label-text text-xs">Model</span>
          <input
            type="text"
            className="input input-bordered input-sm"
            value={settings.openaiModel}
            onChange={(e) => update('openaiModel', e.target.value)}
          />
        </label>
      </div>

      <label className="form-control">
        <span className="label-text">Engine analysis depth per move</span>
        <select
          className="select select-bordered select-sm"
          value={settings.analysisDepthMs}
          onChange={(e) => update('analysisDepthMs', Number(e.target.value))}
        >
          {DEPTH_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-center gap-3">
        <button className="btn btn-primary btn-sm" onClick={save}>
          Save
        </button>
        {savedAt && <span className="text-xs text-success">Saved.</span>}
      </div>
    </div>
  )
}
