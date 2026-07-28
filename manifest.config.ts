import { defineManifest } from '@crxjs/vite-plugin'
import pkg from './package.json'

export default defineManifest({
  manifest_version: 3,
  name: 'Chess Agent',
  version: pkg.version,
  description: 'Ask questions about your chess.com and lichess.org games, grounded in a local Stockfish engine.',
  icons: {
    16: 'public/icons/icon16.png',
    32: 'public/icons/icon32.png',
    48: 'public/icons/icon48.png',
    128: 'public/icons/icon128.png',
  },
  action: {
    default_title: 'Chess Agent',
    default_icon: {
      16: 'public/icons/icon16.png',
      32: 'public/icons/icon32.png',
      48: 'public/icons/icon48.png',
      128: 'public/icons/icon128.png',
    },
  },
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  side_panel: {
    default_path: 'src/sidepanel/index.html',
  },
  options_page: 'src/options/index.html',
  permissions: ['storage', 'sidePanel', 'offscreen', 'activeTab'],
  host_permissions: ['https://api.anthropic.com/*', 'https://api.openai.com/*'],
  content_scripts: [
    {
      matches: ['*://www.chess.com/*', '*://chess.com/*'],
      js: ['src/content/chesscom.ts'],
      run_at: 'document_idle',
    },
    {
      matches: ['*://lichess.org/*'],
      js: ['src/content/lichess.ts'],
      run_at: 'document_idle',
    },
  ],
  web_accessible_resources: [
    {
      resources: ['engine/stockfish-18-lite-single.js', 'engine/stockfish-18-lite-single.wasm'],
      matches: ['<all_urls>'],
    },
  ],
})
