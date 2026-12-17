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
//           dense block ringed with vents earns fast and melts on the way.
//           Pairs of cells that share vents never run hot and get there first
//           (test/bare.test.js).
import { newState, place } from "./state.js";
import { tick, compile, tileAt, sellValue, spill, remove, rebuyPrice } from "./sim.js";

export const PALETTE = ["uranium1", "vent1"];
export const START_MONEY = 500;
// Two goals. The first is above what any layout makes before its vents give
// out: only a reactor that holds gets there, and pairs get there fastest.
// It unlocks the dual cell, which pays alone (a lone uranium1 makes nothing)
// but melts in pairs: the best board turns from pairs into a checkerboard of
// lone duals, kept a tile off the edge, where a dual has only three vents.
// From $2,000 on an empty board, that reaches $10,000 at tick ~444 against
// ~502 for a board of pairs. Exchangers stay out: heatLoad() does not follow
// heat through them, and a forecast that misses a burn is worse than none.
export const STAGES = [
	{ goal: 2000, unlocks: "uranium2" },
	{ goal: 10000 },
];
export const GOAL = STAGES[0].goal;
export const FINAL_GOAL = STAGES.at(-1).goal;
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
	// won: the tick of the first goal; done: of the last; stage: goals met.
	return { s, ticks: 0, stage: 0, won: null, done: null, lost: null, burnt: [], scorched: new Set() };
}

/** The money the player is playing for now (the last goal once all are met). */
export const goalOf = (b) => STAGES[Math.min(b.stage, STAGES.length - 1)].goal;

/** Whether a part can go on the board yet. */
export const usable = (b, id) =>
	PALETTE.includes(id) || STAGES.slice(0, b.stage).some((st) => st.unlocks === id);

/** One beat. Returns the indices of tiles whose part burnt out this beat. */
export function step(b) {
	if (b.lost) return [];
	tick(b.s);
	b.ticks++;
	while (b.stage < STAGES.length && b.s.money >= STAGES[b.stage].goal) {
		if (b.stage === 0) b.won = b.ticks;
		b.stage++;
		if (b.stage === STAGES.length) b.done = b.ticks;
	}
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
	if (!usable(b, id)) return "locked";
	const p = b.s.stats.get(id);
	if (b.s.money < p.cost) return "poor";
	place(b.s, r, c, id);
	b.scorched.delete(r * b.s.cols + c);
	return "placed";
}

/**
 * The layout's heat, read before it runs: per tile index, a cell's heat a tick
 * (and whether it has nowhere to put it but the hull), and a vent's load a tick
 * against what it sheds. A vent whose load is over what it sheds fills and
 * burns; that is the whole decision, so the grid shows it the moment a part
 * goes down. compile() has already split each cell's heat evenly between the
 * neighbours that can hold it: a cell keeps what it made in heatMade, and a
 * vent's heat is the sum of the shares it was given.
 */
export function heatLoad(b) {
	const s = b.s;
	const out = new Map();
	for (const t of s.tiles) {
		const p = t.id && t.activated ? s.stats.get(t.id) : null;
		if (!p) continue;
		const i = t.r * s.cols + t.c;
		if (p.category === "cell") out.set(i, { kind: "cell", heat: t.heatMade, hull: !t.containments.length });
		// A hair over from float rounding is not over: 4 over 3 vents is 1.333...
		else if (p.vent) out.set(i, { kind: "vent", load: t.heat, sheds: p.vent, over: t.heat > p.vent + 1e-9 });
	}
	return out;
}

/**
 * Money a tick the layout makes, read before it runs: each cell's power, sold,
 * less what buying it again costs spread over its life. A lone uranium cell
 * makes 1 a tick for 15 ticks and costs 15 to buy again - exactly nothing - and
 * a grid of them is safe, quiet and broke. That has to show as plainly as heat.
 */
export function incomeRate(b) {
	const s = b.s;
	let rate = 0;
	for (const t of s.tiles) {
		const p = t.id && t.activated ? s.stats.get(t.id) : null;
		if (p?.category !== "cell") continue;
		rate += t.power * s.sellMul - rebuyPrice(p) / p.ticks;
	}
	// Float noise off: 1 - 15/15 is 0, not 1e-16.
	return Math.round(rate * 1000) / 1000;
}

/**
 * The hull is over its rated heat. Below it, hull heat stays forever but does
 * no harm; above it, the hull pours a twentieth of the excess a tick into every
 * part that can hold heat, and the vents bring it back down - unless red cells
 * pour heat in faster than the vents have room for. Then it climbs to meltdown
 * with nothing on the board changing. A sloppy planner bot that left cells
 * without vents melted 4 games in 30 that way, with no warning.
 */
// A 1% margin: the excess drains by a twentieth a tick, so it only nears the
// line and never reaches it; without the margin the warning stays up forever.
export const hullWarning = (b) => !b.lost && b.s.heat > b.s.maxHeat * 1.01;

/** What the hull can take: meltdown is past twice the rated heat. */
export const meltLine = (s) => s.maxHeat * 2;
