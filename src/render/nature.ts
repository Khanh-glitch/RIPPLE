// Environment art for Chapter 02 (and any later chapter that gives a level a wind or terrain).
// Everything here reads the *simulated* air: blades are damped springs driven by the local wind with different
// stiffness, so a gust travels through a reed bed as a wave of bending that overshoots and settles; leaves are
// advected by the same field (more strongly in the air, less on the water) and are pushed by the live wave slope.
import type { Air, World } from "../engine/world";
import { COLORS } from "../engine/defs";

type P3 = (x: number, z: number, y?: number) => { x: number; y: number };
const rand01 = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hashStr = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

interface Blade {
  x: number; z: number; h: number; w: number; stiff: number; ph: number; tone: number; head: boolean;
  bx: number; bz: number; vx: number; vz: number;
}
interface Cluster { x: number; z: number; r: number; kind: "reeds" | "grass"; blades: Blade[]; ux: number; uz: number; solid: boolean }
interface Rock { x: number; z: number; r: number; kind: "rock" | "isle"; pts: number[]; seed: number; h: number }
interface Pad { x: number; z: number; r: number; rot: number; flower: boolean; ph: number; hx: number; hz: number }
interface Drifter {
  x: number; z: number; y: number; vx: number; vz: number; vy: number; kind: number; hue: number; spin: number; flip: number; ph: number;
  age: number; size: number; landed: boolean;
}
const LEAF = ["#9fcf5a", "#d9c349", "#e49a3a", "#7fb84f", "#c8d86a"];
const PETAL = ["#ffd6e4", "#fff1f5", "#ffc2d6"];

export class Nature {
  world: World | null = null;
  clusters: Cluster[] = [];
  rocks: Rock[] = [];
  pads: Pad[] = [];
  drifters: Drifter[] = [];
  reduced = false;
  private rnd = rng(1);
  private spawnAcc = 0;
  private view = { cx: 0, cz: 0, hx: 6, hz: 10 };

  constructor() {
    try {
      this.reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    } catch {
      /* ignore */
    }
  }

