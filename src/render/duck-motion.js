// Spring buoyancy and contact response for the duck. Reads physics; never moves its collider.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
  worlds = new WeakMap();
function ensure(w, b, seed) {
  let map = worlds.get(w);
  if (!map) {
    map = new Map();
    worlds.set(w, map);
  }
  let s = map.get(b.id);
  if (!s) {
    const h = w.water.sample(w.water.h, b.x, b.z);
    s = {
      time: w.clock,
      y: h,
      vy: 0,
      p: 0,
      vp: 0,
      r: 0,
      vr: 0,
      yaw: seed ?? 0,
      vyaw: 0,
      rest: seed ?? 0,
      seeded: seed !== undefined,
      anchored: b.anchored,
      tether: b.anchored ? 1 : 0,
      tension: 0,
    };
    map.set(b.id, s);
  }
  if (seed !== undefined && !s.seeded) {
    s.yaw = seed;
    s.rest = seed;
    s.seeded = true;
  }
  if (map.size > 128)
    for (const id of map.keys())
      if (!w.bodies.some((b) => b.id === id && !b.dead)) map.delete(id);
  return s;
}
function step(w, b, seed) {
  const s = ensure(w, b, seed),
    dt = clamp(w.clock - s.time, 0, 0.12);
  s.time = w.clock;
  if (b.anchored !== s.anchored) {
    if (b.anchored) s.rest = s.yaw;
    s.anchored = b.anchored;
  }
  if (!dt) return s;
  const water = w.water,
    radius = b.r * 0.55,
    smp = (a) =>
      water.sample(a, b.x, b.z) * 0.5 +
      (water.sample(a, b.x + radius, b.z) +
        water.sample(a, b.x - radius, b.z) +
        water.sample(a, b.x, b.z + radius) +
        water.sample(a, b.x, b.z - radius)) *
        0.125;
  const height = clamp(smp(water.h), -0.45, 0.45),
    gx = clamp(smp(water.gx), -0.7, 0.7),
    gz = clamp(smp(water.gz), -0.7, 0.7),
    dx = b.x - b.sx,
    dz = b.z - b.sz,
    speed = Math.hypot(b.vx, b.vz),
    n = Math.max(1, Math.ceil(dt * 120)),
    h = dt / n;
  s.tension = b.anchored ? clamp(Math.hypot(dx, dz) / 0.22, 0, 1) : 0;
  for (let i = 0; i < n; i++) {
    s.tether += (Number(b.anchored) - s.tether) * (1 - Math.exp(-h * 14));
    const tilt = 0.7 - 0.22 * s.tether,
      targetP = -gz * tilt + dz * 0.35 * s.tether,
      targetR = gx * tilt - dx * 0.35 * s.tether;
    s.vy += (100 * (height - s.y) - 11 * s.vy) * h;
    s.y += s.vy * h;
    s.vp += (58 * (targetP - s.p) - 9 * s.vp) * h;
    s.vr += (58 * (targetR - s.r) - 9 * s.vr) * h;
    s.p = clamp(s.p + s.vp * h, -0.28, 0.28);
    s.r = clamp(s.r + s.vr * h, -0.28, 0.28);
    let torque = 0;
    if (b.anchored) {
      const d = Math.atan2(Math.sin(s.rest - s.yaw), Math.cos(s.rest - s.yaw));
      torque = 13 * d - 5.5 * s.vyaw;
    } else if (speed > 0.055) {
      const target = Math.atan2(b.vx, b.vz),
        d = Math.atan2(Math.sin(target - s.yaw), Math.cos(target - s.yaw));
      torque = clamp(speed * 2.5, 0.35, 3.4) * d - 2.8 * s.vyaw;
    } else torque = -2.5 * s.vyaw;
    s.vyaw = clamp(s.vyaw + torque * h, -1.2, 1.2);
    s.yaw += s.vyaw * h;
  }
  return s;
}
function receive(w, e) {
  if (e.e === "bounce") {
    const b = w.bodies.find(
      (b) => b.id === e.source && !b.dead && b.kind === "duck",
    );
    if (!b) return;
    const s = step(w, b);
    let ix = e.ix,
      iz = e.iz;
    if (!Number.isFinite(ix + iz)) {
      ix = e.sx - e.x;
      iz = e.sz - e.z;
    }
    const length = Math.hypot(ix, iz) || 1,
      nx = ix / length,
      nz = iz / length,
      power = clamp(
        (e.s || 1) * 0.55 + (length / Math.max(1, b.m)) * 0.4,
        0.15,
        3,
      );
    s.vp = clamp(s.vp - nz * power * 0.42, -2, 2);
    s.vr = clamp(s.vr + nx * power * 0.42, -2, 2);
    s.vy = clamp(s.vy - power * 0.1, -0.7, 0.7);
    s.vyaw += clamp(
      (nx * Math.cos(s.yaw) - nz * Math.sin(s.yaw)) * power * 0.07,
      -0.3,
      0.3,
    );
  }
  if (e.e === "land" && e.kind === "duck") {
    const b = w.bodies
      .filter((b) => b.kind === "duck" && !b.dead)
      .sort(
        (a, b) =>
          Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z),
      )[0];
    if (b && Math.hypot(b.x - e.x, b.z - e.z) < 0.3) {
      const s = ensure(w, b);
      s.vy -= 0.35;
      s.tether = 0;
    }
  }
}
function heading(w, b, seed) {
  return step(w, b, seed).yaw;
}
function pose(w, b, blend = 1, yaw) {
  const s = step(w, b),
    angle = yaw ?? s.yaw,
    c = Math.cos(angle),
    sn = Math.sin(angle),
    raw = w.water.sample(w.water.h, b.x, b.z);
  return {
    sx: 1,
    sy: 1,
    sz: 1,
    heave: (s.y - raw) * blend,
    pitch: (s.p * c - s.r * sn) * blend,
    roll: (s.r * c + s.p * sn) * blend,
    worldPitch: s.p * blend,
    worldRoll: s.r * blend,
    tint: [1, 1, 1],
    tether: s.tether,
    tension: s.tension,
    yaw: s.yaw,
    stage: b.anchored ? "anchored" : "free",
  };
}
function cord(w, b) {
  const s = step(w, b);
  if (s.tether < 0.015) return null;
  const sn = Math.sin(s.yaw),
    c = Math.cos(s.yaw),
    restX = Math.sin(s.rest),
    restZ = Math.cos(s.rest),
    localPitch = s.p * c - s.r * sn;
  // sx/sz is the spring's rest position; the submerged mooring lies aft of that position.
  const pegX = b.sx - restX * b.r * 2,
    pegZ = b.sz - restZ * b.r * 2;
  const a = {
      x: b.x - sn * b.r * 0.55,
      y: s.y + 0.06 + localPitch * b.r * 0.55,
      z: b.z - c * b.r * 0.55,
    },
    end = {
      x: pegX,
      y: w.water.sample(w.water.h, pegX, pegZ) - 0.16 - (1 - s.tether) * 0.12,
      z: pegZ,
    };
  const slack = 1 - s.tension,
    control = {
      x: (a.x + end.x) / 2 + restZ * 0.09 * slack,
      y: (a.y + end.y) / 2 - 0.1 - slack * 0.08,
      z: (a.z + end.z) / 2 - restX * 0.09 * slack,
    },
    points = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10,
      u = 1 - t;
    points.push({
      x: u * u * a.x + 2 * u * t * control.x + t * t * end.x,
      y: u * u * a.y + 2 * u * t * control.y + t * t * end.y,
      z: u * u * a.z + 2 * u * t * control.z + t * t * end.z,
    });
  }
  return { points, alpha: s.tether * 0.8, tension: s.tension };
}
function install(Renderer, CanvasRenderer) {
  Renderer.prototype.drawDuckTethers = function (w) {
    const gl = this.gl,
      blend = gl.isEnabled(gl.BLEND);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (const b of w.bodies)
      if (b.kind === "duck" && !b.dead) {
        const rope = cord(w, b);
        if (!rope) continue;
        for (let i = 1; i < rope.points.length; i++) {
          const a = rope.points[i - 1],
            p = rope.points[i],
            dx = p.x - a.x,
            dz = p.z - a.z,
            dy = p.y - a.y,
            horizontal = Math.hypot(dx, dz),
            length = Math.hypot(horizontal, dy);
          gl.uniform2f(this.drawU("uTilt"), -Math.atan2(dy, horizontal), 0);
          this.draw(
            this.sphere,
            [(a.x + p.x) / 2, (a.y + p.y) / 2, (a.z + p.z) / 2],
            [0.021, 0.021, length / 2],
            "#a3a17e",
            0.2,
            Math.atan2(dx, dz),
            -1,
            0,
            0,
            rope.alpha,
          );
        }
      }
    gl.uniform2f(this.drawU("uTilt"), 0, 0);
    gl.depthMask(true);
    if (!blend) gl.disable(gl.BLEND);
  };
  CanvasRenderer.prototype.drawDuckTethers = function (w) {
    const g = this.ctx,
      scale = this.canvas.clientWidth / (2 * this.half[0]);
    g.save();
    g.strokeStyle = "#bab28b";
    g.lineWidth = 1.1;
    g.lineCap = "round";
    for (const b of w.bodies)
      if (b.kind === "duck" && !b.dead) {
        const rope = cord(w, b);
        if (!rope) continue;
        g.globalAlpha = rope.alpha;
        g.beginPath();
        rope.points.forEach((p, i) => {
          const q = this.project(p.x, p.z);
          q.y -= p.y * scale * 0.38;
          if (i) g.lineTo(q.x, q.y);
          else g.moveTo(q.x, q.y);
        });
        g.stroke();
      }
    g.restore();
  };
}
module.exports = { heading, pose, receive, cord, install };
