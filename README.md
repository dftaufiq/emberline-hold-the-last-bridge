# EMBERLINE — Hold the Last Bridge

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/dftaufiq/emberline-hold-the-last-bridge/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/dftaufiq/emberline-hold-the-last-bridge/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game in the browser: four lantern-keepers hold a
diagonal stone bridge over an ember chasm against three waves of ash golems.
Every keeper who falls puts out a lantern in the HUD. Survive 8 rounds — or
shatter every wave.

![Cover: mid-battle with move/range overlays and damage preview](screenshots/1-cover.jpg)

## How to play

- **Mouse:** click a blue tile to move (the number is the move cost), hover a
  golem in red-edged range to see the big damage preview (`7 DMG · 85%`),
  click it to strike. Buttons: class ability and End Turn.
- **Keyboard:** arrow keys move the cursor, Enter confirms, `Q` uses the class
  ability, `Space` ends the activation, `R` restarts.
- Turns run fastest-first; the strip at the top is the live turn order.

## The four lantern-keepers

| Keeper | Role | Ability |
|---|---|---|
| Lantern Knight | Melee wall, 22 HP | **Kindle** — heal self + adjacent allies 5 |
| Ember Archer | Range 3 finisher | **Piercing Shot** — range 4, ignores cover |
| Ash Alchemist | Area damage | **Cross Flask** — bursts on a tile + its 4 neighbours |
| Rope Warden | Battlefield control | **Hook & Drag** — pull a golem 2 tiles, ideally into the ember |

Combos are the game: the Warden drags a golem off the bridge into the ember
chasm (burns immediately, and again each turn it stands there), the Alchemist
flasks the cluster, the Archer finishes, the Knight kindles the wounded.

## Terrain that changes the plan

- **Stone bridge** — the diagonal safe ground.
- **Rubble and pillars** — cover: +20% dodge, shown in the damage preview
  (`MISS · COVER` tells you why a shot failed).
- **Ember chasm** — walkable, but burns for 2 at the end of your activation.
  Golems avoid it; your hook does not ask permission.

## Enemies

Ash Husks (melee), Cinder Spitters (range 2), and the Bridge Brute (30 HP,
hits for 9) in wave 3. Golems hunt the nearest keeper, prefer stone over
ember, and focus the weakest target in range.

## Run it

Static files, no build step, no network:

```sh
node serve.ts          # http://localhost:8080
```

Or open `game/index.html` from any static server. `?selftest=1` runs the
logic checks (move/range, turn order, AI, abilities, win/lose/restart);
`?shot=cover|pull|wave|win` freezes the staged frames in `screenshots/`,
each rendered by the game's own rules.

## Structure

One job per file under `game/src/`: `board.js` (grid, terrain, pathfinding),
`units.js` (classes, waves), `turn-order.js` (activation queue), `ai.js`
(golem decisions), `abilities.js` (combat + the four abilities), `state.js`
(turn engine, win/lose), `render.js` (canvas, overlays, HUD), `input.js`
(mouse/keyboard), `shots.js` (screenshot scenes), `main.js` (loop, self-test).

`main.ts` at the root hands the game in: it copies `game/` and
`screenshots/` to `/output` and writes `dossier.json` via the vendored
make.fun library (`MAKEFUN_OUTPUT_DIR` stands in outside the grader).

MIT licensed. Original names, art and code; no libraries.
