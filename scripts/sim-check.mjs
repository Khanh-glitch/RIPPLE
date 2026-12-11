// Headless verification: node scripts/sim-check.mjs <regress|waves|bot> [args]
// Bundles the engine with esbuild (already a Vite dependency) and runs it without any DOM or GPU.
import { execSync } from "node:child_process";
import { mkdirSync, existsSync, rmSync } from "node:fs";
const root = new URL("..", import.meta.url).pathname;
const cmd = process.argv[2] || "regress";
const sh = (c) => execSync(c, { cwd: root, stdio: "pipe" }).toString();
function bundle(entry, out) { sh(`npx esbuild ${entry} --bundle --format=esm --platform=node --outfile=${out} --log-level=error`); }
const mulberry = (a) => () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
mkdirSync("/tmp/ripple-sim", { recursive: true });
bundle("scripts/entry.ts", "/tmp/ripple-sim/new.mjs");
const N = await import("/tmp/ripple-sim/new.mjs");

function hash(w) {
  let h = 2166136261 >>> 0;
  const add = (x) => { h = Math.imul(h ^ (Math.round(x * 1e5) | 0), 16777619) >>> 0; };
  for (const b of w.bodies) { add(b.x); add(b.z); add(b.vx); add(b.vz); add(b.tier); add(b.color); }
  add(w.score); add(w.coins);
  for (let i = 0; i < w.water.h.length; i += 7) add(w.water.h[i] * 100);
  return h.toString(16);
}
function scripted(M, idx, ticks) {
  Math.random = mulberry(1234 + idx);
  const lv = M.ALL_LEVELS[idx];
  const w = new M.World(lv);
  for (let t = 0; t < ticks; t++) {
    if (t % 45 === 20) { const bs = w.aliveBalls(); const b = bs[(t / 45) % (bs.length || 1) | 0]; if (b) w.tap(b.x - 0.7, b.z - 0.5); }
    if (t === 200 && lv.objects.length) w.drop(lv.objects[0], 0.3, 0.2, {});
    w.step(); w.events.length = 0;
  }
  return hash(w);
}

if (cmd === "regress") {
  // original engine from the main branch
  const orig = "/tmp/ripple-orig";
  if (existsSync(orig)) rmSync(orig, { recursive: true });
  mkdirSync(orig, { recursive: true });
  sh(`git archive origin/main src/engine | tar -x -C ${orig}`);
  sh(`printf 'export { World } from "./src/engine/world";\nexport { ALL_LEVELS } from "./src/engine/levels";\n' > ${orig}/entry.ts`);
  sh(`npx esbuild ${orig}/entry.ts --bundle --format=esm --platform=node --outfile=${orig}/o.mjs --log-level=error`);
  const O = await import(orig + "/o.mjs");
  let bad = 0;
  for (let i = 0; i < 11; i++) {
    const a = scripted(O, i, 1500), b = scripted(N, i, 1500);
    console.log(`level ${i + 1}: original ${a}  now ${b}  ${a === b ? "IDENTICAL" : "DIFFERENT"}`);
    if (a !== b) bad++;
  }
  console.log(bad ? `REGRESSION: ${bad} level(s) differ` : "All 11 original levels are bit-identical to main.");
  process.exit(bad ? 1 : 0);
}

