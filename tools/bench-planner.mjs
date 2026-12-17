// A planner bot for the bare bench: a stronger stand-in for a player than the
// random bots in bench-bots.mjs, still not a person.
// node tools/bench-planner.mjs [games] [depth] [samples] [beam]
//
// It sees only what the page shows: the heat numbers (how many are red) and
// the money line. Every half second of game time it plans a few moves ahead
// with a beam search: from each of the most promising part-built plans it tries
// random moves (an empty tile beside the build, any unlocked part), and keeps
// the best plans by money line less a little for each red part - so a plan may
// pass through red, as a person places a cell and then its vents. It acts only
// on a plan that ends with nothing red and a higher money line, and only on
// that plan's first move, if it can pay for it now; otherwise it waits.
// It never sells, so it can add duals beside its pairs but never rebuild.
import { newBench, step, tap, heatLoad, incomeRate, usable, hullWarning, STAGES } from "../www/js/bare-core.js";
import { tileAt, ROWS, COLS } from "../www/js/sim.js";

const GAMES = Number(process.argv[2] ?? 50);
const DEPTH = Number(process.argv[3] ?? 4);
const SAMPLES = Number(process.argv[4] ?? 8);
const BEAM = Number(process.argv[5] ?? 6);
// KEEP=0 makes a sloppy player: it makes a plan's first move and forgets the rest.
const KEEP = process.env.KEEP !== "0";
// WARN=1: the bot obeys the hull warning (see decide()).
const WARN = process.env.WARN === "1";
const RED_COST = Number(process.env.RED_COST ?? 0.6); // what a red part costs a plan while it is being built
const THINK = 5;
const LIMIT = 4000;
const PARTS = ["uranium1", "vent1", "uranium2"];

function rng(seed) {
	let x = seed * 2654435761 >>> 0 || 1;
	return () => ((x ^= x << 13, x ^= x >>> 17, x ^= x << 5) >>> 0) / 2 ** 32;
}

const reds = (b) => [...heatLoad(b).values()].filter((v) => v.over || v.hull).length;

// ANYWHERE=1: the bot may also start a new group on any empty tile, as a
// person can; by default it only builds on.
const ANYWHERE = process.env.ANYWHERE === "1";

// Empty tiles beside the build, or the middle on an empty board.
function spots(b) {
	const out = [];
	let any = false;
	for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
		if (tileAt(b.s, r, c).id) { any = true; continue; }
		if (ANYWHERE || [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].some(([y, x]) => y >= 0 && y < ROWS && x >= 0 && x < COLS && tileAt(b.s, y, x).id)) out.push([r, c]);
	}
	return any ? out : [[5, 3]];
}

function sample(b, rand) {
	const where = spots(b);
	const kinds = PARTS.filter((id) => usable(b, id));
	const out = [];
	for (let n = 0; n < SAMPLES && where.length; n++) {
		const [r, c] = where[Math.floor(rand() * where.length)];
		out.push([r, c, kinds[Math.floor(rand() * kinds.length)]]);
	}
	return out;
}

// Put a plan's moves down (with money to spare), run f, take them back up.
function trying(b, moves, f) {
	const money = b.s.money;
	b.s.money = Infinity;
	const done = [];
	for (const m of moves) if (tap(b, ...m) === "placed") done.push(m);
	const out = done.length === moves.length ? f() : null;
	for (const m of done.reverse()) tap(b, ...m);
	b.s.money = money;
	return out;
}

// The plan being carried out: its remaining moves, made in order as money
// allows, before any new plan. A move whose tile was taken drops the plan.
let plan = [];

