// The bare bench's proof: two input sequences from one start, two outcomes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newBench, step, tap, heatLoad, incomeRate, usable, goalOf, hullWarning, GOAL, FINAL_GOAL } from "../www/js/bare-core.js";
import { tileAt, ROWS, COLS } from "../www/js/sim.js";

const BLOCK = [[5, 3], [5, 4], [6, 3], [6, 4]];
const RING = [[4, 3], [4, 4], [7, 3], [7, 4], [5, 2], [6, 2], [5, 5], [6, 5]];
// Three cells in a row: the middle one has two neighbours, the ends one each.
const LINE = [[5, 3], [5, 4], [5, 5]];
const LINE_VENTS = [[4, 3], [4, 4], [4, 5], [6, 3], [6, 4], [6, 5], [5, 2], [5, 6]];

function run(cells, vents, limit = 800) {
	const b = newBench();
	for (const [r, c] of cells) assert.equal(tap(b, r, c, "uranium1"), "placed");
	for (const [r, c] of vents) assert.equal(tap(b, r, c, "vent1"), "placed");
	while (b.ticks < limit && !b.lost) step(b);
	return b;
}

test("a dense block alone melts down before the goal", () => {
	const b = run(BLOCK, []);
	assert.ok(b.lost, "it melts");
	assert.equal(b.won, null, "and never reaches the goal");
});

test("the rush - a dense block ringed with vents - burns its vents and melts short of the goal", () => {
	// 36 heat a tick against 32 of venting: it earns fastest, and cannot last.
	const b = run(BLOCK, RING);
	assert.ok(b.lost, "it melts");
	assert.equal(b.won, null, "the goal is out of a rush's reach");
	assert.ok(b.s.money < GOAL);
});

test("a line of three reaches the goal, though the vents on its middle cell burn", () => {
	const b = run(LINE, LINE_VENTS);
	assert.ok(b.won, "it reaches the goal");
	assert.equal(b.lost, null, "and has not melted");
});

test("a burnt vent leaves its tile scorched until a part goes back on it", () => {
	const b = newBench();
	for (const [r, c] of LINE) tap(b, r, c, "uranium1");
	for (const [r, c] of LINE_VENTS) tap(b, r, c, "vent1");
	while (!b.scorched.size && b.ticks < 400) step(b);
	assert.ok(b.scorched.size, "the vents beside the middle cell burn");
	const burnt = [...b.scorched];
	// The two vents on the middle cell, which take 9 heat a tick between them.
	assert.deepEqual(burnt.sort((x, y) => x - y), [4 * 8 + 4, 6 * 8 + 4]);
	// Spent cells are bought again and never scorch.
	for (let n = 0; n < 50; n++) step(b);
	assert.deepEqual([...b.scorched].sort((x, y) => x - y), burnt);
	assert.equal(tap(b, 4, 4, "vent1"), "placed");
	assert.deepEqual([...b.scorched], [6 * 8 + 4]);
	assert.equal(newBench().scorched.size, 0, "a retry starts clean");
});

test("the heat forecast names the vents that will burn, before a tick runs", () => {
	const over = (cells, vents) => {
		const b = newBench();
		for (const [r, c] of cells) tap(b, r, c, "uranium1");
		for (const [r, c] of vents) tap(b, r, c, "vent1");
		const load = heatLoad(b);
		return { load, over: [...load].filter(([, v]) => v.over).map(([i]) => i).sort((x, y) => x - y) };
	};
	// The line: only the two vents on the middle cell, 4.5 a tick each - the two
	// that burn at tick ~155.
	const line = over(LINE, LINE_VENTS);
	assert.deepEqual(line.over, [4 * 8 + 4, 6 * 8 + 4]);
	assert.equal(line.load.get(4 * 8 + 4).load, 4.5);
	assert.equal(line.load.get(5 * 8 + 4).heat, 9);
	// The rush: 36 heat over 8 vents, every one over - and all 8 burn in one tick.
	assert.equal(over(BLOCK, RING).over.length, 8);
	// A pair with six vents: nothing over, and its hull stays at 0.
	assert.deepEqual(over([[5, 3], [5, 4]], [[4, 3], [4, 4], [6, 3], [6, 4], [5, 2], [5, 5]]).over, []);
	// A block with no vents: every cell's heat goes straight to the hull.
	assert.ok([...over(BLOCK, []).load.values()].every((v) => v.hull));
});

test("lone cells are safe and earn nothing", () => {
	const b = run([[2, 1], [2, 5], [8, 1], [8, 5]], [], 200);
	assert.equal(b.lost, null);
	assert.equal(b.won, null);
});

test("a meltdown clears the grid and stops input until a fresh bench", () => {
	const b = run(BLOCK, []);
	assert.ok(BLOCK.every(([r, c]) => !tileAt(b.s, r, c).id));
	assert.equal(tap(b, 0, 0, "uranium1"), "lost");
	const again = newBench();
	assert.equal(tap(again, 0, 0, "uranium1"), "placed");
});