  setWorld(w: World | null) {
    this.world = w;
    this.clusters = [];
    this.rocks = [];
    this.pads = [];
    this.drifters = [];
    this.spawnAcc = 0;
    if (!w || !w.wind) return;
    const lv = w.lv;
    const r = rng(hashStr(lv.id));
    this.rnd = rng(hashStr(lv.id) ^ 0x9e3779b9);
    const mkBlades = (n: number, rad: number, kind: "reeds" | "grass", hMul = 1): Blade[] =>
      Array.from({ length: n }, () => {
        const a = r() * 6.2832,
          d = Math.sqrt(r()) * rad;
        const h = (kind === "reeds" ? 1.15 + r() * 0.75 : 0.45 + r() * 0.4) * hMul;
        return {
          x: Math.cos(a) * d, z: Math.sin(a) * d, h, w: kind === "reeds" ? 1.4 + r() * 1.1 : 1.6 + r() * 1.4, stiff: 0.7 + r() * 0.7,
          ph: r() * 6.28, tone: r(), head: kind === "reeds" && r() < 0.28, bx: 0, bz: 0, vx: 0, vz: 0,
        };
      });
    for (const t of lv.terrain ?? []) {
      if (t.kind === "reeds") this.clusters.push({ x: t.x, z: t.z, r: t.r, kind: "reeds", blades: mkBlades(Math.round(46 + t.r * 26), t.r * 0.9, "reeds"), ux: 0, uz: 0, solid: true });
      else {
        const pts: number[] = [];
        const rr = rng((t.seed ?? 1) * 7919 + 13);
        for (let i = 0; i < 16; i++) pts.push(0.86 + rr() * 0.24 + (t.kind === "isle" ? 0.04 * Math.sin(i * 1.7) : 0));
        this.rocks.push({ x: t.x, z: t.z, r: t.r, kind: t.kind, pts, seed: t.seed ?? 1, h: t.kind === "isle" ? 0.5 : 0.62 });
        if (t.kind === "isle") this.clusters.push({ x: t.x, z: t.z, r: t.r * 0.6, kind: "grass", blades: mkBlades(30, t.r * 0.55, "grass", 1.1), ux: 0, uz: 0, solid: true });
      }
    }
    // Shoreline decor around the pond: reeds, grass, lily pads. Same winds, same springs.
    const cx = lv.zone.reduce((s, p) => s + p.x, 0) / lv.zone.length;
    const cz = lv.zone.reduce((s, p) => s + p.z, 0) / lv.zone.length;
    let tries = 0;
    while (this.clusters.filter((c) => !c.solid).length < 12 && tries++ < 300) {
      const a = r() * 6.2832,
        d = 4.5 + r() * 4.2;
      const x = cx + Math.cos(a) * d,
        z = cz + Math.sin(a) * d * 1.05;
      if (Math.abs(x) > 8.6) continue;
      let sd = 1e9;
      for (const p of lv.zone) {
        const dx = Math.abs(x - p.x),
          dz = Math.abs(z - p.z);
        sd = Math.min(sd, p.t === "c" ? Math.hypot(dx, dz) - p.a : Math.hypot(Math.max(dx - (p.a - p.r), 0), Math.max(dz - (p.b - p.r), 0)) - p.r);
      }
      if (sd < 1.35) continue;
      if (this.clusters.some((c) => Math.hypot(c.x - x, c.z - z) < 1.4)) continue;
      if ((lv.terrain ?? []).some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 1)) continue;
      const kind = r() < 0.55 ? "reeds" : "grass";
      this.clusters.push({ x, z, r: 0.5 + r() * 0.5, kind, blades: mkBlades(kind === "reeds" ? 26 : 22, 0.55, kind), ux: 0, uz: 0, solid: false });
    }
    for (let i = 0, k = 0; i < 9 && k++ < 200; ) {
      const a = r() * 6.2832,
        d = 4.7 + r() * 3.8;
      const x = cx + Math.cos(a) * d,
        z = cz + Math.sin(a) * d * 1.05;
      let sd = 1e9;
      for (const p of lv.zone) {
        const dx = Math.abs(x - p.x),
          dz = Math.abs(z - p.z);
        sd = Math.min(sd, p.t === "c" ? Math.hypot(dx, dz) - p.a : Math.hypot(Math.max(dx - (p.a - p.r), 0), Math.max(dz - (p.b - p.r), 0)) - p.r);
      }
      if (sd < 1.0 || Math.abs(x) > 8.6) continue;
      if (this.clusters.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.6)) continue;
      this.pads.push({ x, z, r: 0.28 + r() * 0.3, rot: r() * 6.28, flower: r() < 0.4, ph: r() * 6.28, hx: x, hz: z });
      i++;
    }
    for (const cl of this.clusters) cl.blades.sort((a,b) => a.z-b.z);
  }

  setView(cx: number, cz: number, hx: number, hz: number) {
    this.view = { cx, cz, hx, hz };
  }

  update(dt: number, now: number) {
    const w = this.world;
    if (!w || !w.wind) return;
    dt = Math.min(dt, 0.05);
    const wd = w.wind;
    // vegetation: damped springs with per-blade stiffness (inertia, lag and overshoot differ blade by blade)
    for (const c of this.clusters) {
      const u = wd.at(c.x, c.z);
      c.ux = u.x;
      c.uz = u.z;
      const U = Math.hypot(u.x, u.z);
      const k = Math.tanh(U * 0.2) * 0.92;
      const dx = U > 0.01 ? u.x / U : 0,
        dz = U > 0.01 ? u.z / U : 0;
      for (const b of c.blades) {
        const flutter = 0.1 * Math.min(1.4, U * 0.3) * Math.sin(now * (2.4 + b.ph * 0.5) + b.ph * 9);
        const tx = dx * k + -dz * flutter,
          tz = dz * k + dx * flutter;
        const om = 6.2 / b.stiff,
          zeta = 0.2 + 0.1 * b.tone;
        b.vx += (om * om * (tx - b.bx) - 2 * zeta * om * b.vx) * dt;
        b.vz += (om * om * (tz - b.bz) - 2 * zeta * om * b.vz) * dt;
        b.bx += b.vx * dt;
        b.bz += b.vz * dt;
      }
    }
    for (const p of this.pads) {
      const u = wd.at(p.x, p.z);
      p.hx += (u.x * 0.06 - 0) * dt;
      p.hz += (u.z * 0.06 - 0) * dt;
      p.hx += (p.x - p.hx) * dt * 0.8;
      p.hz += (p.z - p.hz) * dt * 0.8;
      p.rot += (u.x * 0.03 + Math.sin(now * 0.4 + p.ph) * 0.02) * dt;
    }
    // drifters: leaves, petals and seeds
    const info = wd.at(this.view.cx, this.view.cz);
    const Uc = Math.hypot(info.x, info.z);
    const target = Math.min(this.reduced ? 18 : 46, Math.max(0, (Uc - 0.7) * 9));
    const air = this.drifters.filter((d) => !d.landed).length;
    this.spawnAcc += dt * Math.min(5, Uc * 1.1);
    while (this.spawnAcc > 1 && this.drifters.length < target + 14 && air < target * 0.6) {
      this.spawnAcc -= 1;
      this.spawn(info.x, info.z);
    }
    this.spawnAcc = Math.min(this.spawnAcc, 2);
    const v = this.view;
    for (const d of this.drifters) {
      d.age += dt;
      if (!d.landed) {
        const u = wd.air(d.x, d.y + 0.6, d.z);
        const lag = d.kind === 2 ? 1.1 : 2.1;
        const s = d.kind === 2 ? 1.0 : 0.85;
        const Ua = Math.hypot(u.x, u.z) + 0.01;
        d.vx += (u.x * s - d.vx - (u.z / Ua) * Math.sin(now * 3.1 + d.ph) * 0.7 * Ua * 0.35) * lag * dt;
        d.vz += (u.z * s - d.vz + (u.x / Ua) * Math.sin(now * 3.1 + d.ph) * 0.7 * Ua * 0.35) * lag * dt;
        d.vy = -(d.kind === 2 ? 0.16 : 0.34) + Math.sin(now * 2.3 + d.ph * 2) * 0.1 + Math.min(0.5, Ua * 0.06) * Math.max(0, Math.sin(now * 1.1 + d.ph));
        d.y += d.vy * dt;
        d.flip += dt * (3 + Ua * 0.7);
        if (d.y <= 0) {
          d.y = 0;
          d.landed = true;
          d.vy = 0;
        }
      } else {
        const sf = w.water.surface(d.x, d.z);
        const u = wd.at(d.x, d.z);
        d.vx += (u.x * 0.34 - d.vx - sf.gx * 5) * 1.5 * dt;
        d.vz += (u.z * 0.34 - d.vz - sf.gz * 5) * 1.5 * dt;
      }
      d.x += d.vx * dt;
      d.z += d.vz * dt;
      d.spin += (d.vx * 0.2 + 0.4 * Math.sin(now + d.ph)) * dt;
      for (const t of w.terrain) {
        const dx = d.x - t.x,
          dz = d.z - t.z,
          dd = Math.hypot(dx, dz);
        if (d.landed && dd < t.r + 0.1 && dd > 1e-4) {
          d.x = t.x + (dx / dd) * (t.r + 0.1);
          d.z = t.z + (dz / dd) * (t.r + 0.1);
        }
      }
    }
    this.drifters = this.drifters.filter(
      (d) => d.age < (d.landed ? 26 : 40) && Math.abs(d.x - v.cx) < v.hx + 4 && Math.abs(d.z - v.cz) < v.hz + 4,
    );
  }

  private spawn(ux: number, uz: number) {
    const U = Math.hypot(ux, uz) || 1;
    const dx = ux / U,
      dz = uz / U,
      v = this.view;
    const r = this.rnd;
    const ext = Math.abs(dx) * v.hx + Math.abs(dz) * v.hz + 1.2;
    const lat = (r() - 0.5) * 2 * (Math.abs(dz) * v.hx + Math.abs(dx) * v.hz + 1);
    const kind = r() < 0.55 ? 0 : r() < 0.55 ? 1 : 2;
    this.drifters.push({
      x: v.cx - dx * ext - dz * lat, z: v.cz - dz * ext + dx * lat, y: 0.4 + r() * 1.7, vx: ux * 0.5, vz: uz * 0.5, vy: 0, kind,
      hue: Math.floor(r() * 5), spin: r() * 6.28, flip: r() * 6.28, ph: r() * 6.28, age: 0, size: 0.1 + r() * 0.07, landed: false,
    });
  }

  // ---------- drawing ----------
  draw(c: CanvasRenderingContext2D, P: P3, ppu: number, now: number, W: number, H: number) {
    const w = this.world;
    if (!w || !w.wind) return;
    const on = (p: { x: number; y: number }, m = 60) => p.x > -m && p.x < W + m && p.y > -m * 2 && p.y < H + m;
    type Item = { z: number; run: () => void };
    const items: Item[] = [];
    for (const r of this.rocks) items.push({ z: r.z, run: () => this.drawRock(c, P, ppu, r, now) });
    for (const cl of this.clusters) {
      const p0 = P(cl.x, cl.z);
      if (!on(p0, cl.r * ppu + 90)) continue;
      items.push({ z: cl.z + cl.r * 0.2, run: () => this.drawCluster(c, P, ppu, cl) });
    }
    for (const pad of this.pads) {
      const p0 = P(pad.hx, pad.hz);
      if (on(p0)) items.push({ z: pad.hz - 5, run: () => this.drawPad(c, P, ppu, pad, w, now) });
    }
    items.sort((a, b) => a.z - b.z);
    // drifters that float sit under the plants; airborne ones are drawn last (above everything)
    for (const d of this.drifters) if (d.landed) this.drawDrifter(c, P, ppu, d);
    for (const it of items) it.run();
    for (const d of this.drifters) if (!d.landed) this.drawDrifter(c, P, ppu, d);
  }

  private drawDrifter(c: CanvasRenderingContext2D, P: P3, ppu: number, d: Drifter) {
    const p = P(d.x, d.z, d.y);
    const fade = Math.min(1, d.age * 1.5) * (d.landed ? Math.min(1, (26 - d.age) / 3) : 1);
    if (fade <= 0) return;
    const s = d.size * ppu;
    c.save();
    if (d.y > 0.02 || !d.landed) {
      // contact shadow on the water, offset by the sun direction and softened with height
      const g = P(d.x + 0.12 + d.y * 0.1, d.z + 0.1 + d.y * 0.08);
      c.globalAlpha = 0.17 * fade / (1 + d.y * 0.6);
      c.fillStyle = "#02323a";
      c.beginPath();
      c.ellipse(g.x, g.y, s * 0.9, s * 0.5, d.spin, 0, 6.283);
      c.fill();
    }
    c.globalAlpha = fade * (d.landed ? 0.92 : 1);
    c.translate(p.x, p.y);
    if (d.kind === 2) {
      // dandelion-like seed: tuft and filaments
      c.strokeStyle = "rgba(255,255,255,.85)";
      c.lineWidth = 1;
      c.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = d.spin + i * 0.9;
        c.moveTo(0, 0);
        c.lineTo(Math.cos(a) * s * 1.6, Math.sin(a) * s * 1.1);
      }
      c.stroke();
      c.fillStyle = "#fffdf2";
      c.beginPath();
      c.arc(0, 0, s * 0.28, 0, 6.283);
      c.fill();
    } else {
      c.rotate(d.spin);
      const sq = d.landed ? 1 : Math.abs(Math.cos(d.flip)) * 0.8 + 0.2;
      c.scale(1, sq);
      if (d.kind === 0) {
        c.fillStyle = LEAF[d.hue % LEAF.length];
        c.beginPath();
        c.moveTo(-s * 1.5, 0);
        c.quadraticCurveTo(0, -s * 1.15, s * 1.5, 0);
        c.quadraticCurveTo(0, s * 1.15, -s * 1.5, 0);
        c.fill();
        c.strokeStyle = "rgba(20,70,40,.55)";
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(-s * 1.4, 0);
        c.lineTo(s * 1.4, 0);
        c.stroke();
      } else {
        c.fillStyle = PETAL[d.hue % PETAL.length];
        c.beginPath();
        c.ellipse(0, 0, s * 1.1, s * 0.7, 0, 0, 6.283);
        c.fill();
      }
    }
    c.restore();
  }

  private drawCluster(c: CanvasRenderingContext2D, P: P3, ppu: number, cl: Cluster) {
    const blades = cl.blades;
    c.lineCap = "round";
    const px = ppu / 43;
    for (const b of blades) {
      const wx = cl.x + b.x,
        wz = cl.z + b.z;
      const bend = Math.hypot(b.bx, b.bz);
      const h = b.h * (1 - 0.3 * Math.min(1, bend));
      const base = P(wx, wz, 0);
      const mid = P(wx + b.bx * b.h * 0.28, wz + b.bz * b.h * 0.28, h * 0.62);
      const tip = P(wx + b.bx * b.h * 0.95, wz + b.bz * b.h * 0.95, h);
      // light from the upper left: blades bending toward it catch more sun
      const lit = 0.5 + 0.5 * Math.max(-1, Math.min(1, (-b.bx * 0.7 - b.bz * 0.5) * 1.4));
      const L0 = cl.kind === "reeds" ? 24 : 30,
        L1 = (cl.kind === "reeds" ? 36 : 44) + lit * 14 + b.tone * 8;
      const hue = cl.kind === "reeds" ? 118 - b.tone * 22 : 100 + b.tone * 18;
      c.strokeStyle = `hsl(${hue} 42% ${L0 + b.tone * 6}%)`;
      c.lineWidth = b.w * px * 1.15;
      c.beginPath();
      c.moveTo(base.x, base.y);
      c.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y);
      c.stroke();
      c.strokeStyle = `hsl(${hue + 8} 55% ${L1}%)`;
      c.lineWidth = Math.max(0.8, b.w * px * 0.55);
      c.beginPath();
      c.moveTo(mid.x, mid.y);
      c.quadraticCurveTo((mid.x + tip.x) / 2, (mid.y + tip.y) / 2, tip.x, tip.y);
      c.stroke();
      if (b.head) {
        c.fillStyle = "#7a4b2a";
        c.beginPath();
        c.ellipse(tip.x, tip.y - 2 * px, 2.1 * px, 6 * px, Math.atan2(tip.x - mid.x, mid.y - tip.y) * 0.9, 0, 6.283);
        c.fill();
      }
    }
  }

  private drawPad(c: CanvasRenderingContext2D, P: P3, ppu: number, p: Pad, w: World, now: number) {
    const s = w.water.surface(p.hx, p.hz);
    const q = P(p.hx, p.hz, s.h * 1.1);
    const R = p.r * ppu;
    c.save();
    c.translate(q.x, q.y);
    c.rotate(p.rot);
    c.scale(1, 0.9 - Math.min(0.2, Math.hypot(s.gx, s.gz) * 1.5));
    c.fillStyle = "rgba(2,50,58,.22)";
    c.beginPath();
    c.ellipse(R * 0.1, R * 0.12, R, R * 0.95, 0, 0, 6.283);
    c.fill();
    const g = c.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R);
    g.addColorStop(0, "#58c27a");
    g.addColorStop(1, "#1f7d55");
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, R, 0.28, 6.283 - 0.28);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(220,255,220,.28)";
    c.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const a = 0.7 + i * 1.0;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9);
      c.stroke();
    }
    if (p.flower) {
      const sway = Math.sin(now * 1.2 + p.ph) * 0.4;
      c.fillStyle = "#ffe3ee";
      for (let i = 0; i < 6; i++) {
        const a = i * 1.047 + sway;
        c.beginPath();
        c.ellipse(Math.cos(a) * R * 0.22, Math.sin(a) * R * 0.22, R * 0.2, R * 0.1, a, 0, 6.283);
        c.fill();
      }
      c.fillStyle = "#ffd34d";
      c.beginPath();
      c.arc(0, 0, R * 0.09, 0, 6.283);
      c.fill();
    }
    c.restore();
  }

  private blob(c: CanvasRenderingContext2D, cx: number, cy: number, R: number, pts: number[], sy = 1) {
    const n = pts.length;
    const at = (i: number) => {
      const a = (i / n) * 6.2832;
      const r = R * pts[((i % n) + n) % n];
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * sy];
    };
    c.beginPath();
    let [x0, y0] = at(0);
    let [x1, y1] = at(1);
    c.moveTo((x0 + x1) / 2, (y0 + y1) / 2);
    for (let i = 1; i <= n; i++) {
      [x0, y0] = at(i);
      [x1, y1] = at(i + 1);
      c.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
    }
    c.closePath();
  }

  private drawRock(c: CanvasRenderingContext2D, P: P3, ppu: number, r: Rock, now: number) {
    const R = r.r * ppu;
    const base = P(r.x, r.z, 0);
    c.save();
    // soft wet halo and cast shadow on the water
    c.globalAlpha = 0.28;
    c.fillStyle = "#02323a";
    this.blob(c, base.x + R * 0.32, base.y + R * 0.3, R * 1.02, r.pts, 0.82);
    c.fill();
    c.globalAlpha = 1;
    const steps = 7;
    for (let k = 0; k <= steps; k++) {
      const y = (k / steps) * r.h;
      const p = P(r.x, r.z, y);
      const t = k / steps;
      const top = k === steps;
      if (!top) {
        c.fillStyle = `rgb(${Math.round(42 + t * 40)},${Math.round(62 + t * 46)},${Math.round(66 + t * 44)})`;
        this.blob(c, p.x, p.y, R * (0.98 - t * 0.04), r.pts, 0.9);
        c.fill();
      } else {
        const g = c.createRadialGradient(p.x - R * 0.35, p.y - R * 0.35, R * 0.1, p.x, p.y, R * 1.05);
        g.addColorStop(0, r.kind === "isle" ? "#d7d6a6" : "#cfd7d0");
        g.addColorStop(0.55, r.kind === "isle" ? "#9fae7e" : "#8d9d9a");
        g.addColorStop(1, "#4f6567");
        c.fillStyle = g;
        this.blob(c, p.x, p.y, R * 0.93, r.pts, 0.9);
        c.fill();
        // facets, moss and a wet highlight on the sun side
        c.strokeStyle = "rgba(30,50,52,.35)";
        c.lineWidth = 1.2;
        for (let i = 0; i < 4; i++) {
          const a = r.seed * 1.7 + i * 1.6;
          c.beginPath();
          c.moveTo(p.x + Math.cos(a) * R * 0.1, p.y + Math.sin(a) * R * 0.08);
          c.lineTo(p.x + Math.cos(a + 0.2) * R * 0.62, p.y + Math.sin(a + 0.2) * R * 0.5);
          c.stroke();
        }
        c.fillStyle = r.kind === "isle" ? "rgba(70,150,70,.75)" : "rgba(78,140,86,.5)";
        for (let i = 0; i < 5; i++) {
          const a = r.seed * 3.1 + i * 1.3;
          c.beginPath();
          c.ellipse(p.x + Math.cos(a) * R * 0.45, p.y + Math.sin(a) * R * 0.32, R * 0.2, R * 0.11, a, 0, 6.283);
          c.fill();
        }
        c.strokeStyle = "rgba(255,255,255,.55)";
        c.lineWidth = 2;
        c.beginPath();
        c.arc(p.x, p.y, R * 0.7, 3.5, 4.5);
        c.stroke();
      }
    }
    if (r.kind === "isle") {
      // a small shrub that shivers with the local turbulence
      const t = P(r.x - r.r * 0.15, r.z - r.r * 0.1, r.h + 0.15);
      const w = this.world!.wind!.at(r.x, r.z);
      const sh = Math.min(1, Math.hypot(w.x, w.z) * 0.15);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + r.seed;
        const px = t.x + Math.cos(a) * R * 0.24 + w.x * 0.9 * sh + Math.sin(now * 3 + i) * sh * 1.5;
        const py = t.y + Math.sin(a) * R * 0.14 - R * 0.1;
        c.fillStyle = i % 2 ? "#2f8a4a" : "#3ea35b";
        c.beginPath();
        c.arc(px, py, R * 0.2, 0, 6.283);
        c.fill();
      }
    }
    c.restore();
  }

  /** Parachutes: gores, scalloped skirt, shroud lines and a pendulum swing driven by the simulation. */
  drawChutes(c: CanvasRenderingContext2D, P: P3, ppu: number, now: number) {
    const w = this.world;
    if (!w) return;
    for (const a of w.air) if (a.chute > 0 && a.delay <= 0) this.drawChute(c, P, ppu, a, now);
  }
  private drawChute(c: CanvasRenderingContext2D, P: P3, ppu: number, a: Air, now: number) {
    const toy = P(a.x, a.z, a.y + 0.28);
    const open = Math.min(1, a.t / 0.7);
    const ov = 1 + Math.sin(Math.min(1, open) * Math.PI) * 0.12;
    const R = a.chute * ppu * (0.45 + 0.55 * open) * ov * (1 + a.y * 0.012);
    const ry = R * (0.5 + 0.2 * open);
    const lift = (1.2 * 0.38 + 0.18) * ppu * (0.6 + 0.4 * open);
    const sx = Math.sin(a.sw) * 0.9 * ppu * 0.6;
    const cx = toy.x + sx,
      cy = toy.y - lift;
    const pal = [COLORS[(a.id * 7) % 4].hex, "#fff4da"];
    c.save();
    c.lineCap = "round";
    const edge: [number, number][] = [];
    for (let i = 0; i <= 6; i++) {
      const th = Math.PI - (Math.PI * i) / 6;
      edge.push([cx + Math.cos(th) * R, cy - Math.sin(th) * ry * 0.18]);
    }
    // shroud lines first
    c.strokeStyle = "rgba(255,255,255,.55)";
    c.lineWidth = 1;
    for (let i = 0; i <= 6; i += 1) {
      c.beginPath();
      c.moveTo(edge[i][0], edge[i][1]);
      c.lineTo(toy.x, toy.y - 4);
      c.stroke();
    }
    // canopy panels
    for (let i = 0; i < 6; i++) {
      const [x0, y0] = edge[i],
        [x1, y1] = edge[i + 1];
      c.fillStyle = pal[i % 2];
      c.beginPath();
      c.moveTo(cx, cy - ry);
      c.quadraticCurveTo(cx + (x0 - cx) * 0.62, cy - ry * 0.98 + (y0 - cy) * 0.1, x0, y0);
      c.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + R * 0.1, x1, y1);
      c.quadraticCurveTo(cx + (x1 - cx) * 0.62, cy - ry * 0.98 + (y1 - cy) * 0.1, cx, cy - ry);
      c.closePath();
      c.fill();
    }
    const g = c.createLinearGradient(cx - R, cy - ry, cx + R * 0.7, cy + ry * 0.2);
    g.addColorStop(0, "rgba(255,255,255,.42)");
    g.addColorStop(0.5, "rgba(255,255,255,0)");
    g.addColorStop(1, "rgba(0,40,60,.3)");
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(cx, cy - ry * 0.35, R, ry * 0.78, 0, Math.PI, 6.283);
    c.fill();
    c.strokeStyle = "rgba(60,40,30,.28)";
    c.lineWidth = 1;
    c.stroke();
    // a tap target hint: a faint pulse ring while a puff is available
    if (a.puffCd <= 0 && a.y > 0.6) {
      c.strokeStyle = `rgba(255,255,255,${0.14 + 0.1 * Math.sin(now * 5 + a.id)})`;
      c.lineWidth = 1.5;
      c.setLineDash([3, 6]);
      c.beginPath();
      c.ellipse(cx, cy, R * 1.28, ry * 1.5, 0, 0, 6.283);
      c.stroke();
    }
    c.restore();
  }
}

export { rand01 };
