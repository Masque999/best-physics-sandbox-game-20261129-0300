[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Masque999/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Masque999/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

# Tumbleyard — Physics Sandbox

A 2D physics sandbox game that runs from static files: stack crates, swing
chains, roll wheels, blast things apart, and rebuild. Three ★ challenges
give it goals beyond free play: **Topple the Tower**, **Bridge the Gap**,
and **Sink the Basket**.

## Play

```sh
node serve.ts            # serves game/ at http://localhost:8080
```

Open it in desktop Chrome. Pick a tool (keys 1–0), click the yard to
build. **Grab** drags parts around — fling them to smash things. Space
pauses, C resets the scene, G toggles zero gravity.

## How it works

- `game/src/physics.js` — a small rigid-body engine written for this game:
  circles and boxes, SAT collision, impulse solving with friction and
  restitution, distance joints, sleeping piles. Fixed 1/120 s steps, so the
  same inputs always replay the same motion.
- `game/src/world.js` — the room, spawning, particles, scoring and the
  three challenge modes.
- `game/src/input.js` — mouse/touch tools and the grab spring.
- `game/src/render.js` — all canvas vector drawing; no image assets.
- `game/src/audio.js` — synthesised WebAudio sounds, no audio files.
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=name`).
- `game/src/config.js` — every tuning number, material and tool in one place.
- `game/src/random.js` — seeded RNG; the sim never uses `Math.random()`.

## Hand-in

`main.ts` copies `game/` and `screenshots/` to `MAKEFUN_OUTPUT_DIR`
(default `/output`) and writes `dossier.json` with the kit's `buildDossier`.

## License

MIT — see `LICENSE`.
