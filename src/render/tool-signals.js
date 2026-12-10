// Read the forces that are currently being applied, rather than inventing recipe bonuses.
const { TOOL_RULES: R } = require("defs");
function interactions(w) {
  const balls = w.aliveBalls(),
    out = [];
  for (const b of w.bodies) {
    if (b.dead || b.sink) continue;
    if (b.kind === "fish") {
      const t = balls.find((t) => t.id === b.targetId),
        dx = t ? t.x - b.x : 0,
        dz = t ? t.z - b.z : 0;
      if (
        t &&
        Math.hypot(dx, dz) < b.r + t.r + R.fish.reach &&
        dx * b.hx + dz * b.hz > -0.1 &&
        Math.abs(dx * b.hz - dz * b.hx) < 1.1 &&
        t.vx * b.hx + t.vz * b.hz < R.fish.speed - 0.01
      )
        out.push({
          kind: "fish",
          source: b.id,
          x: b.x,
          z: b.z,
          target: t.id,
          tx: t.x,
          tz: t.z,
          dx: b.hx,
          dz: b.hz,
        });
    }
    if (b.kind === "sponge" && b.release <= 0)
      for (const t of balls) {
        const d = Math.hypot(t.x - b.x, t.z - b.z);
        if (d < R.sponge.radius && Math.hypot(t.vx, t.vz) > 0.04)
          out.push({
            kind: "sponge",
            source: b.id,
            x: b.x,
            z: b.z,
            target: t.id,
            tx: t.x,
            tz: t.z,
            dx: -t.vx,
            dz: -t.vz,
          });
      }
  }
  for (const f of w.fields)
    if (!f.burst)
      for (const t of balls) {
        const dx = f.x - t.x,
          dz = f.z - t.z,
          d = Math.hypot(dx, dz);
        if (d > 0.001 && d < R.bowling.radius)
          out.push({
            kind: "bowling",
            source: "field",
            x: f.x,
            z: f.z,
            target: t.id,
            tx: t.x,
            tz: t.z,
            dx: dx / d,
            dz: dz / d,
          });
      }
  return out;
}
function preview(w, kind, x, z) {
  const plan = w.planTool(kind, x, z),
    r =
      kind === "bomb"
        ? R.bomb.radius
        : kind === "sponge"
          ? R.sponge.radius
          : kind === "bowling"
            ? R.bowling.radius
            : kind === "frog"
              ? R.frog.reach
              : 0;
  let targets = [],
    zones = [];
  if (kind === "pebble")
    targets = w.aliveBalls().filter((b) => b.id === plan.targetId);
  else if (kind === "frog") {
    const dx = plan.goalX - x,
      dz = plan.goalZ - z,
      d = Math.hypot(dx, dz) || 1,
      step = Math.min(R.frog.jump, d / R.frog.hops);
    for (let i = 1; i <= R.frog.hops; i++)
      zones.push({
        x: x + (dx / d) * step * i,
        z: z + (dz / d) * step * i,
        r: R.frog.reach,
      });
    targets = w
      .aliveBalls()
      .filter((b) => zones.some((p) => Math.hypot(b.x - p.x, b.z - p.z) < p.r));
  } else if (r)
    targets = w.aliveBalls().filter((b) => Math.hypot(b.x - x, b.z - z) < r);
  else if (kind === "fish")
    targets = w.aliveBalls().filter((b) => {
      const dx = b.x - x,
        dz = b.z - z;
      return (
        dx * plan.hx + dz * plan.hz > 0 &&
        Math.abs(dx * plan.hz - dz * plan.hx) < 1.1 &&
        Math.hypot(dx, dz) < 3.5
      );
    });
  return { kind, x, z, r: kind === "frog" ? 0 : r, plan, targets, zones };
}
module.exports = { interactions, preview };
