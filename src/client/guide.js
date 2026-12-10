/* Tiny playable lessons. Completion comes from real World outcomes, never a Next button. */
const { L } = require("defs");
const base = {
  id: "learn",
  name: L("Try a ripple", "Thử tạo sóng"),
  zone: [{ t: "c", x: 0, z: 0, a: 4.3, b: 4.3, r: 0 }],
  time: 999,
  budget: 20,
  objects: [],
  stars: [[], [], []],
  minScore: 0,
  hints: [],
};
function lesson(stage) {
  if (stage === 0)
    return {
      ...base,
      balls: [{ x: -0.8, z: 0, c: 0, t: 1 }],
      holes: [{ x: 1.6, z: 0, c: 0, t: 1 }],
    };
  if (stage === 1)
    return {
      ...base,
      balls: [
        { x: -1.1, z: 0, c: 1, t: 1 },
        { x: 1, z: 0, c: 1, t: 1 },
      ],
      holes: [{ x: 2.8, z: 0, c: 1, t: 2 }],
    };
  return {
    ...base,
    objects: ["duck"],
    balls: [{ x: -0.8, z: 0, c: 0, t: 1 }],
    holes: [],
  };
}
function target(w, stage) {
  const b = w.aliveBalls()[0];
  if (!b) return null;
  let goal;
  if (stage === 2) {
    goal = w.bodies.find((b) => b.kind === "duck" && !b.dead);
    if (!goal) return { x: 1, z: 0, drag: true };
  } else if (stage === 1 && w.stats.merges === 0) goal = w.aliveBalls()[1];
  else goal = w.holes[0];
  if (!goal) return null;
  const dx = goal.x - b.x,
    dz = goal.z - b.z,
    d = Math.hypot(dx, dz) || 1;
  const x = b.x - (dx / d) * 0.9,
    z = b.z - (dz / d) * 0.9;
  return w.inZone(x, z) ? { x, z, ball: b, goal } : null;
}
function achieved(w, stage) {
  return stage === 0
    ? w.stats.captured > 0
    : stage === 1
      ? w.stats.merges > 0 && w.stats.captured > 0
      : w.bodies.some((b) => b.kind === "ball" && b.assisted.duck > 0);
}
module.exports = { lesson, target, achieved };
