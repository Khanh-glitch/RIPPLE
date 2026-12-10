// Articulation is presentation only, driven by the real motor/contact and hop timers.
const TAU = Math.PI * 2,
  clamp = (x) => Math.max(0, Math.min(1, x)),
  smooth = (x) => {
    x = clamp(x);
    return x * x * (3 - 2 * x);
  },
  states = new WeakMap();
function fishFrame(phase, effort = 0) {
  return {
    kind: "fish",
    phase,
    effort,
    tail: Math.sin(phase) * (0.3 + 0.46 * effort),
    fin: Math.sin(phase + 0.8) * (0.17 + 0.2 * effort),
    bodyYaw: Math.sin(phase - 0.6) * (0.018 + 0.025 * effort),
    roll: Math.sin(phase) * (0.025 + 0.035 * effort),
    pitch: 0,
    heave: Math.sin(phase * 0.5) * 0.008,
    sx: 1,
    sy: 1,
    sz: 1,
    airHeight: 0,
    tint: [1, 1, 1],
    rigged: true,
    stage: effort > 0.45 ? "push" : "cruise",
    spriteStage: "swim" + Math.round(effort * 4),
    frame: (((phase % TAU) + TAU) % TAU) / TAU,
  };
}
function frogFrame(stage, p) {
  p = clamp(p);
  let crouch = 0,
    extension = 0,
    front = 0,
    pitch = 0,
    height = 0,
    heave = 0,
    land = 0;
  if (stage === "crouch") {
    crouch = smooth(p);
    extension = -0.14 * crouch;
    front = -0.12 * crouch;
    heave = -0.075 * crouch;
    pitch = -0.055 * crouch;
  }
  if (stage === "flight") {
    const launch = smooth(p / 0.13);
    crouch = 1 - launch;
    extension =
      -0.14 * (1 - launch) + launch * (1 - 0.65 * smooth((p - 0.5) / 0.5));
    front =
      -0.12 * (1 - launch) +
      0.55 * smooth(p / 0.25) +
      0.3 * smooth((p - 0.65) / 0.3);
    height = 0.95 * 4 * p * (1 - p);
    heave = -0.075 * (1 - launch);
    pitch =
      -0.055 * (1 - launch) -
      0.23 * launch * (1 - smooth(p / 0.5)) +
      0.16 * smooth((p - 0.6) / 0.4);
  }
  if (stage === "land") {
    extension = 0.35 * (1 - smooth(p));
    front = 0.85 * (1 - smooth(p));
    land = Math.sin(Math.PI * p);
    heave = -0.09 * land;
    pitch = 0.16 * (1 - smooth(p));
  }
  return {
    kind: "frog",
    stage,
    frame: p,
    crouch,
    extension,
    front,
    pitch,
    roll: 0,
    heave,
    airHeight: height,
    sx: 1 + crouch * 0.06 + land * 0.06,
    sy: 1 - crouch * 0.24 - land * 0.18,
    sz: 1 - crouch * 0.045 + land * 0.025,
    tint: [1, 1, 1],
    rigged: true,
  };
}
function pose(w, b, blend, R) {
  if (b.kind === "frog") {
    const air = b.air,
      p = air ? b.st / 0.5 : 0,
      sinceLanding = 0.4 - b.st,
      stage = air
        ? "flight"
        : b.hops > 0 && sinceLanding >= 0 && sinceLanding < 0.13
          ? "land"
          : b.st < 0.18 && b.hops < R.frog.hops
            ? "crouch"
            : "rest",
      frame = air
        ? p
        : stage === "land"
          ? sinceLanding / 0.13
          : stage === "crouch"
            ? 1 - b.st / 0.18
            : 0;
    const v = frogFrame(stage, frame);
    return blendPose(v, blend);
  }
  if (b.kind !== "fish") return null;
  const target = w.bodies.find(
      (o) => o.id === b.targetId && !o.dead && !o.sink && o.kind === "ball",
    ),
    dx = target ? target.x - b.x : 0,
    dz = target ? target.z - b.z : 0,
    forward = target ? target.vx * b.hx + target.vz * b.hz : 0;
  const distance = Math.hypot(dx, dz),
    bodyContact =
      !!target &&
      distance < b.r + target.r + 0.06 &&
      b.vx * b.hx + b.vz * b.hz > forward - 0.15;
  const pushing =
    !!target &&
    distance < b.r + target.r + R.fish.reach &&
    dx * b.hx + dz * b.hz > -0.1 &&
    Math.abs(dx * b.hz - dz * b.hx) < 1.1 &&
    (forward < R.fish.speed - 0.01 || bodyContact);
  const load = pushing ? 0.65 + 0.35 * clamp(1 - forward / R.fish.speed) : 0;
  let map = states.get(w);
  if (!map) {
    map = new Map();
    states.set(w, map);
  }
  let s = map.get(b.id);
  if (!s) {
    s = { time: w.clock, phase: 0, effort: 0 };
    map.set(b.id, s);
  }
  const dt = Math.max(0, Math.min(0.1, w.clock - s.time));
  s.time = w.clock;
  s.effort += (load - s.effort) * (1 - Math.exp(-dt * 17));
  s.phase = (s.phase + dt * (15 + 13 * s.effort)) % TAU;
  if (map.size > 128)
    for (const id of map.keys())
      if (!w.bodies.some((b) => b.id === id && !b.dead)) map.delete(id);
  const v = fishFrame(s.phase, s.effort);
  v.pushing = pushing;
  return blendPose(v, blend);
}
function blendPose(v, blend = 1) {
  for (const k of [
    "tail",
    "fin",
    "bodyYaw",
    "roll",
    "pitch",
    "heave",
    "airHeight",
    "extension",
    "front",
    "crouch",
  ])
    if (v[k] !== undefined) v[k] *= blend;
  for (const k of ["sx", "sy", "sz"]) v[k] = 1 + (v[k] - 1) * blend;
  return v;
}
const identity = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return out;
}
function around(p, rx, ry, rz = 0) {
  const cx = Math.cos(rx),
    sx = Math.sin(rx),
    cy = Math.cos(ry),
    sy = Math.sin(ry),
    cz = Math.cos(rz),
    sz = Math.sin(rz);
  const x = [1, 0, 0, 0, 0, cx, sx, 0, 0, -sx, cx, 0, 0, 0, 0, 1],
    y = [cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1],
    z = [cz, sz, 0, 0, -sz, cz, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    m = multiply(z, multiply(y, x));
  for (let i = 0; i < 3; i++)
    m[12 + i] = p[i] - m[i] * p[0] - m[4 + i] * p[1] - m[8 + i] * p[2];
  return m;
}
function matrices(v, rig) {
  const out = [identity()];
  for (const bone of rig) {
    let rx = 0,
      ry = 0,
      rz = 0;
    const side = bone.role.endsWith("left") ? -1 : 1;
    if (bone.role === "tail") ry = v.tail || 0;
    if (bone.role.startsWith("fin-")) ry = side * (v.fin || 0);
    if (bone.role.startsWith("thigh-")) {
      ry = side * (v.extension || 0) * 0.25;
      rx = (v.extension || 0) * 0.13;
    }
    if (bone.role.startsWith("shin-")) ry = side * (v.extension || 0) * 2.65;
    if (bone.role.startsWith("front-")) rx = -(v.front || 0) * 0.68;
    const m = around(bone.pivot, rx, ry, rz);
    out[bone.id] = bone.parent ? multiply(out[bone.parent], m) : m;
  }
  return out;
}
function transform(p, m) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}
module.exports = { pose, fishFrame, frogFrame, matrices, transform };
