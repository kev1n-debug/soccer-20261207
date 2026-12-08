# The Sunset Derby

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/kev1n-debug/soccer-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/kev1n-debug/soccer-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

<sub>Entered on [make.fun](https://make.fun/?ref=qdy11j1e&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>

An original top-down 2D soccer game, built for the
[make.fun best soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).
Harbor Reds vs Cliff Blues, 5v5, on a sunset pitch by the harbour. A two-minute match:
most goals wins.

## How it plays

You steer the Red nearest the ball. Build a move with passes, beat the press, and shoot
before your stamina goes.

- **Passing** — Space passes to the best-positioned teammate, or click a teammate to
  pass to them. A good pass travels and the receiver takes it in stride.
- **Pressing** — the nearest Blue presses the carrier while the rest mark and cut
  passing lanes. Pressing drains the presser's stamina: a presser who chases all game
  goes slow.
- **Shooting** — S (or a click on the opponent's goal) shoots when you are in the
  attacking third. Shot power follows the shooter's stamina, and a shot rises off the
  turf while its shadow stays on the ground.
- **Stamina** — sprinting (hold Shift) drains it, standing restores it. Low stamina
  means slower running and weaker shots, so shaping a move beats chasing the ball.
- **The match** — the clock runs 02:00 to 00:00, the scoreboard shows the score and the
  time, goals bring a celebration and a crowd wave, and full time shows the result with
  a play-again button. The goalkeeper holds the line and dives at on-target shots.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrow keys | Move (S also shoots while you have the ball in range) |
| Shift (hold) | Sprint — drains stamina |
| Space | Pass to the best teammate |
| S | Shoot (in the attacking third) |
| Click a teammate | Pass to them |
| Click the opponent's goal | Shoot at it |
| P / Esc | Pause — P resumes |
| R | Play again after full time |

## Play it

The game is plain static files under `game/` — no build step, no network request, no
library. Serve the folder with any static server and open `game/index.html` in a
desktop browser:

```sh
node serve.ts   # serves game/ on http://localhost:8080 (development convenience)
```

## Layout

- `game/index.html` — canvas, HUD, screens, banners
- `game/css/style.css` — layout
- `game/js/config.js` — pitch, teams, timings, stamina rates
- `game/js/random.js` — seeded RNG (deterministic staged screenshots)
- `game/js/input.js` — keyboard + mouse input
- `game/js/world.js` — match state: players, ball physics, pass/shot, stamina, goals, clock
- `game/js/ai.js` — teammate runs, opponent pressing/marking/build-up, goalkeepers, autopilot
- `game/js/render.js` — pitch, players, ball, crowd, scoreboard, banners
- `game/js/shots.js` — staged screenshot scenes (`?shot=kickoff|pass|shot|fulltime`)
- `game/js/main.js` — boot, loop, screens, play-again
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` with the vendored make.fun library
- `screenshots/` — 4 renders of the game's own code (kickoff, pass, shot, full time)

## License

MIT — see `LICENSE`.
