// The bare bench page: draw the core, take taps and keys. Rules live in bare-core.js.
import { newBench, step, tap, heatLoad, incomeRate, usable, goalOf, hullWarning, meltLine, GOAL, TICK_MS } from "./bare-core.js";
import { tileAt, ROWS, COLS } from "./sim.js";
import { artFor } from "./art.js";
// Whole dollars: on the bench money stays in the thousands, where "$1.609K"
// reads slower than "$1,609".
const fmt = (n) => Math.floor(n).toLocaleString("en-US");
// One decimal at most, none when whole: 9, 4.5, 1.3.
const num = (n) => String(Math.round(n * 10) / 10);

const $ = (q) => document.querySelector(q);
let b = newBench();
let chosen = "uranium1";
let paused = false;
window.bench = () => b; // for scripted checks

const grid = $("#grid");
grid.style.gridTemplateColumns = `repeat(${COLS}, 1fr)`;
const cells = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
	const el = document.createElement("button");
	el.className = "t";
	el.dataset.r = r;
	el.dataset.c = c;
	el.setAttribute("aria-label", `row ${r + 1} column ${c + 1}`);
	el.append(Object.assign(document.createElement("img"), { alt: "", hidden: true }),
		Object.assign(document.createElement("i"), { className: "heat" }),
		Object.assign(document.createElement("i"), { className: "life" }),
		Object.assign(document.createElement("i"), { className: "n" }));
	el.onclick = () => { tap(b, r, c, chosen); draw(); };
	grid.append(el);
	cells.push(el);
}

function choose(id) {
	if (!usable(b, id)) return;
	chosen = id;
	for (const k of document.querySelectorAll("[data-part]")) k.classList.toggle("on", k.dataset.part === id);
}
for (const k of document.querySelectorAll("[data-part]")) k.onclick = () => choose(k.dataset.part);

function retry() {
	b = newBench();
	paused = false;
	if (!usable(b, chosen)) choose("uranium1");
	draw();
}
function togglePause() {
	paused = !paused;
	draw();
}
$("#retry").onclick = retry;
$("#pause").onclick = togglePause;
addEventListener("keydown", (e) => {
	if (e.repeat) return;
	if (e.key === "1") choose("uranium1");
	else if (e.key === "2") choose("vent1");
	else if (e.key === "3") choose("uranium2");
	else if (e.key === "r" || e.key === "R") retry();
	else if (e.key === " ") { e.preventDefault(); togglePause(); }
});

function draw() {
	const s = b.s;
	$("#money").textContent = `$${fmt(s.money)}`;
	// Money a tick from the layout: the one number that says a safe grid is a broke one.
	const rate = incomeRate(b);
	$("#earned").textContent = `${rate < 0 ? "-" : "+"}$${num(Math.abs(rate))}/tick`;
	$("#earned").classList.toggle("zero", rate <= 0 && s.tiles.some((t) => t.id));
	$("#tick").textContent = `tick ${b.ticks}${paused ? " (paused)" : ""}`;
	$("#hull i").style.width = `${Math.min(100, (s.heat / meltLine(s)) * 100)}%`;
	const warn = hullWarning(b);
	$("#hull").classList.toggle("warn", warn);
	$("#hullnum").textContent = `hull ${fmt(s.heat)} / ${fmt(meltLine(s))}`;
	const goal = $("#goal");
	goal.className = b.lost ? "lost" : warn ? "warn" : b.done ? "won" : "";
	goal.textContent = b.lost
		? `Meltdown at tick ${b.lost} with $${fmt(s.money)}. Press R or tap Retry.`
		: warn
			? `Hull over its limit: ${fmt(s.heat)} of ${fmt(meltLine(s))} melts it. Red parts pour heat in: vent them.`
		: b.done
			? `All goals reached: $${fmt(GOAL)} at tick ${b.won}, $${fmt(goalOf(b))} at tick ${b.done}. Press R to try for a faster run.`
			: b.won
				? `$${fmt(GOAL)} at tick ${b.won}. Dual cell unlocked (3): it pays alone. Now reach $${fmt(goalOf(b))}.`
				: `Reach $${fmt(GOAL)} before the reactor melts down.`;
	for (const k of document.querySelectorAll("[data-part]")) k.hidden = !usable(b, k.dataset.part);
	document.body.classList.toggle("melted", !!b.lost);
	const load = heatLoad(b);
	for (let i = 0; i < cells.length; i++) {
		const el = cells[i];
		const t = tileAt(s, Math.floor(i / COLS), i % COLS);
		const p = t.id ? s.stats.get(t.id) : null;
		const img = el.firstChild;
		img.hidden = !p;
		if (p && img.dataset.id !== t.id) { img.src = artFor(p); img.dataset.id = t.id; }
		el.children[1].style.opacity = p?.containment ? Math.min(0.8, t.heatContained / p.containment) : 0;
		el.children[2].style.width = p?.ticks ? `${(t.ticks / p.ticks) * 100}%` : "0";
		el.classList.toggle("scorched", b.scorched.has(i));
		// Heat a tick: what a cell makes, and what a vent is given against the 4 it
		// sheds. Red is a part that will fill: a vent over, or a cell with no vent.
		const h = load.get(i);
		const n = el.children[3];
		n.textContent = !h ? "" : h.kind === "cell" ? num(h.heat) : `${num(h.load)}/${num(h.sheds)}`;
		n.classList.toggle("over", !!(h?.over || h?.hull));
	}
}

function burn(indices) {
	for (const i of indices) {
		const el = cells[i];
		el.classList.remove("burnt");
		void el.offsetWidth;
		el.classList.add("burnt");
	}
}

choose(chosen);
draw();
setInterval(() => {
	if (!paused && !b.lost) burn(step(b));
	draw();
}, TICK_MS);