function decide(b, rand) {
	if (KEEP && plan.length) {
		const [r, c, id] = plan[0];
		if (tileAt(b.s, r, c).id) plan = [];
		else {
			if (tap(b, r, c, id) === "placed") plan.shift();
			return; // "poor": wait for the money, keep the plan
		}
	}
	let beam = [[]];
	let pick = null;
	let score = incomeRate(b);
	const nowRed = reds(b);
	// While the hull warning shows, a bot that obeys it only makes moves that
	// leave fewer parts red, whatever they do to the money.
	const warned = WARN && hullWarning(b) && nowRed > 0;
	let fewest = nowRed;
	for (let d = 0; d < DEPTH; d++) {
		const next = [];
		for (const plan of beam) {
			trying(b, plan, () => {
				for (const m of sample(b, rand)) {
					if (tileAt(b.s, m[0], m[1]).id) continue;
					const v = trying(b, [m], () => ({ income: incomeRate(b), red: reds(b) }));
					if (!v) continue;
					const moves = [...plan, m];
					next.push({ moves, value: v.income - RED_COST * v.red });
					// Act on a plan that ends cool and earns more - or, mid-plan, on
					// one that clears red without losing money.
					if (warned) {
						if (v.red < fewest) { fewest = v.red; pick = moves; }
						continue;
					}
					const better = v.red === 0 && (v.income > score || (nowRed && v.income >= score));
					if (better) { score = v.income; pick = moves; }
				}
			});
		}
		next.sort((x, y) => y.value - x.value);
		beam = next.slice(0, BEAM).map((x) => x.moves);
		if (!beam.length) break;
	}
	if (!pick) return;
	plan = pick.slice();
	if (tap(b, ...plan[0]) === "placed") plan.shift(); // "poor": it waits
	if (!KEEP) plan = [];
}

// The board as text, with the heat forecast and the hull: SHOW_MELT=1 prints
// the last one before a meltdown.
function board(b) {
	const load = heatLoad(b);
	const lines = [];
	for (let r = 0; r < ROWS; r++) {
		let line = "";
		for (let c = 0; c < COLS; c++) {
			const t = tileAt(b.s, r, c);
			const v = load.get(r * COLS + c);
			const ch = { uranium1: "C", uranium2: "D", vent1: "V" }[t.id] ?? ".";
			const n = !v ? "" : v.kind === "cell" ? String(v.heat) : `${Math.round(v.load * 10) / 10}:${Math.round(t.heatContained)}`;
			line += `${ch}${n}${v?.over || v?.hull ? "!" : ""}`.padEnd(9);
		}
		lines.push(line);
	}
	return `${lines.join("\n")}\nhull ${Math.round(b.s.heat)}, money ${Math.round(b.s.money)}, income ${incomeRate(b)}, tick ${b.ticks}`;
}

const rows = [];
for (let g = 1; g <= GAMES; g++) {
	const rand = rng(g);
	const b = newBench();
	plan = [];
	let lastBoard = "";
	while (b.done == null && !b.lost && b.ticks < LIMIT) {
		if (b.ticks % THINK === 0) decide(b, rand);
		if (process.env.SHOW_MELT) lastBoard = board(b);
		if (process.env.TRACE && g === 1 && b.ticks % 250 === 0) console.log(b.ticks, "money", Math.round(b.s.money), "income", incomeRate(b), "plan", JSON.stringify(plan));
		step(b);
	}
	const count = (id) => b.s.tiles.filter((t) => t.id === id).length;
	if (b.lost && process.env.SHOW_MELT) console.log(`game ${g} melted at tick ${b.lost}:\n${lastBoard}`);
	rows.push({ won: b.won, done: b.done, lost: b.lost, income: incomeRate(b), cells: count("uranium1"), duals: count("uranium2"), vents: count("vent1"), full: spots(b).length === 0 });
}

const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : "-");
const won = rows.filter((x) => x.won != null);
const done = rows.filter((x) => x.done != null);
console.log(`${GAMES} games, depth ${DEPTH}, ${SAMPLES} samples, beam ${BEAM}, goals ${STAGES.map((s) => "$" + s.goal).join(" / ")}, ${LIMIT} ticks max`);
console.log(`goal 1: ${won.length} (median tick ${median(won.map((x) => x.won))})  goal 2: ${done.length} (median tick ${median(done.map((x) => x.done))})  melted: ${rows.filter((x) => x.lost).length}`);
console.log(`at the end, median: income ${median(rows.map((x) => x.income))}/tick, cells ${median(rows.map((x) => x.cells))}, duals ${median(rows.map((x) => x.duals))}, vents ${median(rows.map((x) => x.vents))}; boards with no free spot: ${rows.filter((x) => x.full).length}`);
console.log(`games using any dual: ${rows.filter((x) => x.duals > 0).length}`);
