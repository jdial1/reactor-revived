// The bare bench: the reactor with everything but the core loop taken off.
// Two parts, one goal, one way to lose, one key to retry. No DOM here, so the
// test and the page run the same rules.
//
// Fantasy:  run a reactor as close to meltdown as it will go.
// Decision: where each cell and vent goes. Cells beside cells make more power
//           and far more heat; vents take heat but fill up and burn.
// Signal:   money climbs, tiles glow, a full part burns out, the hull bar fills.
// Recovery: a burnt tile is empty again; a meltdown is one key (R) from a retry.
// Proof:    the goal is money in hand, set where a rush cannot reach it: a
//           dense block ringed with vents earns fast and melts on the way, a
//           line of three that its vents can hold gets there (test/bare.test.js).
import { newState, place } from "./state.js";
import { tick, compile, tileAt, sellValue, spill, remove } from "./sim.js";

export const PALETTE = ["uranium1", "vent1"];
export const START_MONEY = 500;
// Above what any layout makes before its vents give out: only a reactor that
// holds gets here.
export const GOAL = 2000;
// Ten ticks a second: a layout that holds reaches the goal in under a minute,
// and a rush melts in about twenty seconds.
export const TICK_MS = 100;

export function newBench() {
	const s = newState(() => 1);
	s.money = START_MONEY;
	s.paused = false;
	s.tutorialDone = true;
	// Power sells itself and spent cells are bought again (at 1.5x): the choice
	// left is the layout.
	s.autoSellMul = 1;
	s.perpetual.add("uranium");
	compile(s);
	// Scorched: tiles whose part burnt out, marked until something goes back on
	// them. The burn itself lasts one beat; the gap it leaves has to be seen.
	return { s, ticks: 0, won: null, lost: null, burnt: [], scorched: new Set() };
}

/** One beat. Returns the indices of tiles whose part burnt out this beat. */
export function step(b) {
	if (b.lost) return [];
	tick(b.s);
	b.ticks++;
	if (b.won == null && b.s.money >= GOAL) b.won = b.ticks;
	if (b.s.hasMeltedDown) b.lost = b.ticks;
	b.burnt = b.s.exploded.slice();
	// A meltdown takes everything at once; the grid says so by itself.
	if (!b.lost) for (const i of b.burnt) if (!b.s.tiles[i].id) b.scorched.add(i);
	return b.burnt;
}

/** Tap a tile: empty takes the chosen part, filled is sold back. */
export function tap(b, r, c, id) {
	if (b.lost) return "lost";
	const t = tileAt(b.s, r, c);
	if (t.id) {
		b.s.money += sellValue(b.s, t);
		spill(b.s, t);
		remove(b.s, t);
		compile(b.s);
		return "sold";
	}
	const p = b.s.stats.get(id);
	if (b.s.money < p.cost) return "poor";
	place(b.s, r, c, id);
	b.scorched.delete(r * b.s.cols + c);
	return "placed";
}

/** What the hull can take: meltdown is past twice the rated heat. */
export const meltLine = (s) => s.maxHeat * 2;
