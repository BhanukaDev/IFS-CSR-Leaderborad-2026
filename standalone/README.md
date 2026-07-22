# IFS Mini Carnival — Standalone Leaderboard

Zero-install version of the leaderboard. No Node, no server, no CDNs — just
static HTML/CSS/JS. Zip this `standalone` folder and hand it to any game
master; they unzip and double-click a file.

## How to run

1. Unzip the folder anywhere on the laptop.
2. Double-click `index.html` (opens in the default browser — Chrome or Edge
   recommended).
3. Open **Control Panel**, and open **Monitor** in a second window (drag it
   to the big screen, press F11 for fullscreen).

That's it — both windows stay in sync automatically as long as they're
opened from the same folder on the same computer.

## How it works (no backend)

- State lives in the browser's `localStorage`, so closing a tab never loses
  data — reopening `control.html` restores exactly where you left off.
- Control and Monitor sync live via `BroadcastChannel`, with a `storage`
  event and a slow poll as fallbacks, so it stays reliable even in browsers
  that handle local-file pages a little differently.
- Poster images are read directly into the state as embedded data — no
  uploads folder needed.
- Export CSV downloads straight from the browser.

## Limitations vs. the original server-based app

- State is scoped to **one browser, one folder path** — it won't sync
  between different browsers or different copies of the folder. Don't move
  or rename the folder mid-game.
- Clearing browser data/history for "All time" can wipe `localStorage` and
  the saved game with it. Use **Export CSV** once a game ends if you want a
  permanent record.
- Very large poster images are stored inline in `localStorage`, which most
  browsers cap around 5–10MB per site — keep posters reasonably sized
  (a compressed JPEG/PNG under a couple MB is plenty).
