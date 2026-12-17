// The bare bench's proof: two input sequences from one start, two outcomes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newBench, step, tap, GOAL } from "../www/js/bare-core.js";
import { tileAt } from "../www/js/sim.js";

const BLOCK = [[5, 3], [5, 4], [6, 3], [6, 4]];
const RING = [[4, 3], [4, 4], [7, 3], [7, 4], [5, 2], [6, 2], [5, 5], [6, 5]];

function run(cells, vents, limit = 400) {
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
	assert.ok(b.earned < GOAL);
});

test("the same block ringed with vents reaches the goal first", () => {
	const b = run(BLOCK, RING);
	assert.ok(b.won, "it reaches the goal");
	assert.ok(!b.lost || b.won < b.lost, "before any meltdown");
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
