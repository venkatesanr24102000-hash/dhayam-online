# Dhayam – Multiplayer edition (2, 4 or 6 players in two teams, spectators)

Two-player Dhayam board game (Red vs Blue) with 1 to 12 coins (+ / − buttons) each, two throwing sticks, captures with sound, and Play vs Computer / Pass & Play modes.

## Folders
```
index.html            page structure (all screens)
manifest.webmanifest  installable-app info      sw.js  offline cache
css/style.css         all styling
js/                   (loaded in this order)
  config.js           constants, shared state, screen switching
  board.js            board coordinates + SVG board drawing
  rules.js            move rules, captures, turns, throws, computer player
  animation.js        coin walk, capture animation + sound, dice roll + sound
  render.js           players bar, coins, dice values, win screen
  game.js             menus, setup, start / leave game
  online.js           online client: WebSocket connection, waiting room, reconnect, spectators
assets/audio/         capture_sword.mp3, ghost_wail.mp3, dice_roll.wav
assets/images/        dice_0..3.png (stick faces)
assets/icons/         app icons
server/server.js      Node server: serves the game + WebSocket rooms (authoritative dice, moves, turns)
server/engine.js      runs the ORIGINAL js/rules.js on the server, one sandbox per room
test/e2e.js           automated multiplayer test (bots)
render.yaml           Render blueprint      package.json  start script + dependency (ws)
python/server.py      old offline-only static server (no multiplayer)
python/analyze_audio.py  makes the loudness envelope used for sound sync
python/build_single_file.py  builds dist/dhayam-single.html (everything inlined in one file)
```

## Run it locally
```
npm install
npm start
```
Open http://localhost:8000 (or the printed port). Open it in two browser windows to test: use a normal window and a private window, or add `?p=2` to the second tab's address (each device/tab needs its own identity).
Offline modes (vs Computer, Pass & Play) still work anywhere, even without the server.

## Deploy on Render (via GitHub)
1. Create a GitHub repo and upload the **contents** of this folder (package.json must be at the repo root). Do not upload `node_modules`.
2. Render dashboard > **New > Web Service** > connect the repo, or **New > Blueprint** to use `render.yaml`.
3. If you create it by hand use: Runtime **Node**, Build Command `npm install`, Start Command `npm start`, Health Check Path `/healthz`.
4. Do not set a port: the server reads Render's `PORT` automatically and listens on 0.0.0.0. WebSockets work on Render with no extra setting.
5. Open your `https://<name>.onrender.com` link. Everyone (players and spectators) uses that same link; pages connect to `wss://` on the same host by themselves.

Optional environment variables: `RECONNECT_GRACE_MS` (default 240000 = 4 min), `MAX_SPECTATORS` (default 10), `ROLL_MS`, `MAX_ROOMS`.

**Render free plan:** the service sleeps after ~15 minutes without traffic and restarts when visited; rooms live in server memory, so a restart (sleep, redeploy, crash) ends active rooms. Use a paid instance for always-on play. Run a single instance only (rooms are not shared between instances).

## How online play works
- The **server is the referee**. It rolls the dice, validates every move with the original `js/rules.js` (loaded unchanged), applies it, and broadcasts the new state. Clients only send *throw* / *move* requests, so dice, turns, moves and captures are identical on every screen and conflicting or duplicate actions are rejected.
- Dice: all screens play the original dice animation and sound for the same server-chosen result.
- **Rooms:** create a room, share the 5-letter code. The host picks the match size when creating the room (and can change it in the lobby): **2 players** (1 Red + 1 Blue), **4 players** (2 + 2) or **6 players** (3 + 3). Only these sizes can start; 1, 3 and 5 players cannot. Turn order alternates the teams (Red, Blue, Red, Blue, …). Once both teams are full, new people can only join as spectators. The lobby shows `Red x/y`, `Blue x/y`, the number of spectators and `Game status: Ready to Start.`; the server re-checks everything (equal teams, exactly the selected number of players, unique ids, valid teams) when the host presses Start.
- **Spectators:** up to 10 per room (`MAX_SPECTATORS`), can join in the waiting room or at any time while a game is running, see the live board, dice, moves, captures and turns, and cannot throw or move (enforced on the server). They never count towards the 2/4/6 players, are never in a team and are not in the game's player list. A spectator who reconnects (same device) is the same spectator again, even if player seats are free.
- **Disconnects:** if a player's connection drops (closed tab, network loss, phone sleeping) the game does **not** end. Everyone sees a "waiting to rejoin" countdown for 4 minutes. The page reconnects by itself; a reloaded page also rejoins automatically. Rejoining with the same room code (same device, or another device using the same name) restores the seat and the game continues from the exact state. Their turn simply waits.
- If the seat is not reclaimed within 4 minutes the player is treated as having left (their turns are skipped; if the whole team is gone the other team wins). Pressing **Quit** is an intentional leave and releases the seat immediately.
- Names are sanitised on the server. The private device token never leaves the device; other clients only see a public seat id.

