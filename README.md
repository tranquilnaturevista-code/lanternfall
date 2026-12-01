[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/tranquilnaturevista-code/lanternfall/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/tranquilnaturevista-code/lanternfall/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

# Lanternfall — Survive the Emberwood

A complete 2D survival game: a lone forager with a lantern wakes in the
Emberwood and must live through five days and five nights. Chop trees, mine
stone, pick berries and mushrooms, build a campfire before dark — and when
the wolves come hunting at night, hold the firelight, swing your axe, and
cook what you kill.

**Entry for the [make.fun bounty "Make the best survival game"](https://make.fun/bounty/best-survival-game-20261130-2200)** ($100, 50 places, closes 2026-12-01 22:00 UTC).

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and open http://localhost:8080). No network, no install, no build step.

- **Move:** WASD or arrow keys. **Swing your axe:** click the mouse (aim with the cursor) — chop trees and rocks, pick bushes, fight wolves.
- **Gather:** trees give wood, rocks give stone, bushes give berries, mushrooms heal a little, flax gives fiber. Everything you gather lands in the inventory bar.
- **Build (stand still and press):** **1** campfire (5 wood + 3 stone), **2** spike wall (4 wood), **3** torch (2 wood + 1 fiber). A lit campfire is the only thing wolves will not step into — and standing in its light at night slowly heals you.
- **Eat:** **Q** eats the best food you carry (cooked meat, then berries, then mushrooms). Hunger drains all the time; at zero hunger your health drains instead.
- **Cook:** stand by a lit campfire and press **C** to turn raw wolf meat into cooked meat (+42 food, +10 health). **F** stokes a fire with wood (+20 fuel).
- **Day & night:** each day lasts 80 seconds. Dusk warns you; at night wolves spawn and hunt — more of them every night. Rain (some days) makes campfires burn twice as fast.
- **Win:** survive until dawn of Day 6. **Lose:** your health reaches zero.
- **Pause:** **P**. **Mute:** **M**.

## The loop

Gather by day → build before dusk → survive the night by the fire → cook
the meat, eat, and do it again, one night harder than the last. Wood spent
on a wall is wood not spent on fire fuel; a berry eaten now is a berry not
saved for the night. Every choice spends one resource to save another.

## Files

- `game/index.html` — the game page (canvas, no network requests)
- `game/src/config.js` — all tuning numbers, colours and layout slots
- `game/src/random.js` — the seeded RNG behind the world and the weather
- `game/src/world.js` — the simulation: player, forest, camp, wolves, clock
- `game/src/render.js` — everything drawn: world, lantern light, HUD, screens
- `game/src/input.js` — keyboard + mouse
- `game/src/sound.js` — synthesized WebAudio sounds, no audio files
- `game/src/shots.js` — the autopilot that stages the four screenshots
- `game/src/main.js` — boot and the one game loop
- `main.ts` — the hand-in program: copies game/ + screenshots/ and writes dossier.json
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `screenshots/` — four real renders of the game's own code (cover, night, build, end)
