// Presentation surface shared by WebGL and Canvas. Physics buffers are never written.
const { GRID, OX, OZ } = require("water"),
  { TOOL_RULES: R } = require("defs"),
  creatures = require("creature-motion"),
  ducks = require("duck-motion"),
  bombs = require("bomb-motion");
const clamp = (x) => Math.max(0, Math.min(1, x)),
  smooth = (x) => {
    x = clamp(x);
    return x * x * (3 - 2 * x);
  },
  releases = new WeakMap();
function receive(w, e) {
  ducks.receive(w, e);
  bombs.receive(w, e);
  if (e.e !== "squeeze") return;
  let list = releases.get(w) || [];
  list = list.filter((v) => w.clock - v.t < 1.4);
  const b = w.bodies.find(
    (b) =>
      b.kind === "sponge" && !b.dead && Math.hypot(b.x - e.x, b.z - e.z) < 0.3,
  );
  list.push({ id: b?.id, x: e.x, z: e.z, t: w.clock, charge: e.charge });
  releases.set(w, list.slice(-12));
}
function energy(w, b) {
  let e = 0;
  for (const [x, z] of [
    [0, 0],
    [1.2, 0],
    [-1.2, 0],
    [0, 1.2],
    [0, -1.2],
  ])
    e +=
      Math.abs(w.water.sample(w.water.v, b.x + x, b.z + z)) * 60 +
      Math.abs(w.water.sample(w.water.h, b.x + x, b.z + z));
  return clamp(e * 0.8);
}
function bodyPose(w, b, blend = 1, yaw) {
  if (b.kind === "bomb") return bombs.pose(w, b, blend);
  if (b.kind === "duck") return ducks.pose(w, b, blend, yaw);
  if (b.kind === "fish" || b.kind === "frog")
    return creatures.pose(w, b, blend, R);
  if (b.kind !== "sponge")
    return { sx: 1, sy: 1, sz: 1, heave: 0, tint: [1, 1, 1] };
  const rel = (releases.get(w) || []).findLast((v) => v.id === b.id),
    p = 1 - clamp(b.release / R.sponge.release),
    charge =
      b.release > 0
        ? (rel?.charge || 0.35) * (1 - smooth(p))
        : b.stored / R.sponge.capacity;
  const squeeze = b.release > 0 ? Math.pow(Math.sin(Math.PI * p), 0.8) : 0,
    wet = clamp(charge + squeeze * 0.35);
  return {
    sx: 1 + (charge * 0.1 + squeeze * 0.17) * blend,
    sy: 1 + (charge * 0.2 - squeeze * 0.55) * blend,
    sz: 1 + (charge * 0.1 - squeeze * 0.13) * blend,
    heave: (-charge * 0.07 - squeeze * 0.08) * blend,
    tint: [
      1 - wet * 0.24 * blend,
      1 - wet * 0.14 * blend,
      1 - wet * 0.2 * blend,
    ],
  };
}
function gatherDepth(age) {
  return 0.27 * smooth(age / 0.16) * (1 - smooth((age - 0.78) / 0.72));
}
class Surface {
  constructor() {
    this.regions = [];
    this.buffers = null;
  }
  update(w) {
    const water = w.water;
    this.regions.length = 0;
    for (const f of w.fields) {
      const depth = gatherDepth(f.age);
      if (depth > 0.00001)
        this.regions.push({
          x: f.x,
          z: f.z,
          r: R.bowling.radius,
          depth,
          calm: 0,
          kind: "bowling",
        });
    }
    for (const b of w.bodies)
      if (b.kind === "sponge" && !b.dead && b.release <= 0) {
        const activity = energy(w, b);
        this.regions.push({
          x: b.x,
          z: b.z,
          r: R.sponge.radius,
          depth: 0.045 * activity,
          calm: 0.9,
          kind: "sponge",
        });
      }
    if (!this.regions.length) {
      for (const k of ["h", "gx", "gz", "foam"]) this[k] = water[k];
      return this;
    }
    if (!this.buffers) {
      this.buffers = {};
      for (const k of ["h", "gx", "gz", "foam"])
        this.buffers[k] = new Float32Array(GRID.nx * GRID.nz);
    }
    for (const k of ["h", "gx", "gz", "foam"]) {
      this[k] = this.buffers[k];
      this[k].set(water[k]);
    }
    for (const region of this.regions) {
      const { x, z, r, depth, calm } = region,
        r2 = r * r,
        minX = Math.max(1, Math.floor((x - r - OX) / GRID.dx)),
        maxX = Math.min(GRID.nx - 2, Math.ceil((x + r - OX) / GRID.dx)),
        minZ = Math.max(1, Math.floor((z - r - OZ) / GRID.dx)),
        maxZ = Math.min(GRID.nz - 2, Math.ceil((z + r - OZ) / GRID.dx));
      for (let j = minZ; j <= maxZ; j++)
        for (let i = minX; i <= maxX; i++) {
          const dx = OX + i * GRID.dx - x,
            dz = OZ + j * GRID.dx - z,
            q = (dx * dx + dz * dz) / r2;
          if (q >= 1) continue;
          const k = j * GRID.nx + i,
            a = 1 - q,
            a2 = a * a,
            a3 = a2 * a;
          this.h[k] -= depth * a3;
          this.gx[k] += ((6 * depth * dx) / r2) * a2;
          this.gz[k] += ((6 * depth * dz) / r2) * a2;
          // Negative alpha encodes stillness for cosmetic surface shimmer, not a water boundary.
          if (calm) this.foam[k] = this.foam[k] * (1 - calm * a2) - calm * a2;
        }
    }
    return this;
  }
}
module.exports = { Surface, receive, bodyPose, energy, gatherDepth };