test("tapping a placed part sells it back", () => {
	const b = newBench();
	tap(b, 1, 1, "vent1");
	const money = b.s.money;
	assert.equal(tap(b, 1, 1, "vent1"), "sold");
	assert.ok(b.s.money > money);
	assert.equal(tileAt(b.s, 1, 1).id, null);
});

test("a part the player cannot pay for is refused, not queued", () => {
	const b = newBench();
	b.s.money = 5;
	assert.equal(tap(b, 0, 0, "uranium1"), "poor");
	assert.equal(tileAt(b.s, 0, 0).id, null);
});

// Draw a layout as text (C cell, V vent) with its top-left at row 1, column 0.
const partsOf = (rows) => rows.flatMap((row, i) => [...row].flatMap((ch, j) =>
	ch === "C" ? [[1 + i, j, "uranium1"]] : ch === "V" ? [[1 + i, j, "vent1"]] : []));

test("the layout that never runs hot is also the fastest to the goal", () => {
	// A player who starts with one pair and adds pairs, sharing vent rows, as the
	// money comes in - against the line of three left alone.
	const stages = [
		[".VV.", "VCCV", ".VV."],
		[".VV.", "VCCV", ".VV.", "VCCV", ".VV."],
		[".VV.", "VCCV", ".VV.", "VCCV", ".VV.", "VCCV", ".VV."],
		[".VV.VV.", "VCCVCCV", ".VV.VV.", "VCCVCCV", ".VV.VV.", "VCCVCCV", ".VV.VV."],
	];
	const b = newBench();
	let stage = 0;
	let red = 0;
	const build = () => {
		while (stage < stages.length) {
			const missing = partsOf(stages[stage]).filter(([r, c]) => !tileAt(b.s, r, c).id);
			if (missing.reduce((a, [, , id]) => a + b.s.stats.get(id).cost, 0) > b.s.money) return;
			// Vents first, so no cell is ever down without them.
			for (const [r, c, id] of missing.sort((x) => (x[2] === "vent1" ? -1 : 1))) tap(b, r, c, id);
			stage++;
		}
	};
	build();
	while (b.won == null && !b.lost && b.ticks < 1000) {
		step(b);
		build();
		red = Math.max(red, [...heatLoad(b).values()].filter((v) => v.over).length);
	}
	assert.equal(red, 0, "nothing ever red");
	assert.ok(b.s.heat < 1e-6, "the hull never takes heat");
	assert.ok(b.won, "it reaches the goal");
	const line = run(LINE, LINE_VENTS);
	assert.ok(b.won < line.won, `pairs ${b.won} before the line ${line.won}`);
});

test("the income forecast is a cell's neighbours, and a lone cell makes nothing", () => {
	const lay = (cells) => {
		const b = newBench();
		for (const [r, c] of cells) tap(b, r, c, "uranium1");
		return b;
	};
	// Power 1 + neighbours, less a refill of $15 over 15 ticks: each cell nets its
	// neighbour count.
	assert.equal(incomeRate(lay([[5, 3]])), 0);
	assert.equal(incomeRate(lay([[5, 3], [1, 1], [9, 6]])), 0, "three lone cells, still nothing");
	assert.equal(incomeRate(lay([[5, 3], [5, 4]])), 2);
	assert.equal(incomeRate(lay(LINE)), 4);
	assert.equal(incomeRate(lay(BLOCK)), 8);
	// And it is what the money does: a pair over ten lives.
	const b = lay([[5, 3], [5, 4]]);
	const start = b.s.money;
	for (let n = 0; n < 150; n++) step(b);
	assert.equal(b.s.money - start, 150 * incomeRate(b));
});

test("the dual cell is locked until the first goal, then the goal moves on", () => {
	const b = newBench();
	assert.equal(usable(b, "uranium2"), false);
	assert.equal(tap(b, 1, 1, "uranium2"), "locked");
	assert.equal(goalOf(b), GOAL);
	b.s.money = GOAL;
	step(b);
	assert.ok(b.won, "first goal met");
	assert.equal(b.stage, 1);
	assert.equal(usable(b, "uranium2"), true);
	assert.equal(goalOf(b), FINAL_GOAL);
	assert.equal(b.done, null, "the last goal is still ahead");
	b.s.money = FINAL_GOAL;
	step(b);
	assert.ok(b.done, "all goals met");
	assert.equal(goalOf(b), FINAL_GOAL);
});

