// Headless solver: greedy look-ahead over cloned deterministic worlds. Writes replayable action logs.
// usage: npx tsx scripts/solve.ts <levelId> [horizonTicks] [interval] [maxCands] [seed]
import fs from "fs";
import { ALL_LEVELS } from "../src/game/levels";
import { World, type Action } from "../src/game/world";
import { OBJECTS, scoreOf, zoneSd, type ObjKind } from "../src/game/defs";

const id = process.argv[2];
const H = +(process.argv[3] || 70), INTERVAL = +(process.argv[4] || 30), MAXC = +(process.argv[5] || 30);
let seed = +(process.argv[6] || 1);
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const lv = ALL_LEVELS.find((l) => l.id === id)!;

function potential(w: World) {
  let v = w.score * 14 - w.stats.lost * 70 + w.stats.merges * +(process.env.MW || 25) + w.coins * 3;
  for (const c of lv.stars[2]) if (c.k !== 'score' && c.k !== 'budget' && c.k !== 'time' && w.evalCond(c)) v += 400;
  const balls = w.aliveBalls();
  for (const b of balls) {
    const val = scoreOf(b.tier);
    let best = 0;
    for (const h of w.holes) {
      if (b.tier > h.t) continue;
      const p = 1 - Math.min(Math.hypot(b.x - h.x, b.z - h.z), 14) / 14;
      best = Math.max(best, p * (h.c === b.color ? 1 : 0.15));
    }
    v += val * best * 3.2;
    for (const o of balls) if (o.id > b.id && o.color === b.color && o.tier === b.tier) v += val * 0.7 * (1 - Math.min(Math.hypot(o.x - b.x, o.z - b.z), 10) / 10);
    const sd = zoneSd(lv.zone, b.x, b.z);
    if (sd > 0) v -= val * Math.min(sd, 3) * 0.9;
  }
  return v;
}

type Cand = { k: "tap" | ObjKind; x: number; z: number } | null;
function cands(w: World): Cand[] {
  const out: Cand[] = [];
  const balls = w.aliveBalls();
  const kinds = lv.objects.filter((k) => w.coins >= OBJECTS[k].cost);
  for (const b of balls) {
    const targets: { x: number; z: number }[] = [];
    let bd = 1e9, bh: any = null;
    for (const h of w.holes) { if (b.tier > h.t) continue; const d = Math.hypot(h.x - b.x, h.z - b.z) * (h.c === b.color ? 1 : 2.2); if (d < bd) { bd = d; bh = h; } }
    if (bh) targets.push(bh);
    let pd = 1e9, pb: any = null;
    for (const o of balls) if (o !== b && o.color === b.color && o.tier === b.tier) { const d = Math.hypot(o.x - b.x, o.z - b.z); if (d < pd) { pd = d; pb = o; } }
    if (pb) targets.push(pb);
    let qd = 1e9, qb: any = null;
    for (const o of balls) if (o !== b && o.color !== b.color) { const d = Math.hypot(o.x - b.x, o.z - b.z); if (d < qd) { qd = d; qb = o; } }
    if (qb) targets.push(qb);
    for (const t of targets) {
      const d = Math.hypot(t.x - b.x, t.z - b.z) || 1, ux = (t.x - b.x) / d, uz = (t.z - b.z) / d;
      for (const k of [0.75, 1.2, 1.8, 2.8]) out.push({ k: "tap", x: b.x - ux * k, z: b.z - uz * k });
      for (const kind of kinds) {
        if (kind === "pebble") out.push({ k: kind, x: b.x - ux * 1.0, z: b.z - uz * 1.0 });
        if (kind === "fish") out.push({ k: kind, x: b.x - ux * 2.0, z: b.z - uz * 2.0 });
        if (kind === "frog") out.push({ k: kind, x: b.x - ux * 2.0, z: b.z - uz * 2.0 });
        if (kind === "bomb") out.push({ k: kind, x: b.x - ux * 1.6, z: b.z - uz * 1.6 });
        if (kind === "bowling") { out.push({ k: kind, x: b.x + ux * 1.7, z: b.z + uz * 1.7 }); out.push({ k: kind, x: b.x - ux * 1.9, z: b.z - uz * 1.9 }); }
        if (kind === "duck" && rnd() < 0.3) out.push({ k: kind, x: t.x + ux * 1.3, z: t.z + uz * 1.3 });
      }
    }
  }
  for (let i = 0; i < 5; i++) out.push({ k: "tap", x: (rnd() - 0.5) * 8, z: (rnd() - 0.5) * 8 });
  const ok = out.filter((c) => c && w.inZone(c.x, c.z));
  // shuffle + cap
  for (let i = ok.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [ok[i], ok[j]] = [ok[j], ok[i]]; }
  return ok.slice(0, MAXC);
}
function apply(w: World, c: Cand) { if (!c) return; if (c.k === "tap") w.tap(c.x, c.z); else w.drop(c.k, c.x, c.z); }

const t0 = Date.now();
const w = new World(lv);
let first = true;
while (w.phase !== "end" && w.tick < 60 * (lv.time + 12) + 400) {
  if (w.phase === "run" && (w.started || first)) {
    let bestV = -1e9, bestC: Cand = null;
    const base = w.clone(); for (let i = 0; i < H; i++) base.step(); const noop = potential(base);
    bestV = noop + 0.4;
    for (const c of cands(w)) {
      const s = w.clone(); apply(s, c); for (let i = 0; i < H; i++) s.step();
      let v = potential(s) - (c && c.k !== "tap" ? OBJECTS[c.k].cost * 12 : 0);
      if (v > bestV) { bestV = v; bestC = c; }
    }
    if (bestC) { apply(w, bestC); first = false; }
    else if (first) { /* wait for the first move */ }
  }
  for (let i = 0; i < INTERVAL && w.phase !== "end"; i++) w.step();
  if (w.tick % 300 < INTERVAL) process.stderr.write(`[${id}] t=${w.time.toFixed(1)} score=${w.score} coins=${w.coins} alive=${w.aliveBalls().length} wall=${((Date.now() - t0) / 1000) | 0}s\n`);
}
while (w.phase !== "end" && w.tick < 60 * 400) w.step();
const res = w.result;
const out = { id, score: w.score, stats: w.stats, coins: w.coins, stars: res?.stars, timeLeft: res?.timeLeft, endTick: w.tick, actions: w.actions as Action[] };
fs.writeFileSync(`scripts/solutions/${id}.${process.argv[7] || "best"}.json`, JSON.stringify(out));
console.log(JSON.stringify({ id, score: w.score, stats: w.stats, coins: w.coins, stars: res?.stars, actions: w.actions.length, wall: (Date.now() - t0) / 1000 }));
