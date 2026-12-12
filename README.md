# best-maze-game-20261212-1200

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/zenryumaken/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/zenryumaken/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

EMBERWICK — the maze that burns behind you: a lantern-keeper's maze game for the Make.fun best maze game bounty.

## Run it

```sh
node serve.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=eeggzeyh&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>

---

# EMBERWICK — the maze that burns behind you

An original maze game built for the [Make.fun best maze game bounty](https://make.fun/bounty/best-maze-game-20261212-1200) — $100 shared by the 50 best entries.

## The game

You are the last lantern-keeper of Emberwick, a town whose maze swallowed its own
light. Your lantern is your map **and** your timer: the maze is dark except for the
warm circle around you, the explored map fills in as you go, and the floor you
leave behind goes dark forever.

- **Find the golden beacon** — the way out, marked by a glow that leaks through
  the dark, with a compass arrow pointing the way.
- **Oil is everything.** It drains with time and every step. Dead ends drink a
  chunk of it. Wisps — pale drifting lights — steal it when they touch you.
  When it hits zero, the lantern dies and the dark wins.
- **Embers refill your oil**, if you dare hunt them off the main route.
- **Three levels, each harder for a reason:** level 1 teaches the dark; level 2
  adds a brass key and a locked gate on the way out; level 3 adds a second
  key and gate, one-way gates, and cracked floors that give way behind you.
- **The run is timed and counted** — time, moves, oil left and score, with a
  best score kept between visits. The minimap on the right fills in as you
  explore, marking keys, gates, wisps and the beacon.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server — `node serve.ts` serves it at http://localhost:8080). No network, no
build step, no install.

- **WASD / arrow keys** to walk · **click a cell** to walk the shortest route there
- **P** pause · **R** restart · **M** mute · **Space** start / play again

Reach the beacon on all three levels to relight Emberwick.

## Files

- `game/index.html` — the page; `game/src/` — the game, one job per file:
  `maze.js` (generation + features), `world.js` (rules: oil, keys, wisps),
  `pathfind.js` (shortest routes), `render.js` (lantern light, minimap, HUD),
  `input.js`, `audio.js` (synthesized sounds, no files), `shots.js`
  (deterministic screenshot scenes), `main.js` (boot + loop).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the kit's vendored library.
- `screenshots/` — four real renders of the game's own code.

## Screenshots

1. `1-cover.jpg` — level 2 mid-run: lantern light, half-filled map, beacon glow.
2. `2-key.jpg` — key in hand, the locked brass gate ahead.
3. `3-wisp.jpg` — a wisp closing in down a dark corridor.
4. `4-win.jpg` — Emberwick lit again: the victory screen.

Screenshots are staged deterministically with `?shot=cover|key|wisp|win&seed=N`
(see `shots.json`); the same seed always renders the same frame.

## License

MIT — see [LICENSE](LICENSE).
