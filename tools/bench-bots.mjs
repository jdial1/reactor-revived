// Bot players for the bare bench: a stand-in for a playtest, not a person.
// node tools/bench-bots.mjs [games]
//
// Every bot gets the same stream of random ideas - an empty tile beside what is
// built (the middle if nothing is), a cell or a vent - one every half second of
// game time. They differ only in what they do with an idea:
//   blind     places it if it can pay.
//   reads red places it, and takes it back if any number on the grid went red.
//   reads both  also takes back a cell that does not raise the money a tick.
// The gap between the two is what the heat numbers are worth to a player who
// obeys them. It says nothing about whether a person would read them.
import { newBench, step, tap, heatLoad, incomeRate, GOAL } from "../www/js/bare-core.js";
import { tileAt, ROWS, COLS } from "../www/js/sim.js";

const GAMES = Number(process.argv[2] ?? 200);
const THINK = 5; // ticks between ideas: half a second
const LIMIT = 3000; // five minutes of game time

// Small seeded generator, so a seed is the same game for every bot.
function rng(seed) {
	let x = seed * 2654435761 >>> 0 || 1;
	return () => ((x ^= x << 13, x ^= x >>> 17, x ^= x << 5) >>> 0) / 2 ** 32;
}

function idea(b, rand) {
	const near = [];
	let any = false;
	for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
		if (tileAt(b.s, r, c).id) { any = true; continue; }
		const touches = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]
			.some(([y, x]) => y >= 0 && y < ROWS && x >= 0 && x < COLS && tileAt(b.s, y, x).id);
		if (touches) near.push([r, c]);
	}
	const [r, c] = any ? near[Math.floor(rand() * near.length)] ?? [0, 0] : [5, 3];
	return [r, c, rand() < 0.5 ? "uranium1" : "vent1"];
}

const red = (b) => [...heatLoad(b).values()].some((v) => v.over || v.hull);

const BOTS = {
	blind: (b, [r, c, id]) => tap(b, r, c, id),
	"reads red": (b, [r, c, id]) => {
		if (tap(b, r, c, id) === "placed" && red(b)) tap(b, r, c, id);
	},
};
// A third bot that also obeyed the money line was tried and dropped: with
// random ideas, any strict rule mostly measured the rule (it won fewer games
// than "reads red"). What is measured instead: the money line at tick 600, by
// how each game ended - whether it marks the games that are stuck.
const AT = 600;

const results = {};
for (const [name, act] of Object.entries(BOTS)) {
	const r = (results[name] = { won: 0, melted: 0, stuck: 0, winTicks: [], line: { won: [], stuck: [] } });
	for (let g = 1; g <= GAMES; g++) {
		const rand = rng(g);
		const b = newBench();
		let line = null;
		while (b.won == null && !b.lost && b.ticks < LIMIT) {
			if (b.ticks % THINK === 0) act(b, idea(b, rand));
			step(b);
			if (b.ticks === AT) line = incomeRate(b);
		}
		if (b.won != null) { r.won++; r.winTicks.push(b.won); if (line != null) r.line.won.push(line); }
		else if (b.lost) r.melted++;
		else { r.stuck++; r.line.stuck.push(line); }
	}
}

const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : "-");
console.log(`${GAMES} games each, goal $${GOAL}, ${LIMIT} ticks max`);
for (const [name, r] of Object.entries(results)) {
	console.log(`${name.padEnd(10)} won ${String(r.won).padStart(3)}  melted ${String(r.melted).padStart(3)}  ` +
		`out of time ${String(r.stuck).padStart(3)}  median win tick ${median(r.winTicks)}`);
	const zero = (a) => `${a.filter((x) => x <= 0).length} of ${a.length} at +$0 or less`;
	if (r.line.stuck.length || r.line.won.length) {
		console.log(`${"".padEnd(10)} money line at tick ${AT}: out of time ${zero(r.line.stuck)}, ` +
			`median ${median(r.line.stuck)}; won after tick ${AT} ${zero(r.line.won)}, median ${median(r.line.won)}`);
	}
}
