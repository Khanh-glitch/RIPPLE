// Water-bomb presentation. All timing and affected balls come from real fixed-step events.
const { TOOL_RULES: R, DT } = require("defs"),
  clamp = (x) => Math.max(0, Math.min(1, x)),
  smooth = (x) => {
    x = clamp(x);
    return x * x * (3 - 2 * x);
  },
  TAU = Math.PI * 2,
  worlds = new WeakMap();
const preference =
  typeof matchMedia === "function"
    ? matchMedia("(prefers-reduced-motion: reduce)")
    : null;
const noise = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
function state(w) {
  let s = worlds.get(w);
  if (!s) {
    s = { primes: new Map(), blasts: [], wakes: new Map() };
    worlds.set(w, s);
  }
  return s;
}
function time(w, e) {
  return Number.isFinite(e.tick) ? e.tick * DT : w.clock;
}
function receive(w, e) {
  const s = state(w),
    t = time(w, e);
  if (
    e.e === "prime" &&
    e.id &&
    (!Number.isFinite(e.oldFuse) ||
      e.oldFuse > (e.delay ?? R.bomb.chain) + 1e-7)
  ) {
    const old = s.primes.get(e.id);
    if (!old || t - old.t > 0.5)
      s.primes.set(e.id, {
        id: e.id,
        source: e.source,
        t,
        x: e.x,
        z: e.z,
        sx: e.sx,
        sz: e.sz,
        sourceY: e.sourceY || 0,
        delay: e.delay ?? R.bomb.chain,
      });
  }
  if (e.e === "explode")
    s.blasts.push({
      id: e.id || 0,
      t,
      x: e.x,
      z: e.z,
      y: e.surfaceY || 0,
      seed: (e.id || 0) * 19 + Math.round(t / DT),
    });
  if (e.e === "toolforce" && e.kind === "bomb")
    s.wakes.set(e.id, { t, x: e.x, z: e.z, ix: e.ix || 0, iz: e.iz || 0 });
  s.blasts = s.blasts.filter((v) => w.clock - v.t < 1.3).slice(-16);
  if (s.primes.size > 32)
    for (const [id, p] of s.primes)
      if (w.clock - p.t > 1.2) s.primes.delete(id);
  if (s.wakes.size > 64)
    for (const [id, p] of s.wakes) if (w.clock - p.t > 1) s.wakes.delete(id);
}
function pose(w, b, blend = 1, reduced = preference?.matches || false) {
  const elapsed = Math.max(0, R.bomb.fuse - b.fuse),
    last = Math.max(0, elapsed - (R.bomb.fuse - 0.75)),
    urgency = smooth((0.75 - b.fuse) / 0.75),
    phase = 12 * elapsed + (18 * last * last) / 0.75,
    amp = urgency * (reduced ? 0.42 : 1),
    pulse = Math.sin(phase),
    cross = Math.sin(phase * 1.37 + 0.7);
  const prime = state(w).primes.get(b.id),
    age = prime ? w.clock - prime.t : 99,
    react =
      age >= 0 && age < 0.35
        ? Math.exp(-age * 17) *
          Math.sin((Math.min(1, age / 0.07) * Math.PI) / 2)
        : 0,
    dx = prime ? prime.x - prime.sx : 0,
    dz = prime ? prime.z - prime.sz : 0,
    d = Math.hypot(dx, dz) || 1;
  const pressure = 0.065 * smooth((0.12 - b.fuse) / 0.12),
    breath = pulse * amp * 0.018;
  return {
    bombId: b.id,
    remaining: b.fuse,
    sx: 1 + (breath + pressure) * blend,
    sy: 1 + (-breath * 0.65 + pressure * 0.25) * blend,
    sz: 1 + (-breath * 0.35 + pressure) * blend,
    heave: (amp * Math.sin(phase * 1.8) * 0.008 + react * 0.025) * blend,
    pitch: (cross * amp * 0.036 - (dz / d) * react * 0.09) * blend,
    roll: (pulse * amp * 0.043 + (dx / d) * react * 0.09) * blend,
    offsetX: (cross * amp * 0.009 + (dx / d) * react * 0.035) * blend,
    offsetZ: (pulse * amp * 0.009 + (dz / d) * react * 0.035) * blend,
    tint: [1 + react * 0.035, 1 - react * 0.02, 1 - react * 0.035],
    urgency,
    prime: !!prime && age >= 0 && age < 0.4,
    stage:
      prime && age >= 0 && age < 0.4
        ? "primed"
        : urgency > 0.03
          ? "warning"
          : "fuse",
    knotGlow: clamp(0.12 + urgency * 0.7 + react * 0.5),
  };
}
function wake(w, id) {
  const hit = state(w).wakes.get(id),
    age = hit ? w.clock - hit.t : 99;
  return age >= 0 && age < 0.8 ? Math.exp(-age * 4) : 0;
}
function active(w) {
  const s = state(w),
    t = w.clock;
  return {
    blasts: s.blasts.filter((v) => t - v.t >= 0 && t - v.t < 1.3),
    primes: [...s.primes.values()].filter((v) => t - v.t >= 0 && t - v.t < 0.4),
  };
}
function projectiles(blast, age, reduced = false) {
  const out = [],
    count = reduced ? 12 : 26;
  for (let i = 0; i < count; i++) {
    const seed = blast.seed + i * 13,
      a = noise(seed) * TAU,
      v = 2.3 + noise(seed + 5) * 4,
      up = 1.8 + noise(seed + 11) * 2.7,
      gravity = 12,
      flight = (up + Math.sqrt(up * up + gravity * 0.16)) / gravity,
      at = Math.min(age, flight),
      travel = (v * (1 - Math.exp(-at * 1.8))) / 1.8;
    const x = blast.x + Math.cos(a) * (0.16 + travel),
      z = blast.z + Math.sin(a) * (0.16 + travel),
      height =
        (blast.y || 0) + Math.max(0, 0.08 + up * at - 0.5 * gravity * at * at),
      splashAge = age - flight;
    if (splashAge > 0.28 || age < 0) continue;
    const prior = Math.max(0, at - 0.035),
      priorTravel = (v * (1 - Math.exp(-prior * 1.8))) / 1.8;
    out.push({
      x,
      z,
      height,
      px: blast.x + Math.cos(a) * (0.16 + priorTravel),
      pz: blast.z + Math.sin(a) * (0.16 + priorTravel),
      ph:
        (blast.y || 0) +
        Math.max(0, 0.08 + up * prior - 0.5 * gravity * prior * prior),
      size: 0.8 + noise(seed + 3) * 1.15,
      alpha:
        splashAge > 0 ? (1 - splashAge / 0.28) * 0.45 : 0.78 * (1 - age / 1.3),
      landed: splashAge >= 0,
      seed,
    });
  }
  return out;
}
function jets(blast, age, reduced = false) {
  if (age < 0 || age > 0.28) return [];
  const out = [],
    count = reduced ? 4 : 9;
  for (let i = 0; i < count; i++) {
    const seed = blast.seed + i * 17,
      a = noise(seed + 101) * TAU,
      v = 5 + noise(seed + 7) * 3,
      up = 2 + noise(seed + 2) * 2.5;
    const point = (t) => {
      const distance = 0.12 + (v * (1 - Math.exp(-t * 2.5))) / 2.5;
      return {
        x: blast.x + Math.cos(a) * distance,
        z: blast.z + Math.sin(a) * distance,
        height: (blast.y || 0) + Math.max(0, 0.06 + up * t - 6 * t * t),
      };
    };
    const start = point(Math.max(0, age - 0.085)),
      end = point(age),
      mid = point(Math.max(0, age - 0.042));
    out.push({
      start,
      mid,
      end,
      alpha: (1 - age / 0.28) * 0.58,
      width: 1.3 + noise(seed + 9) * 1.4,
    });
  }
  return out;
}
function transfers(prime, age) {
  if (age < 0 || age > 0.16 || !Number.isFinite(prime.sx + prime.sz)) return [];
  const p = clamp(age / 0.11),
    dx = prime.x - prime.sx,
    dz = prime.z - prime.sz,
    d = Math.hypot(dx, dz) || 1,
    out = [];
  for (let i = 0; i < 3; i++) {
    const q = clamp(p - i * 0.075),
      side = (i - 1) * 0.04;
    out.push({
      x: prime.sx + dx * q - (dz / d) * side,
      z: prime.sz + dz * q + (dx / d) * side,
      height: (prime.sourceY || 0) + 0.08 + 0.2 * Math.sin(Math.PI * q),
      alpha: (1 - age / 0.16) * 0.65,
    });
  }
  return out;
}
module.exports = { receive, pose, wake, active, projectiles, jets, transfers };
