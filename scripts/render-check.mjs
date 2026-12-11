import assert from 'node:assert/strict';
import { waterTiles } from '../src/render/water-tiles.ts';
import { GpuFrameQueue } from '../src/render/frame-queue.ts';

let seed = 42;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
for (let trial = 0; trial < 60; trial++) {
  const width = 63, height = 95, center = [rnd() * 8 - 4, rnd() * 10 - 5], half = [2 + rnd() * 12, 2 + rnd() * 18];
  const bodies = Float32Array.from({ length: 160 }, () => rnd() * 20 - 10);
  const lifts = Float32Array.from({ length: 40 }, () => rnd() < .5 ? 0 : rnd() * 6);
  const holes = Float32Array.from({ length: 24 }, () => rnd() * 20 - 10);
  const opens = Float32Array.from({ length: 6 }, () => rnd());
  const rings = Float32Array.from({ length: 64 }, () => rnd() * 20 - 10);
  const terrain = Float32Array.from({ length: 32 }, () => rnd() * 20 - 10);
  for (const array of [bodies, holes, rings, terrain]) for (let i = 2; i < array.length; i += 4) array[i] = .05 + rnd() * 2;
  const tiles = waterTiles(width, height, center, half, bodies, lifts, 40, holes, opens, 6, rings, 16, terrain, 8);
  const coverage = new Uint8Array(width * height);
  for (const t of tiles) for (let y = t.y; y < t.y + t.h; y++) for (let x = t.x; x < t.x + t.w; x++) {
    assert.equal(coverage[y * width + x]++, 0, 'overlapping tiles');
    const px = center[0] + (2 * (x + .5) / width - 1) * half[0];
    const pz = center[1] + (1 - 2 * (y + .5) / height) * half[1];
    for (let i = 0; i < 40; i++) {
      const o = i * 4, r = bodies[o + 2], lift = lifts[i];
      const shadow = Math.hypot(px - bodies[o] - .29 * (1 + lift * .55), pz - bodies[o + 1] - .26 * (1 + lift * .55)) < r * (1.5 + lift * 1.4);
      const meniscus = lift <= .05 && Math.abs(Math.hypot(px - bodies[o], pz - bodies[o + 1]) - r * .96) <= .31;
      if (shadow || meniscus) assert(t.bodies.includes(i), 'lost body effect');
    }
    for (const [array, indices, count, radius] of [
      [holes, t.holes, 6, i => Math.max(holes[i * 4 + 2] * opens[i], .001) * 2.6],
      [rings, t.rings, 16, i => rings[i * 4 + 2] * 2.4 + .05 + .32],
      [terrain, t.terrain, 8, i => terrain[i * 4 + 2] * 1.153 + 1.05],
    ]) for (let i = 0; i < count; i++) if (Math.hypot(px - array[i * 4], pz - array[i * 4 + 1]) <= radius(i)) assert(indices.includes(i), 'lost local effect');
  }
  assert(coverage.every(x => x === 1), 'tile gap');
}

// Core WebGL2 fence semantics: never block, never reuse a slot before its
// preceding frame completes, release completed syncs and flush saturation once.
const queue = new GpuFrameQueue();
let next = 0, completed = 0, flushes = 0, deleted = [];
const g = { TIMEOUT_EXPIRED: 1, ALREADY_SIGNALED: 2, CONDITION_SATISFIED: 3, SYNC_GPU_COMMANDS_COMPLETE: 4,
  isContextLost: () => false, fenceSync: () => ++next,
  clientWaitSync: (s, flags, timeout) => { assert.equal(flags, 0); assert.equal(timeout, 0); return s <= completed ? 2 : 1; },
  deleteSync: s => deleted.push(s), flush: () => flushes++ };
for (let frame = 0; frame < 3; frame++) { assert(queue.canSubmit(g, 3)); queue.afterSubmit(g); }
assert.equal(flushes, 3, 'submit every fence with its frame');
assert.equal(queue.canSubmit(g, 3), false); assert.equal(queue.canSubmit(g, 3), false); assert.equal(flushes, 3);
completed = 1; assert(queue.canSubmit(g, 3)); assert.deepEqual(deleted, [1]); queue.afterSubmit(g);
assert.equal(queue.canSubmit(g, 3), false); completed = 4; assert(queue.canSubmit(g, 2));
queue.reset(); assert(queue.canSubmit(g, 3));
console.log('PASS: 60 randomized tile coverage/effect checks; bounded asynchronous frame queue');
