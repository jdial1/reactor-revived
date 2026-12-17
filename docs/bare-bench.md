# Bare bench

The smallest playable reactor: the core loop with all the other systems taken off.
It runs on the same `sim.js`, `state.js` and part data as the full game.

- Launch: `node tools/serve.js`, then open http://localhost:8080/bare.html
- Controls: `1` cell ($10), `2` vent ($50), click or tap a tile to place (tap a part to sell it),
  `Space` pause, `R` retry. The four keys are also buttons for touch.
- Goal: earn $1,000 before the reactor melts down. You start with $500.
  Power sells by itself, and spent cells are bought again at 1.5x.
- Rules: `www/js/bare-core.js` (no DOM). Page: `www/bare.html`, `www/js/bare.js`.
- Proof: `node --test test/bare.test.js`.

## Two runs from the same start (played 2026-12-16 in Chrome, real clicks and keys)

| Run | Input | Result |
| --- | --- | --- |
| A | Four cells in a 2x2 block, rows 6-7, columns 4-5. No vents. | Meltdown at tick 58, $607 earned. |
| Recovery | `R` | Tick 0, $500, empty grid. A tap during the meltdown screen does nothing. |
| B | The same block, then eight vents around it. | Goal at tick 96, no meltdown. |

Four spaced cells with no vents never melt and earn nothing: a lone cell pays only for its refill.

## Not checked

- Phone touch on a real device, and the APK (the page is in `www/`, so it ships as an asset, but the
  Activity opens `index.html` only).
- Frame time. The page redraws 96 tiles four times a second with no profile.

## Next single change

Vents in run B fill up and burn at about tick 180, and then the reactor melts.
The next test: show each vent's fill more clearly, so a player sees the burn coming and
replaces the vent in time. Keep it only if a new player replaces a vent before it burns.
