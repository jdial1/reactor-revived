# Bare bench

The smallest playable reactor: the core loop with all the other systems taken off.
It runs on the same `sim.js`, `state.js` and part data as the full game.

- Launch: `node tools/serve.js`, then open http://localhost:8080/bare.html
- Controls: `1` cell ($10), `2` vent ($50), click or tap a tile to place (tap a part to sell it),
  `Space` pause, `R` retry. The four keys are also buttons for touch.
- Goal: have $2,000 before the reactor melts down. You start with $500. Ten ticks a second.
  Power sells by itself. Spent cells are bought again at 1.5x. Burnt vents are not.
- A part that burns from heat leaves a red cross on its tile until you put a part back.
- Each tile shows heat a tick: a cell shows what it makes, a vent shows what it gets / what it sheds
  (`4.5/4`). Red will burn: a vent over its limit, or a cell with no vent beside it. The numbers come
  from `compile()`, so they show as soon as a part goes down, before a tick runs.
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

A cell with two cell neighbours makes 9 heat and can touch at most two vents (8), so with `vent1` it is
always red. The layouts that hold are pairs. Pairs can share a row of vents (each gets 1.3 from each side).

A player who starts with one pair and adds pairs as the money comes in (four stages, up to a 2x3 grid of
pairs) is the fastest of all, and never has a red vent:

| Plan | $2,000 at | Most red vents at one time | Hull at the end |
| --- | --- | --- | --- |
| Grow pairs that share vents | tick 324 | 0 | 0 |
| Line of 3, left alone | tick 475 | 2 | 1,171 |
| Line of 3, burnt vents put back | tick 550 | 2 | 483 |
| One pair only | tick 898 | 0 | 0 |

The safe design that the numbers show is also the best design. `test/bare.test.js` keeps it so: if a
balance change makes the hot line faster than growing pairs, a test fails.

## Runs in Chrome (2026-12-16, real clicks and keys, sound off)

| Run | Input | Result |
| --- | --- | --- |
| A | 2x2 block, then 8 vents around it | Meltdown at tick 193 with $1,609, 19 s. No goal. |
| Recovery | `R` | Tick 0, $500, empty grid. A tap during the meltdown screen does nothing. |
| B | Line of 3 in row 6, columns 4-6, then 8 vents | Goal at tick 476, 48 s, no meltdown. 10.0 ticks/s. |
| B, at tick 200 | Two vents on the middle cell burnt at ~155 | Both tiles marked. Two taps with `2` put vents back and clear the marks. |
| Heat numbers | Each layout placed while paused at tick 0 | Rush: all 8 vents red `4.5/4`. Line: only the 2 middle vents red `4.5/4`, the other 6 green `1.3/4`. A cell alone: red. |

## Not checked

- Phone touch on a real device, and the APK (the page is in `www/`, so it ships as an asset, but the
  Activity opens `index.html` only).
- Frame time. Only the tick rate was measured (10.0-10.1 a second over 48 s).
- A new player. Every run here was scripted by someone who knew the numbers.

## Next single change

No more changes from scripts: every run so far came from someone who knew the numbers. The next test
is a person. Give them the launch line and the controls and nothing else. Watch for three things:

1. Do they read the numbers before the first meltdown, or only after it?
2. Do they find pairs by the second try?
3. After the goal, do they keep playing? Nothing new is left to decide then. If they stop, the next
   design change is a second decision after the goal (for example `vent2`, which sheds more and costs
   more), not more polish on this one.
