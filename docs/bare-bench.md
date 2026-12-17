# Bare bench

The smallest playable reactor: the core loop with all the other systems taken off.
It runs on the same `sim.js`, `state.js` and part data as the full game.

- Launch: `node tools/serve.js`, then open http://localhost:8080/bare.html
- Controls: `1` cell ($10), `2` vent ($50), `3` dual cell ($25, after the first goal), click or tap a
  tile to place (tap a part to sell it), `Space` pause, `R` retry. The keys are also buttons for touch.
- Goals: have $2,000, then $10,000, before the reactor melts down. You start with $500. Ten ticks a
  second. Power sells by itself. Spent cells are bought again at 1.5x. Burnt vents are not.
- A part that burns from heat leaves a red cross on its tile until you put a part back.
- Each tile shows heat a tick: a cell shows what it makes, a vent shows what it gets / what it sheds
  (`4.5/4`). Red will burn: a vent over its limit, or a cell with no vent beside it.
- The top line shows money a tick from the layout (`+$2/tick`), red at `+$0`.
- Both forecasts come from `compile()`, so they show as soon as a part goes down, before a tick runs.
- Under the hull bar: `hull 1,193 / 2,000`. Over the rated heat (the white mark, plus 1%) the bar turns
  red and pulses, and the goal line warns: red parts pour heat in, vent them.
- Rules: `www/js/bare-core.js` (no DOM). Page: `www/bare.html`, `www/js/bare.js`.
- Proof: `node --test test/bare.test.js`. Bots: `node tools/bench-bots.mjs [games]` (random ideas) and
  `node tools/bench-planner.mjs [games] [depth] [samples] [beam]` (plans ahead; `KEEP=0` sloppy,
  `WARN=1` obeys the hull warning, `SHOW_MELT=1` prints the board before a meltdown).

## The first decision, in numbers

A cell makes (1 + neighbour cells)^2 heat and 1 + neighbour cells power a tick. Bought again at $15
over a 15-tick life, a cell nets its number of cell neighbours a tick: a lone cell makes nothing.
A `vent1` takes 4 heat a tick and holds 80 before it burns. The hull keeps all heat that gets to it and
melts at 2,000.

| Layout | Cost | $2,000 at | Meltdown |
| --- | --- | --- | --- |
| 2x2 block + 8 vents (the rush) | $440 | never (peaks near $1,670) | tick ~195 |
| Line of 3 + 8 vents | $430 | tick 475 | none by 1,200; the 2 middle vents burn at ~155 |
| Pair + 6 vents | $320 | tick 898 | none; hull stays at 0 |
| Line of 4, or two lines of 3 | ~$500 | never | tick ~300 |

A cell with two cell neighbours makes 9 heat and can touch at most two vents (8), so with `vent1` it is
always red. The layouts that hold are pairs. Pairs can share a row of vents (each gets 1.3 from each side).

| Plan | $2,000 at | Most red vents at one time | Hull at the end |
| --- | --- | --- | --- |
| Grow pairs that share vents, as money allows | tick 324 | 0 | 0 |
| Line of 3, left alone | tick 475 | 2 | 1,171 |
| Line of 3, burnt vents put back | tick 550 | 2 | 483 |
| One pair only | tick 898 | 0 | 0 |

The safe design that the numbers show is also the fastest. A test fails if a balance change undoes that.

## The second decision: the dual cell

A dual cell (`uranium2`, $25) alone makes 8 heat and nets $1.50 a tick. Two duals side by side always
melt. So after the first goal the best board changes shape: from pairs to a checkerboard of lone duals
that share vents. Keep duals a tile off the edge: there a dual has three vents, and they go red.

| From $2,000, empty board | Income when full | $10,000 at | Red |
| --- | --- | --- | --- |
| Fill with pairs | $20/tick | tick 502 | 0 |
| Dual checkerboard, off the edges | $22.50/tick | tick 444 | 0 |
| Dual checkerboard, on the edges | - | melts at 98 | 23 |

The gain is about 12% from an empty board. The real choice comes with a grid of pairs already built:

| At $2,000 with the 2x3 grid of pairs | Ticks to $10,000 | Income at the end |
| --- | --- | --- |
| Keep the pairs, add nothing | 655 | $12/tick |
| Keep the pairs, add a row of duals in the free rows | 506 | $16.50/tick |
| Sell everything, build the dual checkerboard | 374 | $22.50/tick |

Giving up a working layout is about 26% faster than adding to it. Tests fail if the dual board stops
beating pairs, or if rebuilding stops beating adding.

Heat exchangers were measured and left out. They make dense layouts hold, but earn no more per tile
than pairs, and the heat forecast does not follow heat through them: a dual line with exchangers showed
no red, then burnt 31 parts and melted.

## Bot players (a stand-in for a playtest, not a person)

`tools/bench-bots.mjs`: each bot gets the same random ideas (an empty tile beside the build, cell or
vent, one every half second) for 200 seeded games of up to 5 minutes.

| Bot | Won | Melted | Out of time |
| --- | --- | --- | --- |
| Blind: places every idea it can pay for | 0 | 200 | 0 |
| Reads red: takes back any idea that turns a number red | 135 | 0 | 65 |