test("after the first goal, a checkerboard of lone duals beats a board of pairs", () => {
	const sides = (r, c) => [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]];
	const pairs = [];
	for (let r = 1; r + 1 < ROWS; r += 2) for (let c = 1; c + 2 < COLS; c += 3) {
		pairs.push([...[[r - 1, c], [r - 1, c + 1], [r + 1, c], [r + 1, c + 1], [r, c - 1], [r, c + 2]].map(([y, x]) => [y, x, "vent1"]),
			[r, c, "uranium1"], [r, c + 1, "uranium1"]]);
	}
	// A tile off every edge: a dual on the edge has three vents, and goes red.
	const duals = [];
	for (let r = 1; r < ROWS - 1; r += 2) for (let c = 1; c < COLS - 1; c += 2) {
		duals.push([...sides(r, c).map(([y, x]) => [y, x, "vent1"]), [r, c, "uranium2"]]);
	}
	const race = (units) => {
		const b = newBench();
		b.s.money = GOAL;
		step(b); // meets the first goal: the dual unlocks
		let next = 0;
		let red = 0;
		const build = () => {
			while (next < units.length) {
				const missing = units[next].filter(([r, c]) => !tileAt(b.s, r, c).id);
				if (missing.reduce((a, [, , id]) => a + b.s.stats.get(id).cost, 0) > b.s.money) return;
				for (const [r, c, id] of missing) tap(b, r, c, id);
				next++;
			}
		};
		build();
		while (b.done == null && !b.lost && b.ticks < 2000) {
			step(b);
			build();
			red = Math.max(red, [...heatLoad(b).values()].filter((v) => v.over || v.hull).length);
		}
		return { b, red };
	};
	const p = race(pairs);
	const d = race(duals);
	assert.equal(p.red + d.red, 0, "neither board ever runs hot");
	assert.ok(p.b.done && d.b.done, `both reach $${FINAL_GOAL}`);
	assert.ok(d.b.done < p.b.done, `duals ${d.b.done} before pairs ${p.b.done}`);
});

test("at the first goal, selling a grid of pairs to build duals beats adding duals beside it", () => {
	// Where a player who grew pairs stands at $2,000.
	const PAIRS = [".VV.VV.", "VCCVCCV", ".VV.VV.", "VCCVCCV", ".VV.VV.", "VCCVCCV", ".VV.VV."];
	const atGoal = () => {
		const b = newBench();
		b.s.money = 1e9;
		for (const [r, c, id] of partsOf(PAIRS)) tap(b, r, c, id);
		b.s.money = GOAL;
		step(b);
		return b;
	};
	const duals = (rows) => rows.flatMap((r) => {
		const u = [];
		for (let c = 1; c < COLS - 1; c += 2) {
			u.push([...[[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].map(([y, x]) => [y, x, "vent1"]), [r, c, "uranium2"]]);
		}
		return u;
	});
	const race = (b, units) => {
		let next = 0;
		const build = () => {
			while (next < units.length) {
				const missing = units[next].filter(([r, c]) => !tileAt(b.s, r, c).id);
				if (missing.reduce((a, [, , id]) => a + b.s.stats.get(id).cost, 0) > b.s.money) return;
				for (const [r, c, id] of missing) tap(b, r, c, id);
				next++;
			}
		};
		const t0 = b.ticks;
		build();
		while (b.done == null && !b.lost && b.ticks < 3000) { step(b); build(); }
		assert.equal(b.lost, null);
		return b.done - t0;
	};
	const keep = race(atGoal(), []);
	// The free rows under the pairs hold one row of duals, a tile off the edge.
	const add = race(atGoal(), duals([9]));
	const rebuilt = atGoal();
	for (const t of rebuilt.s.tiles) if (t.id) tap(rebuilt, t.r, t.c, t.id);
	const rebuild = race(rebuilt, duals([1, 3, 5, 7, 9]));
	assert.ok(add < keep, `adding duals (${add}) beats keeping pairs (${keep})`);
	assert.ok(rebuild < add, `rebuilding (${rebuild}) beats adding (${add})`);
});

test("the hull warning shows over the rated heat, before the meltdown, and not after it", () => {
	// The rush: the block's 36 heat against 32 of venting fills the hull.
	const b = newBench();
	for (const [r, c] of BLOCK) tap(b, r, c, "uranium1");
	for (const [r, c] of RING) tap(b, r, c, "vent1");
	assert.equal(hullWarning(b), false);
	let first = null;
	while (!b.lost && b.ticks < 400) {
		step(b);
		if (first == null && hullWarning(b)) first = b.ticks;
	}
	assert.ok(first != null && first < b.lost, `warned at tick ${first}, melted at ${b.lost}`);
	assert.equal(hullWarning(b), false, "a meltdown says so itself");
	// A hot hull with room in the vents comes back under the line: the warning goes.
	const c = newBench();
	for (const [r, col] of LINE_VENTS) tap(c, r, col, "vent1");
	for (const [r, col] of [[5, 3], [5, 4]]) tap(c, r, col, "uranium1");
	c.s.heat = 1500;
	assert.equal(hullWarning(c), true);
	for (let n = 0; n < 300; n++) step(c);
	assert.equal(hullWarning(c), false);
	assert.equal(c.lost, null);
});
