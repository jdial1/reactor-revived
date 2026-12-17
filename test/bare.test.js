// The bare bench's proof: two input sequences from one start, two outcomes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newBench, step, tap, heatLoad, GOAL } from "../www/js/bare-core.js";
import { tileAt } from "../www/js/sim.js";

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

test("a line of three that its vents can hold reaches the goal", () => {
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
