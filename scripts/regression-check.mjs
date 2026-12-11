import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { relative } from 'node:path';
const ref = process.argv[2] || '218913b';
async function engine(baseline) {
  const built = await build({ stdin: { contents: 'export {World} from "./src/engine/world"; export {ALL_LEVELS} from "./src/engine/levels";', resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'node', write: false,
    plugins: baseline ? [{ name: 'git-baseline', setup(b) { b.onLoad({ filter: /src[\\/]engine[\\/].*\.ts$/ }, args => ({ contents: execFileSync('git', ['show', `${ref}:${relative(process.cwd(), args.path).replaceAll('\\', '/')}`], { encoding: 'utf8' }), loader: 'ts' })); } }] : [] });
  return import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
}
const before = await engine(true), after = await engine(false);
const count = Number(process.argv[3] || after.ALL_LEVELS.length);
const sharedSchema = process.argv.includes('--shared-schema');
// New tools add dormant body/air fields. For the unchanged chapter, compare
// every pre-existing field plus every water cell instead of hashing new defaults.
const bodyKeys = Object.keys(new before.World(before.ALL_LEVELS[0], false, false).bodies[0]);
const airKeys = Object.keys(new before.World(before.ALL_LEVELS[0]).air[0]);
const project = (items, keys) => sharedSchema ? items.map(item => Object.fromEntries(keys.map(key => [key, item[key]]))) : items;
const random = Math.random;
function run(M, idx) {
  let seed = 1234 + idx;
  Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const w = new M.World(M.ALL_LEVELS[idx]);
  for (let t = 0; t < 1500; t++) {
    if (t % 45 === 20) { const bs = w.aliveBalls(), b = bs[Math.floor(t / 45) % (bs.length || 1)]; if (b) w.tap(b.x - .7, b.z - .5); }
    if (t === 200 && w.lv.objects.length) w.drop(w.lv.objects[0], .3, .2, {});
    w.step(); w.events = [];
  }
  const h = createHash('sha256');
  for (const k of ['h', 'v', 'gx', 'gz', 'foam', 'mask']) h.update(new Uint8Array(w.water[k].buffer));
  if (w.wind) for (const k of ['data', 'amp', 'cs', 'sn', 'gale', 'fetch']) h.update(new Uint8Array(w.wind[k].buffer));
  h.update(JSON.stringify([project(w.bodies, bodyKeys), project(w.air, airKeys), w.score, w.coins, w.phase, w.clock, w.time, w.timeLeft, w.result]));
  return h.digest('hex');
}
try {
  for (let i = 0; i < count; i++) {
    const a = run(before, i), b = run(after, i);
    if (a !== b) throw new Error(`Level ${i + 1} changed: ${a} != ${b}`);
    console.log(`level ${i + 1}: IDENTICAL ${b}`);
  }
} finally { Math.random = random; }