if (cmd === "waves") {
  // Sustained wind (a ball keeps the level "live" so the wind does not fade), 14 s: RMS slope near the lake centre.
  const gains = (process.argv[3] || "").split(",").filter(Boolean).map(Number);
  for (const gain of gains.length ? gains : [N.WIND_TUNE.gain]) {
    N.WIND_TUNE.gain = gain;
    for (const U of [0, 2, 3, 4.5, 6, 8]) {
      const lv = { zone: [{ t: "c", x: 0, z: 0, a: 4.2, b: 4.2, r: 0 }], balls: [{ x: 0, z: 3.0, c: 0, t: 1 }], holes: [], time: 99, budget: 0, objects: [], minScore: 0, stars: [[], [], []], hints: [], id: "t", name: { en: "", vi: "" }, wind: { dir: 0.1, keys: [[0, U]], turb: 0.25 } };
      const w = new N.World(lv, false, false, 5);
      w.started = true;
      const t0 = performance.now();
      for (let t = 0; t < 60 * 14; t++) { w.step(); w.events.length = 0; }
      const ms = (performance.now() - t0) / (60 * 14);
      const W = w.water; let g = 0, mg = 0, n = 0, f = 0, mh = 0;
      for (let j = 120; j < 200; j++) for (let i = 50; i < 110; i++) { const k = j * W.nx + i; const gg = Math.hypot(W.gx[k], W.gz[k]); g += gg; mg = Math.max(mg, gg); f += W.foam[k]; mh = Math.max(mh, Math.abs(W.h[k])); n++; }
      console.log(`gain ${gain} U=${U}: mean slope=${(g / n).toFixed(3)} max slope=${mg.toFixed(3)} max|h|=${mh.toFixed(3)} foam=${(f / n).toFixed(3)}  ${ms.toFixed(2)} ms/tick`);
    }
  }
}

if (cmd === "bot") {
  const only = process.argv[3] ? process.argv[3].split(",") : null;
  const runs = +(process.argv[4] || 6);
  for (let i = 11; i < N.ALL_LEVELS.length; i++) {
    const lv = N.ALL_LEVELS[i];
    if (only && !only.includes(lv.id)) continue;
    const res = [];
    for (let r = 0; r < runs; r++) {
      Math.random = mulberry(99 + r * 7 + i);
      const w = new N.World(lv, false, true, 100 + r);
      let tt = 0;
      while (w.phase !== "end" && tt < 60 * (lv.time + 20)) {
        if (tt % 26 === 10 && w.phase === "run") {
          const bs = w.aliveBalls().filter((b) => !b.sink);
          if (bs.length) {
            // pick the ball farthest from its goal hole
            let best = null, bd = -1;
            for (const b of bs) {
              const hs = w.holes.filter((h) => h.c === b.color && h.t >= b.tier);
              const h = (hs.length ? hs : w.holes).slice().sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0];
              if (!h) continue; const d = Math.hypot(h.x - b.x, h.z - b.z);
              if (d > bd) { bd = d; best = { b, h, d }; }
            }
            if (best) {
              const { b, h, d } = best; const ux = (h.x - b.x) / d, uz = (h.z - b.z) / d;
              const off = b.r + 0.5 + Math.random() * 0.5, j = (Math.random() - 0.5) * 0.7;
              const px = b.x - ux * off - uz * j, pz = b.z - uz * off + ux * j;
              if (!w.tap(px, pz)) w.tap(b.x - ux * 0.4, b.z - uz * 0.4);
            }
          }
        }
        if (w.lv.gifts && tt % 20 === 0) { const a = w.air.find((q) => q.chute > 0); if (a && Math.random() < 0.25) { const hole = w.holes[0]; w.puff(a, a.x - (hole.x - a.x) * 0.3, a.z - 0.38 * (a.y + 1) - (hole.z - a.z) * 0.3); } }
        w.step(); w.events.length = 0; tt++;
      }
      const rs = w.result;
      res.push({ score: w.score, stars: rs ? rs.stars.map((x) => +x).join("") : "-", cap: w.stats.captured, lost: w.stats.lost, lee: w.stats.lee, wind: w.stats.assists.wind || 0, t: (tt / 60).toFixed(0) });
    }
    const sc = res.map((x) => x.score);
    console.log(`${lv.id} ${lv.name.en.padEnd(20)} target ${String(lv.minScore).padStart(3)} | best ${Math.max(...sc)} mean ${(sc.reduce((a, b) => a + b, 0) / sc.length).toFixed(0)} | ` + res.map((x) => `${x.score}/${x.stars}/c${x.cap}l${x.lost}`).join(" "));
  }
}
