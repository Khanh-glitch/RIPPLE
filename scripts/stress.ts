// Stress test: random spam of taps/objects; invariants; determinism; frame-rate independence.
import { ALL_LEVELS } from "../src/game/levels";
import { World, type Action } from "../src/game/world";
import { OBJECTS, type ObjKind } from "../src/game/defs";
let fails = 0; const fail = (m: string) => { fails++; console.log("FAIL", m); };
function run(lvId: string, dts: number[], sched: Action[] | null, seed: number) {
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const lv = ALL_LEVELS.find((l) => l.id === lvId)!;
  const w = new World(lv); const n0 = w.aliveBalls().length;
  const rec: Action[] = []; let si = 0, maxSp = 0, it = 0;
  const pre = () => {
    if (sched) { while (si < sched.length && sched[si].tick === w.tick) { const a = sched[si++]; if (a.k === "tap") w.tap(a.x, a.z); else w.drop(a.k, a.x, a.z); } }
    else if (w.tick % 5 === 0) { // heavy spam: an action every 5 ticks (12/s)
      const x = (rnd() - 0.5) * 9, z = (rnd() - 0.5) * 9;
      if (rnd() < 0.25 && lv.objects.length) { const k = lv.objects[(rnd() * lv.objects.length) | 0] as ObjKind; if (w.coins >= OBJECTS[k].cost) w.drop(k, x, z); }
      else w.tap(x, z);
    }
    for (const b of w.bodies) { if (!isFinite(b.x + b.z + b.vx + b.vz)) fail(`${lvId} NaN`); maxSp = Math.max(maxSp, Math.hypot(b.vx, b.vz)); }
    if (new Set(w.bodies.map((b) => b.id)).size !== w.bodies.length) fail(`${lvId} duplicate body id`);
  };
  while (w.phase !== "end" && w.tick < 24000) w.advance(dts[it++ % dts.length], pre);
  const alive = w.aliveBalls().length, expect = n0 - w.stats.merges - w.stats.captured - w.stats.lost;
  if (alive !== expect) fail(`${lvId} ball conservation: alive ${alive} expected ${expect}`);
  if (maxSp > 6.01) fail(`${lvId} speed cap exceeded ${maxSp}`);
  return { score: w.score, tick: w.tick, st: JSON.stringify(w.stats), maxSp, acts: w.actions as Action[], stats: w.stats };
}
for (const lv of ALL_LEVELS) {
  const a = run(lv.id, [1 / 60], null, 5 + lv.id.length * 3);
  const a2 = run(lv.id, [1 / 60], a.acts, 0);
  const b = run(lv.id, [1 / 30], a.acts, 0), c = run(lv.id, [1 / 144, 1 / 144, 1 / 60, 0.09, 0.016], a.acts, 0), d = run(lv.id, [0.1], a.acts, 0);
  for (const [n, r] of [["replay", a2], ["30fps", b], ["mixed/hitchy", c], ["10fps", d]] as const)
    if (r.score !== a.score || r.tick !== a.tick || r.st !== a.st) fail(`${lv.id} ${n} diverged: ${r.score}/${r.tick} vs ${a.score}/${a.tick}`);
  console.log(lv.id.padEnd(5), "spam: actions", String(a.acts.length).padStart(4), "score", String(a.score).padStart(4), "merges", a.stats.merges, "cap", a.stats.captured, "lost", a.stats.lost, "maxSpeed", a.maxSp.toFixed(2), "| fps-variants identical");
}
console.log(fails ? `${fails} FAILURES` : "STRESS OK");
