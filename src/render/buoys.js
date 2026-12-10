/* Spring-tethered float presentation. Ball collisions retain the shared anchor geometry. */
const { buoyPoints: boundary, BUOY_RADIUS } = require("defs");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
class BuoyMotion {
  constructor(w, time) {
    this.world = w;
    this.time = time;
    this.states = w.buoys.map(() => ({
      x: 0,
      z: 0,
      y: 0.065,
      vx: 0,
      vz: 0,
      vy: 0,
      c: 0,
      vc: 0,
      pitch: 0,
      roll: 0,
    }));
    this.poses = [];
  }
  hit(e) {
    const n = this.states.length;
    for (const [offset, weight] of [
      [0, 1],
      [-1, 0.24],
      [1, 0.24],
    ]) {
      const s = this.states[(e.index + offset + n) % n];
      if (!s) continue;
      const power = Math.min(3, e.s) * weight;
      s.vx -= (e.nx || 0) * power * 0.42;
      s.vz -= (e.nz || 0) * power * 0.42;
      s.vy -= power * 0.28;
      s.vc += power * 4;
    }
  }
  step(w, time) {
    const dt = clamp(time - this.time, 0, 0.12),
      steps = Math.max(1, Math.ceil(dt * 120)),
      h = dt / steps;
    this.time = time;
    this.poses = w.buoys.map((p, i) => {
      const s = this.states[i],
        water = w.water;
      const height = clamp(water.sample(water.h, p.x, p.z), -0.45, 0.45),
        gx = clamp(water.sample(water.gx, p.x, p.z), -1, 1),
        gz = clamp(water.sample(water.gz, p.x, p.z), -1, 1);
      for (let j = 0; j < steps; j++) {
        s.vx += (-240 * (s.x - gx * 0.018) - 12 * s.vx) * h;
        s.vz += (-240 * (s.z - gz * 0.018) - 12 * s.vz) * h;
        s.vy += (150 * (0.065 + height * 1.1 - s.y) - 8 * s.vy) * h;
        s.vc += (-440 * s.c - 11 * s.vc) * h;
        s.x = clamp(s.x + s.vx * h, -0.085, 0.085);
        s.z = clamp(s.z + s.vz * h, -0.085, 0.085);
        s.y += s.vy * h;
        s.c = clamp(s.c + s.vc * h, -0.25, 1);
        const mix = 1 - Math.exp(-h * 12);
        s.pitch += (-gz * 0.4 + s.z * 2 - s.pitch) * mix;
        s.roll += (gx * 0.4 - s.x * 2 - s.roll) * mix;
      }
      return {
        x: p.x + s.x,
        z: p.z + s.z,
        y: s.y,
        pitch: s.pitch,
        roll: s.roll,
        compression: s.c,
      };
    });
    return this.poses;
  }
}
function motion(renderer, w, t) {
  if (renderer.buoyMotion?.world !== w)
    renderer.buoyMotion = new BuoyMotion(w, t);
  return renderer.buoyMotion;
}
function install(Renderer, CanvasRenderer) {
  for (const Type of [Renderer, CanvasRenderer])
    Type.prototype.kickBuoy = function (w, e, t) {
      motion(this, w, t).hit(e);
    };
  Renderer.prototype.drawBuoys = function (w, t) {
    const pts = motion(this, w, t).step(w, t),
      flash = Math.max(0, (this.buoyFlashUntil || 0) - performance.now()) / 600;
    const count = pts.length * 2;
    if (!count) return;
    let data = this.buoyInstances;
    if (!data || data.length < count * 14)
      data = this.buoyInstances = new Float32Array(count * 14);
    let at = 0;
    const pack = (x, y, z, sx, sy, sz, r, g, b, yaw, pitch, roll, gloss) => {
      data[at++] = x;
      data[at++] = y;
      data[at++] = z;
      data[at++] = Math.max(0.01, sx);
      data[at++] = Math.max(0.01, sy);
      data[at++] = Math.max(0.01, sz);
      data[at++] = r;
      data[at++] = g;
      data[at++] = b;
      data[at++] = yaw;
      data[at++] = pitch;
      data[at++] = roll;
      data[at++] = gloss;
      data[at++] = 1;
    };
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length],
        dx = q.x - p.x,
        dz = q.z - p.z,
        dy = q.y - p.y,
        d = Math.hypot(dx, dz);
      pack(
        (p.x + q.x) / 2,
        (p.y + q.y) / 2 - 0.045,
        (p.z + q.z) / 2,
        0.022,
        0.016,
        Math.hypot(d, dy) / 2,
        228 / 255,
        214 / 255,
        161 / 255,
        Math.atan2(dx, dz),
        -Math.atan2(dy, d),
        0,
        0.2,
      );
    });
    pts.forEach((p, i) => {
      const r = BUOY_RADIUS * (1 + flash * 0.45),
        c = p.compression;
      pack(
        p.x,
        p.y,
        p.z,
        r * (1 + c * 0.12),
        r * 0.8 * (1 - c * 0.23),
        r * (1 + c * 0.12),
        1,
        i % 2 ? 90 / 255 : 246 / 255,
        i % 2 ? 79 / 255 : 234 / 255,
        0,
        p.pitch,
        p.roll,
        0.7,
      );
    });
    this.drawInstances(this.sphere, data, count);
  };
  CanvasRenderer.prototype.drawBuoys = function (w, t) {
    const g = this.ctx,
      scale = this.canvas.clientWidth / (2 * this.half[0]),
      pts = motion(this, w, t).step(w, t),
      flash = Math.max(0, (this.buoyFlashUntil || 0) - performance.now()) / 600;
    const project = (p) => {
      const q = this.project(p.x, p.z);
      return { x: q.x, y: q.y - p.y * scale * 0.38 };
    };
    g.strokeStyle = "#e4d6a1bb";
    g.lineWidth = 1.5;
    g.beginPath();
    pts.forEach((p, i) => {
      const q = project(p);
      if (i === 0) g.moveTo(q.x, q.y);
      else g.lineTo(q.x, q.y);
    });
    g.closePath();
    g.stroke();
    pts.forEach((p, i) => {
      const q = project(p),
        r = Math.max(2, BUOY_RADIUS * scale) * (1 + flash * 0.45),
        c = p.compression;
      g.fillStyle = "#002b3655";
      g.beginPath();
      g.ellipse(q.x + 2, q.y + 3, r, r * 0.7, 0, 0, Math.PI * 2);
      g.fill();
      const gradient = g.createRadialGradient(
        q.x - r * 0.3,
        q.y - r * 0.4,
        0,
        q.x,
        q.y,
        r,
      );
      gradient.addColorStop(0, i % 2 ? "#ffaf9e" : "#ffffff");
      gradient.addColorStop(1, i % 2 ? "#df493e" : "#d2dfd9");
      g.fillStyle = gradient;
      g.beginPath();
      g.ellipse(
        q.x,
        q.y,
        r * (1 + c * 0.12),
        r * (1 - c * 0.23),
        p.roll,
        0,
        Math.PI * 2,
      );
      g.fill();
      g.strokeStyle = "#ffffff88";
      g.lineWidth = 1;
      g.stroke();
    });
  };
}
module.exports = { boundary, install, BuoyMotion };
