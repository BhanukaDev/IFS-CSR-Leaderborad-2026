# 🎪 IFS Mini Carnival — CSR Game Leaderboard

A small, self-contained leaderboard app that **each game master runs locally on
their own laptop**. One laptop = one game.

- **Control panel** — set up the game, add players, run the stopwatch, enter
  scores, fix mistakes, and announce the winner.
- **Monitor / big screen** — a live leaderboard with an animated winner reveal
  for the crowd.

Both views stay in sync in real time (via a tiny Node server), and all results
are saved to disk so nothing is lost if a browser is closed by accident.

> **No Node installed? Use `webapp/` instead.** It's a zero-install version
> of this same app — no Node, no server, no build step. Just zip the
> `webapp` folder, unzip it on any laptop, and double-click `index.html`.
> See [`webapp/README.md`](webapp/README.md) for details. The rest of this
> README covers the original Node/server version below.

---

## Game types

| Type | How ranking works |
|------|-------------------|
| 🎯 **Highest score** | Higher score wins. Optionally turn on *"Time breaks ties"* to also run the stopwatch — the faster player wins when scores are equal. |
| ⏱️ **Least time** | Fastest recorded time wins. Use the stopwatch to record each player's run. |

---

## Requirements

- [Node.js](https://nodejs.org) 18 or newer (check with `node -v`).

## Setup (one time)

Open a terminal **in this folder** and run:

```bash
npm run install:all
```

This installs both the server and the web app.

## Run the app

```bash
npm start
```

Then, on the **same laptop**, open two browser windows:

- 🎛️ Control panel → <http://localhost:4000/control>
- 🖥️ Monitor (drag to the big screen, press F11 for fullscreen) → <http://localhost:4000/monitor>

> Tip: from the Control panel there is an **"Open Monitor"** button that opens
> the monitor in a new window for you.

That's it. Keep the terminal window open while the game runs.

---

## Using it during the carnival

1. **Set up** the game in the Control panel: type the game name, pick the
   scoring type, optionally upload a poster (used as the monitor background).
2. **Add players** as they line up.
3. Play:
   - *Score games:* type each player's score in their row (or use the stopwatch
     too if "Time breaks ties" is on).
   - *Time games:* pick the player in the **Timing player** dropdown, then
     **Start / Stop** the stopwatch — the time attaches to that player.
4. **Fix mistakes anytime** — every score, time and name is editable directly in
   the player row (rename with the ✏️ button).
5. **Announce the winner** — click **"End game & announce winner"**. The Monitor
   plays a full-screen celebration. By default the current #1 wins; you can
   override the winner from the dropdown. Use **"Reopen game"** to hide the
   celebration and keep going.
6. **Export** results anytime with **Export CSV**.

---

## Where data is stored

Everything lives under `server/data/` on the game master's laptop:

- `state.json` — the live game state (auto-saved).
- `uploads/` — uploaded posters.

Deleting `state.json` (or clicking **Reset game**) starts fresh.

## Development

```bash
npm run dev
```

Runs the Vite dev server (with hot reload) on <http://localhost:5173> and the
API/websocket server on port 4000. Change the server port with `PORT=5000 npm start`.
