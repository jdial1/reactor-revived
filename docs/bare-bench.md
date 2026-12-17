# Bare bench

The smallest playable reactor: the core loop with all the other systems taken off.
It runs on the same `sim.js`, `state.js` and part data as the full game.

- Launch: `node tools/serve.js`, then open http://localhost:8080/bare.html
- Controls: `1` cell ($10), `2` vent ($50), click or tap a tile to place (tap a part to sell it),
  `Space` pause, `R` retry. The four keys are also buttons for touch.
- Goal: have $2,000 before the reactor melts down. You start with $500. Ten ticks a second.
  Power sells by itself. Spent cells are bought again at 1.5x. Burnt vents are not.
- A part that burns from heat leaves a red cross on its tile until you put a part back.
- Rules: `www/js/bare-core.js` (no DOM). Page: `www/bare.html`, `www/js/bare.js`.
- Proof: `node --test test/bare.test.js`.

## The decision, in numbers

A cell makes (1 + neighbour cells)^2 heat and 1 + neighbour cells power a tick. A `vent1` takes
4 heat a tick and holds 80 before it burns. The hull keeps all heat that gets to it and melts at 2,000.

| Layout | Cost | $2,000 at | Meltdown |
| --- | --- | --- | --- |
| 2x2 block + 8 vents (the rush) | $440 | never (peaks near $1,670) | tick ~195 |
| Line of 3 + 8 vents | $430 | tick 475 | none by 1,200; the 2 middle vents burn at ~155 |
| Pair + 6 vents | $320 | tick 898 | none; hull stays at 0 |
| Line of 4, or two lines of 3 | ~$500 | never | tick ~300 |

## Runs in Chrome (2026-12-16, real clicks and keys, sound off)

| Run | Input | Result |
| --- | --- | --- |
| A | 2x2 block, then 8 vents around it | Meltdown at tick 193 with $1,609, 19 s. No goal. |
| Recovery | `R` | Tick 0, $500, empty grid. A tap during the meltdown screen does nothing. |
| B | Line of 3 in row 6, columns 4-6, then 8 vents | Goal at tick 476, 48 s, no meltdown. 10.0 ticks/s. |
| B, at tick 200 | Two vents on the middle cell burnt at ~155 | Both tiles marked. Two taps with `2` put vents back and clear the marks. |

## Not checked

- Phone touch on a real device, and the APK (the page is in `www/`, so it ships as an asset, but the
  Activity opens `index.html` only).
- Frame time. Only the tick rate was measured (10.0-10.1 a second over 48 s).
- A new player. Every run here was scripted by someone who knew the numbers.

## Next single change

A player learns that the line holds and the block does not only by losing. Nothing on the grid shows
the heat a cell makes, or that two vents on one cell take only 8. The test: put each cell's heat a tick
on its tile, and keep the change only if a new player builds a layout that holds on the second try.
