[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/markcc830-creator/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/markcc830-creator/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Street Strikers — 90-Second Cup

Entry for the make.fun bounty
[best-soccer-game-20261207-1600](https://make.fun/bounty/best-soccer-game-20261207-1600):
a complete, original soccer game that plays offline in a desktop browser,
built from scratch in a single session.

## The game

A 2D top-down street soccer match, 4v4, 90 seconds on the clock. You are the
Strikers (blue) against the Rovers (red). You control whichever Striker is
nearest the ball — the game switches for you — and your goalkeeper and
teammates are AI.

- **Pitch, goals, scoreboard, clock:** a striped pitch with two goals, a
  scoreboard and a 90-second clock; a match that ends at full time.
- **Passing, pressing, shooting, stamina:** pass to the open teammate (X or
  click), shoot at the far corner (SPACE or click in the goal mouth), sprint
  on SHIFT while your stamina lasts. A shot rises off the turf and the crowd
  bounces and throws confetti when the ball crosses the line.
- **AI:** the Rovers press, pass and shoot; both goalkeepers track the ball
  and dive at incoming shots; your teammates spread into support positions
  and make runs.
- **Deterministic:** every match is seeded. `?seed=1` always builds the same
  match, and `?shot=start|play|end&seed=1` renders the three screenshots.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Play with WASD or arrow keys (move), X (pass), SPACE (shoot), SHIFT
(sprint), click the pitch (pass toward that spot), P to pause, R to play
again after full time. `node main.ts` (with `MAKEFUN_OUTPUT_DIR=out`
outside the grader) copies `game/` and `screenshots/` to the output
directory and writes `dossier.json`, the summary the judge reads.

## How it is built

Pure static files, no build step, no network: `game/index.html` plus seven
small modules, one job each — `random.js` (seeded RNG), `config.js` (every
tunable number), `world.js` (state, physics, AI, goals, clock), `input.js`
(keyboard, mouse and the bot that plays the scripted matches), `render.js`
(every pixel), `shots.js` (the three deterministic screenshot states) and
`main.js` (bootstrap and loop). `main.ts` hands the game in with the kit's
`buildDossier`.

## Referral

make.fun referral code: `b3znz7g0`

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