All 65 games out of time were grids of lone cells: safe, and earning nothing. At tick 600 the money line
read `+$0` in all 65, and was positive in 132 of the 133 games that won after tick 600. A third bot that
also obeyed the money line was tried and dropped: with random ideas, strict rules mostly measured the
rules (it won fewer games than "reads red").

### Planner bot (`tools/bench-planner.mjs`)

Sees only the page: how many parts are red, and the money line. Every half second it runs a beam search
four moves ahead (8 random moves from each of the 6 best part-built plans, ranked by money line less 0.6
for each red part), and acts on a plan that ends with nothing red and more money. It never sells.

| Planner, 60 games, both goals, 4,000 ticks max | $2,000 | $10,000 (median tick) | Melted | Used duals |
| --- | --- | --- | --- | --- |
| Sloppy: makes a plan's first move, forgets the rest | 60 | 41 (1,003) | 7 | 27 |
| Sloppy, obeys the hull warning (only moves that leave fewer parts red) | 60 | 46 (1,048) | 2 | 32 |

The 7 meltdowns had many cells left with no vent, pouring heat into a hull whose vents were full. The bar
only grew. That is why the hull now shows its number and warns over its rated heat.

The warning is the last alarm, not the first. In the rush (block + 8 vents) all 8 vents burn in one tick,
and the warning shows at tick 164, 2.8 s before the meltdown at 192. There the early signal is the red
`4.5/4` on every vent from tick 0.

A careful planner (finishes each plan) stalls: its first plan is a pair with one vent per cell, both vents
`4/4`. Nothing red, but any new cell beside them turns them red, and a second pair needs five or six moves
of set-up, past what the beam keeps. Three settings (red cost 0.1 and 0, beam 6 and 12) all stalled in
10 of 10 games, so the bot was left there.

The cause was the bot, not the game. It only placed parts beside its build. A person can tap any tile.
One change, `ANYWHERE=1` (the bot may also start a new group on any empty tile), same 30 seeds:

| Careful planner, 30 games, 4,000 ticks max | $2,000 (median tick) | $10,000 (median tick) | Melted | Income at end | Used duals |
| --- | --- | --- | --- | --- | --- |
| Builds beside its parts only | 30 (832) | 6 (3,638) | 0 | 2/tick | 7 |
| May start a new group anywhere | 30 (894) | 24 (2,651) | 0 | 5.5/tick | 17 |

So a full `4/4` vent does not trap a player who can start again elsewhere: the board has room for it.

## Runs in Chrome (2026-12-16, real clicks and keys, sound off)

| Run | Input | Result |
| --- | --- | --- |
| A | 2x2 block, then 8 vents around it | Meltdown at tick 193 with $1,609, 19 s. No goal. |
| Recovery | `R` | Tick 0, $500, empty grid. A tap during the meltdown screen does nothing. |
| B | Line of 3 in row 6, columns 4-6, then 8 vents | Goal at tick 476, 48 s, no meltdown. 10.0 ticks/s. |
| B, at tick 200 | Two vents on the middle cell burnt at ~155 | Both tiles marked. Two taps with `2` put vents back and clear the marks. |
| Heat numbers | Each layout placed while paused at tick 0 | Rush: all 8 vents red `4.5/4`. Line: only the 2 middle vents red. A cell alone: red. |
| Money line | 3 lone cells, then a pair | `+$0/tick` in red, then `+$2/tick`. A pair measured 2.03 a tick. |
| Stage 2 | Money set just under each goal | `3` locked before $2,000, shown after. A lone dual reads `8`, its vents `2/4`. At $10,000 both goal ticks show. `R` locks the dual again. |
| Hull warning | The rush | `hull 0 / 2,000` at the start. Warning at tick 164 (`hull 1,013`), bar red, goal line red. Meltdown at 192 clears it. |
| Frame time | 72 parts on the board (money set high), 10 s, headless Chrome on this PC | 601 frames: median, 95th percentile and worst 16.7-16.8 ms. No long tasks. 10.0 ticks/s. |

## Not checked

- Phone touch on a real device, and the APK (the page is in `www/`, so it ships as an asset, but the
  Activity opens `index.html` only).
- Frame time on a phone. On this PC it holds 60 fps with a full board.
- A person. Bots and scripts know the rules or follow fixed ones. Nothing here says whether the numbers
  are read, or whether the second stage is fun.
- Stage 2 played start to end in real time. The browser check set the money just under each goal.

## Next single change

The next useful test is still a person, with the three questions: do they read the numbers before the
first meltdown, do they find pairs by the second try, and do they rebuild for the dual cell or keep pairs?

Without one, from the bots: the sloppy planner used duals in about half its games (27 and 32 of 60) and
never rebuilt, because it never sells. The best plan measured (sell the pairs, build duals) is one no bot
here finds. An amber look for the full `4/4` vent was the next idea, but the bot stall that suggested
it came from the bot (see the planner section). No bot evidence is left for it, so it is not built.
The bots have no more questions that change the design. Do not add more parts, goals or looks until a
person has played.
