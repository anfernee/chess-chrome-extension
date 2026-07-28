# Chess Agent

A Chrome extension that watches games on chess.com or lichess.org and lets you ask an LLM
questions about them, grounded in a local Stockfish engine analysis.

## How it works

- **Content scripts** (`src/content/chesscom.ts`, `src/content/lichess.ts`) scrape the move list
  and player names out of the page DOM whenever it changes.
- **Side panel** (`src/sidepanel`) shows the board, move list, and a chat box. It replays the
  scraped moves with `chess.js` to render any position and to build a PGN.
- **Offscreen document** (`src/offscreen`) hosts a Stockfish WASM engine in a Web Worker. The
  side panel's "Analyze game" button asks the background service worker to evaluate every
  position; results (eval, best move, blunder/mistake/inaccuracy tags) feed both the eval bar and
  the chat context.
- **Background service worker** (`src/background`) routes messages, manages the offscreen
  document's lifecycle, and calls the LLM (Anthropic or OpenAI, whichever you configure) with the
  game's PGN and engine analysis as context.
- **Options page** (`src/options`) stores your API key and provider choice in
  `chrome.storage.local` - keys are only ever sent directly to the provider you pick, never
  anywhere else.

## Setup

```
npm install
npm run build
```

Then in Chrome:

1. Go to `chrome://extensions`, enable **Developer mode**.
2. Click **Load unpacked** and select the `dist/` folder.
3. Click the extension's icon to open the side panel, then click **Settings** (or right-click the
   icon → Options) to add an Anthropic or OpenAI API key.
4. Open a game on chess.com or lichess.org. The side panel should pick up the move list
   automatically.

For active development, `npm run dev` starts CRXJS's Vite dev server with HMR - load the `dist/`
folder the same way and it'll hot-reload as you edit.

## Known limitations

- **DOM scraping is best-effort.** Both sites are frequently-redesigned single-page apps, so the
  CSS selectors in `src/content/*.ts` are educated guesses, not something scraped against a live
  page during development. There's a text-pattern fallback scanner (`fallbackFindMoves` in
  `src/content/common.ts`) that looks for SAN-shaped move tokens anywhere on the page and finds
  the DOM subtree that contains most of them, so it should keep working even if the named
  selectors drift - but if a side panel shows "no game detected" on a page that clearly has one,
  the selectors at the top of the relevant `src/content/*.ts` file are the place to fix it (open
  DevTools on the game page and inspect the actual move-list markup).
- **Stockfish is GPLv3-licensed.** Fine for personal use as built here; if you ever publish this
  extension publicly, make sure you comply with the license (source availability, etc).
- **Engine analysis is sequential and single-threaded** (the bundled `stockfish-18-lite-single`
  build, chosen so it works without cross-origin-isolation headers). A full game analysis takes
  roughly `moves × analysisDepthMs` - tune the depth in Settings if it's too slow.
