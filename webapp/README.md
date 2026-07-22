# IFS Mini Carnival — Leaderboard (no-install version)

Zero-install version of the leaderboard: no Node, no server, no build step —
just static HTML/CSS/JS. Zip this `webapp` folder and hand it to any game
master; they unzip and double-click a file. Nothing to install.

## How to run

1. Unzip the folder anywhere on the laptop.
2. Double-click `index.html` (opens in the default browser — **Chrome or
   Edge recommended**).
3. Open **Control Panel**, and open **Monitor** in a second window (drag it
   to the big screen, press F11 for fullscreen).

That's it — both windows stay in sync automatically as long as they're
opened from the same folder, in the same browser, on the same laptop.

## How it works (no backend)

- Game state lives in the browser's `localStorage` — closing a tab never
  loses data; reopening `control.html` restores exactly where you left off.
- Control and Monitor sync live via `BroadcastChannel` and the `storage`
  event, with a slow poll as a fallback, so it stays reliable across
  browsers.
- Poster images are resized in the browser and embedded directly in the
  state — no uploads folder needed.
- Export CSV downloads straight from the browser.

## Limitations vs. the original server-based app (`client/` + `server/`)

- State is scoped to **one browser on one laptop** — it won't sync between
  different browsers, or between two laptops. Use **Export CSV** once a
  game ends if you want a permanent record.
- Clearing browser history/"site data" for this browser can wipe the saved
  game. Export CSV as a backup before doing that.
- Very large poster photos are stored inline in `localStorage` (capped
  around 5–10MB per browser) — the app auto-resizes anything you upload, so
  this is rarely an issue in practice.
- Firefox isolates `file://` pages more strictly than Chrome/Edge in some
  versions, which can affect tab sync — Chrome or Edge is recommended.