## Tests
`npm test` starts the server and plays full games with bots (2/4/6 players, players + spectators, mid-game spectator join, disconnect/rejoin, seat takeover, grace expiry, wrong player counts, spectator actions, first-1 rule invariants).
`npm run test:firstone` runs the rule tests for the individual first-1 unlock (2, 4 and 6 players, no server needed).

## Notes
- `dist/dhayam-single.html` is the single-file build for offline modes only (online play needs the server).
- Changes to the original game code are limited to: `js/online.js` (rewritten for WebSocket), `js/config.js` (removed the Claude-database bootstrap), two one-line hooks in `js/rules.js` (`doThrow`/`tapCoin` send the action to the server when online), a connection banner (`#dcn`) in `index.html`/`css`, and `sw.js` (network-first so new deployments are not hidden by the cache).

## Rule additions (this version)
- **Dice validation** (`dead()` in `js/rules.js`): a thrown value that no pawn can ever use is discarded; if it was a bonus value (1/5/6/12) and nothing else can move, there is no extra throw and the turn passes. Pawns still in base keep values alive (a later 1 can free them). Values may be split across different pawns; works for any pawn count.
- **Final pawn on 56** (`fin()`): when every unfinished pawn is on 56 only a 1 is valid; it finishes one pawn and the turn passes with no extra throw. Other values are discarded and the turn passes.
- **Killing Bonus**: one bonus per movement set (the flag now resets when the bonus throw is granted, so a later set can earn another).
- Smooth movement: coins glide along the whole path in one continuous motion (js/animation.js `walk`), captured coins slide back instead of ticking.
- War-theme UI: parchment background on every screen, logo on splash and home, bronze/crimson/steel buttons with sword, shield and banner icons. Board restyled with `assets/images/board_bg.jpg` (your texture rotated 90 degrees). Coins per player can be any number from 1 to 12.
- `npm run test:rules` runs `test/rules.js` (no dependencies needed).
- **Capture effects** (all modes: vs Computer, Pass & Play, online; display only, `js/animation.js` + `js/render.js`): the sword sound (`assets/audio/capture_sword.mp3`) plays at the hit and a blood splash appears on the square and fades away in 2.6 s. The captured coin turns into a ghost, floats back along the same path in reverse to its base circle while `assets/audio/ghost_wail.mp3` plays, and the sound stops when the ghost arrives. There the ghost turns back into a coin of its own colour. The game waits until the ghost is home.
- The highlighted value box in the pool uses the colour of the team that is playing (red for Red, blue for Blue).
- **Individual First 1 Unlock**: every player (identified by their unique id, not by team) has their own `hasRolledFirstOne` flag in the game state (`S.pl[i]`). It is set only when that player throws a 1. A teammate's or opponent's 1 never changes it. Before a player's own first 1, a 5, 6 or 12 only gives its extra throw (not kept as a movement value) and a 2, 3 or 4 ends the turn. After it, that player's values are kept and can be used. The flag is part of the state the server broadcasts, so all clients see it (🔒 in the players bar means "not unlocked yet"), it survives reconnects, and every new match starts with all flags false. This replaces the old team-wide `en` flag. Who may move coins during a team's turn: the thrower and any teammate who has also thrown their own first 1 (a teammate who is still locked does not take part in movement decisions; the server enforces it).
- **2 / 4 / 6 players**: see "Rooms" above. Server messages: `create {size}`, `size {size}` (host, lobby only), `pick`, `start`. The room info sent to clients now includes `size` and `cap` (seats per team).
