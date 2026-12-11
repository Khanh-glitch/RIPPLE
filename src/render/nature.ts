// Aeroelastic 3D miniature water-garden environment for Chapter 02 (and any future windy chapter).
// Unlike flat 2D overlays, every boulder, islet, lily pad, lotus blossom, cattail stalk, arched reed blade,
// and detached curling willow leaf renders directly inside the depth-tested WebGL2 PBR pass — rooted beneath
// the waterline and lit by the exact same sunlight and water heightfield as the RIPPLE toys.
import type { World } from "../engine/world";
import { COLORS, OBJECTS, zoneSd } from "../engine/defs";
import { FLY_R } from "./renderer";

type P3 = (x: number, z: number, y?: number) => { x: number; y: number };
export const rand01 = (n: number) => {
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
  x: number; z: number; y0: number;
  h: number; w: number;
  stiff: number; ph: number; tone: number;
  az: number; arch: number;
  head: boolean;
  bx: number; bz: number; vx: number; vz: number;
}
interface Cluster {
  x: number; z: number; r: number;
  kind: "reeds" | "grass";
  blades: Blade[];
  solid: boolean;
}
export interface RockProp {
  x: number; z: number; r: number; y: number; yaw: number;
  kind: "rock" | "isle";
  variant: number;
  seed: number;
  shrubSwayX: number;
  shrubSwayZ: number;
}
export interface PadProp {
  ax: number; az: number; // submerged petiole root anchor
  hx: number; hz: number; // live surface pad center (slack-tethered to root)
  vx: number; vz: number;
  r: number; slack: number; rot: number;
  variant: number;
  flower: 0 | 1 | 2; // 0 none, 1 pink lotus, 2 cream lotus
  ph: number;
  pitchX: number; pitchZ: number;
}
interface Drifter {
  x: number; z: number; y: number;
  vx: number; vz: number; vy: number;
  kind: 0 | 1 | 2; // 0 willow leaf, 1 lotus petal, 2 dandelion pappus seed
  hue: number;
  spin: number; flip: number; ph: number;
  age: number; size: number; landed: boolean;
}

export const MAX_FOLIAGE_VERTS = 30000;

export class Nature {
  world: World | null = null;
  clusters: Cluster[] = [];
  rocks: RockProp[] = [];
  pads: PadProp[] = [];
  drifters: Drifter[] = [];
  reduced = false;
  private rnd = rng(1);
  private spawnAcc = 0;
  private view = { cx: 0, cz: 0, hx: 6, hz: 10 };
  private uTmp = { x: 0, z: 0 };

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
    if (!w || (!w.wind && w.terrain.length === 0)) return;
    const lv = w.lv;
    const r = rng(hashStr(lv.id) ^ 0x517cc1b7);
    this.rnd = rng(hashStr(lv.id) ^ 0x9e3779b9);

    const mkBlades = (n: number, rad: number, kind: "reeds" | "grass", hMul = 1, yBase = -0.34): Blade[] =>
      Array.from({ length: n }, () => {
        const a = r() * 6.2832;
        const d = Math.pow(r(), 0.58) * rad;
        const head = kind === "reeds" && r() < 0.26;
        const h = (kind === "reeds" ? (head ? 0.92 + r() * 0.42 : 0.72 + r() * 0.46) : 0.34 + r() * 0.28) * hMul;
        return {
          x: Math.cos(a) * d,
          z: Math.sin(a) * d,
          y0: yBase,
          h,
          w: kind === "reeds" ? (head ? 0.030 + r() * 0.01 : 0.044 + r() * 0.022) : 0.036 + r() * 0.018,
          stiff: head ? 0.92 + r() * 0.35 : 0.58 + r() * 0.68,
          ph: r() * 6.2832,
          tone: r(),
          az: a + (r() - 0.5) * 1.1,
          arch: head ? 0.06 + r() * 0.08 : 0.22 + r() * 0.26,
          head,
          bx: 0, bz: 0, vx: 0, vz: 0,
        };
      });

    // Gameplay terrain rocks, mossy islets, and rooted reed beds
    for (const t of w.terrain) {
      const sd = t.seed ?? Math.floor(r() * 99);
      if (t.kind === "reeds") {
        // Check if inside play zone: keep stalks cleanly sculpted so gale bending frames rather than covers holes
        const inside = zoneSd(lv.zone, t.x, t.z) < 0.5;
        const count = inside ? Math.round(28 + t.r * 16) : Math.round(26 + t.r * 14);
        this.clusters.push({
          x: t.x, z: t.z, r: t.r, kind: "reeds",
          blades: mkBlades(count, t.r * 0.84, "reeds", inside ? 0.78 : 1.08, -0.34),
          solid: true,
        });
      } else {
        this.rocks.push({
          x: t.x, z: t.z, r: t.r, y: 0,
          yaw: ((sd * 1.618) % 1) * Math.PI * 2,
          kind: t.kind,
          variant: sd % (t.kind === "isle" ? 2 : 3),
          seed: sd,
          shrubSwayX: 0, shrubSwayZ: 0,
        });
        if (t.kind === "isle") {
          this.clusters.push({
            x: t.x + t.r * 0.14, z: t.z + t.r * 0.08, r: t.r * 0.52,
            kind: "grass",
            blades: mkBlades(22, t.r * 0.44, "grass", 0.92, t.r * 0.34),
            solid: true,
          });
        }
      }
    }

    const cx = lv.zone.reduce((s, p) => s + p.x, 0) / lv.zone.length;
    const cz = lv.zone.reduce((s, p) => s + p.z, 0) / lv.zone.length;
    const windDir = lv.wind?.dir ?? 0;

    // Deliberately composed outer miniature water-garden shoreline framing (wide clear center pond!)
    // Bias a few cattail tufts upwind so advancing gusts visibly bend distant foliage before striking balls.
    let tries = 0;
    const targetClusters = 10;
    let placedOuter = 0;
    while (placedOuter < targetClusters && tries++ < 360) {
      const upwindBias = placedOuter < 4;
      const a = upwindBias ? windDir + Math.PI + (r() - 0.5) * 1.55 : r() * 6.2832;
      const d = 4.6 + r() * 3.9;
      const x = cx + Math.cos(a) * d;
      const z = cz + Math.sin(a) * d * 1.08;
      if (Math.abs(x) > 8.6 || Math.abs(z) > 10.5) continue;
      if (zoneSd(lv.zone, x, z) < 1.35) continue;
      if (this.clusters.some((c) => Math.hypot(c.x - x, c.z - z) < 1.85)) continue;
      if (this.rocks.some((rk) => Math.hypot(rk.x - x, rk.z - z) < rk.r + 1.15)) continue;
      const kind = r() < 0.62 ? "reeds" : "grass";
      this.clusters.push({
        x, z, r: 0.52 + r() * 0.38, kind,
        blades: mkBlades(kind === "reeds" ? 18 : 15, 0.52, kind, 1.0 + r() * 0.22, kind === "reeds" ? -0.34 : -0.22),
        solid: false,
      });
      placedOuter++;
    }

    // 4 quiet outer half-submerged garden stepping stones anchoring visual depth outside the play buoys
    for (let i = 0, k = 0; i < 4 && k++ < 180; ) {
      const a = r() * 6.2832;
      const d = 5.1 + r() * 3.8;
      const x = cx + Math.cos(a) * d;
      const z = cz + Math.sin(a) * d * 1.06;
      if (Math.abs(x) > 8.6 || Math.abs(z) > 10.2) continue;
      if (zoneSd(lv.zone, x, z) < 1.65) continue;
      if (this.rocks.some((rk) => Math.hypot(rk.x - x, rk.z - z) < rk.r + 2.2)) continue;
      if (this.clusters.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.9)) continue;
      const rad = 0.42 + r() * 0.28;
      this.rocks.push({
        x, z, r: rad, y: -0.06, yaw: r() * Math.PI * 2,
        kind: "rock", variant: i % 3, seed: 50 + i * 7,
        shrubSwayX: 0, shrubSwayZ: 0,
      });
      i++;
    }

    // Grouped pairs/trios of cupped 3D botanical Nymphaea lily pads (as real ponds grow them in organic pockets)
    let padGroups = 0, gtries = 0;
    while (padGroups < 4 && gtries++ < 220) {
      const a = r() * 6.2832;
      const d = 4.9 + r() * 3.5;
      const gx = cx + Math.cos(a) * d;
      const gz = cz + Math.sin(a) * d * 1.06;
      if (Math.abs(gx) > 8.2 || Math.abs(gz) > 9.8) continue;
      if (zoneSd(lv.zone, gx, gz) < 1.15) continue;
      if (this.rocks.some((rk) => Math.hypot(rk.x - gx, rk.z - gz) < rk.r + 1.0)) continue;
      if (this.pads.some((p) => Math.hypot(p.ax - gx, p.az - gz) < 2.2)) continue;
      const count = 2 + (r() < 0.65 ? 1 : 0);
      for (let m = 0; m < count; m++) {
        const ma = r() * 6.2832;
        const md = m === 0 ? 0 : 0.62 + r() * 0.44;
        const px = gx + Math.cos(ma) * md;
        const pz = gz + Math.sin(ma) * md;
        if (zoneSd(lv.zone, px, pz) < 0.85) continue;
        if (this.pads.some((p) => Math.hypot(p.ax - px, p.az - pz) < p.r + 0.34)) continue;
        const pr = m === 0 ? 0.46 + r() * 0.16 : 0.28 + r() * 0.17;
        const flower: 0 | 1 | 2 = m === 0 && r() < 0.72 ? (r() < 0.65 ? 1 : 2) : 0;
        this.pads.push({
          ax: px, az: pz, hx: px, hz: pz, vx: 0, vz: 0,
          r: pr, slack: 0.16 + pr * 0.22,
          rot: r() * Math.PI * 2,
          variant: (padGroups + m) & 1,
          flower,
          ph: r() * Math.PI * 2,
          pitchX: 0, pitchZ: 0,
        });
      }
      padGroups++;
    }
    // Seed a handful of quiet floating leaves so wind streams begin reading right on frame 1
    if (lv.wind) {
      for (let i = 0; i < 8; i++) {
        this.drifters.push({
          x: cx + (r() - 0.5) * 10,
          z: cz + (r() - 0.5) * 11,
          y: 0, vx: 0, vz: 0, vy: 0,
          kind: r() < 0.72 ? 0 : 1,
          hue: Math.floor(r() * 5),
          spin: r() * 6.28, flip: 0, ph: r() * 6.28,
          age: r() * 8, size: 0.12 + r() * 0.06, landed: true,
        });
      }
    }
  }

  setView(cx: number, cz: number, hx: number, hz: number) {
    this.view = { cx, cz, hx, hz };
  }

  update(dt: number, now: number) {
    const w = this.world;
    if (!w || !w.wind) return;
    dt = Math.min(dt, 0.05);
    const wd = w.wind;
    const u = this.uTmp;

    // 1. Per-blade causal aeroelastic damped springs — samples live wind at each stalk's world spot
    for (const c of this.clusters) {
      for (const b of c.blades) {
        const wx = c.x + b.x, wz = c.z + b.z;
        wd.at(wx, wz, u);
        const U = Math.hypot(u.x, u.z);
        const bendMag = Math.tanh(U * 0.21) * (b.head ? 0.78 : 0.96);
        const dx = U > 0.02 ? u.x / U : 0;
        const dz = U > 0.02 ? u.z / U : 0;
        // High-frequency cross-wind aeroelastic flutter proportional to velocity
        const flutAmp = 0.095 * Math.min(1.5, U * 0.28) / b.stiff;
        const flutter = flutAmp * Math.sin(now * (2.6 + U * 0.48 + (b.ph % 1.4)) + b.ph * 7.0);
        const naturalArch = b.arch * (1 - bendMag * 0.65);
        const tx = Math.cos(b.az) * naturalArch + dx * bendMag - dz * flutter;
        const tz = Math.sin(b.az) * naturalArch + dz * bendMag + dx * flutter;
        const om = 6.4 / b.stiff;
        const zeta = 0.22 + 0.12 * b.tone;
        b.vx += (om * om * (tx - b.bx) - 2 * zeta * om * b.vx) * dt;
        b.vz += (om * om * (tz - b.bz) - 2 * zeta * om * b.vz) * dt;
        b.bx += b.vx * dt;
        b.bz += b.vz * dt;
      }
    }

    // 2. Islet miniature shrubs shiver organically in local airflow
    for (const rk of this.rocks) {
      if (rk.kind !== "isle") continue;
      wd.at(rk.x, rk.z, u);
      const U = Math.hypot(u.x, u.z);
      const sh = Math.min(0.28, U * 0.042);
      const tx = (U > 0.02 ? (u.x / U) * sh : 0) + Math.sin(now * 3.8 + rk.seed) * sh * 0.22;
      const tz = (U > 0.02 ? (u.z / U) * sh : 0) + Math.cos(now * 3.1 + rk.seed * 1.4) * sh * 0.22;
      rk.shrubSwayX += (tx - rk.shrubSwayX) * Math.min(1, dt * 6);
      rk.shrubSwayZ += (tz - rk.shrubSwayZ) * Math.min(1, dt * 6);
    }

    // 3. Lily pads: petiole-tethered buoyant discs (completely distinct from loose free leaves!)
    for (const p of this.pads) {
      wd.at(p.hx, p.hz, u);
      const sf = w.water.surface(p.hx, p.hz);
      // wind pulls pad softly, wave slope shoves it, underwater stem pulls back tightly beyond slack
      const fx = u.x * 0.28 - sf.gx * 3.2 + (p.ax - p.hx) * 2.2;
      const fz = u.z * 0.28 - sf.gz * 3.2 + (p.az - p.hz) * 2.2;
      p.vx = (p.vx + fx * dt) * Math.exp(-3.4 * dt);
      p.vz = (p.vz + fz * dt) * Math.exp(-3.4 * dt);
      p.hx += p.vx * dt;
      p.hz += p.vz * dt;
      const dx = p.hx - p.ax, dz = p.hz - p.az, d = Math.hypot(dx, dz);
      if (d > p.slack && d > 1e-4) {
        p.hx = p.ax + (dx / d) * p.slack;
        p.hz = p.az + (dz / d) * p.slack;
      }
      const U = Math.hypot(u.x, u.z);
      if (U > 0.35) {
        // Subtle weathervaning torque aligns the deep V-notch gently downwind
        const want = Math.atan2(u.z, u.x);
        const da = Math.atan2(Math.sin(want - p.rot), Math.cos(want - p.rot));
        p.rot += da * Math.min(0.45, U * 0.08) * dt;
      } else {
        p.rot += Math.sin(now * 0.35 + p.ph) * 0.025 * dt;
      }
      // Windward rim catches slight aerodynamic lift tipping on top of live wave slope
      const tpx = -sf.gx * 1.15 - u.x * 0.026;
      const tpz = -sf.gz * 1.15 - u.z * 0.026;
      p.pitchX += (tpx - p.pitchX) * Math.min(1, dt * 8);
      p.pitchZ += (tpz - p.pitchZ) * Math.min(1, dt * 8);
    }

    // 4. Detached drifters: curling willow leaves, fallen petals & gossamer dandelion fluff
    const info = wd.at(this.view.cx, this.view.cz, u);
    const Uc = Math.hypot(info.x, info.z);
    const maxCap = this.reduced ? 18 : 44;
    const target = Math.min(maxCap, Math.max(8, Uc * 8.2));
    let airCount = 0;
    for (const d of this.drifters) if (!d.landed) airCount++;
    this.spawnAcc += dt * Math.min(4.8, 0.35 + Uc * 1.05);
    while (this.spawnAcc > 1 && this.drifters.length < target + 10 && airCount < target * 0.55) {
      this.spawnAcc -= 1;
      this.spawnDrifter(info.x, info.z);
      airCount++;
    }
    this.spawnAcc = Math.min(this.spawnAcc, 2);
    const v = this.view;
    for (const d of this.drifters) {
      d.age += dt;
      if (!d.landed) {
        wd.air(d.x, d.y + 0.55, d.z, u);
        const lag = d.kind === 2 ? 1.15 : 2.15;
        const s = d.kind === 2 ? 1.05 : 0.88;
        const Ua = Math.hypot(u.x, u.z) + 0.01;
        d.vx += (u.x * s - d.vx - (u.z / Ua) * Math.sin(now * 3.1 + d.ph) * 0.65 * Ua * 0.34) * lag * dt;
        d.vz += (u.z * s - d.vz + (u.x / Ua) * Math.sin(now * 3.1 + d.ph) * 0.65 * Ua * 0.34) * lag * dt;
        d.vy = -(d.kind === 2 ? 0.14 : 0.33) + Math.sin(now * 2.4 + d.ph * 2) * 0.1 + Math.min(0.42, Ua * 0.055) * Math.max(0, Math.sin(now * 1.2 + d.ph));
        d.y += d.vy * dt;
        d.flip += dt * (3.2 + Ua * 0.72);
        if (d.y <= 0) {
          d.y = 0;
          d.landed = true;
          d.vy = 0;
          if (d.kind === 2) d.age = 24.5; // delicate seed dissolves softly on touching water
        }
      } else {
        const sf = w.water.surface(d.x, d.z);
        wd.at(d.x, d.z, u);
        // Detached leaves ride surface wind shear freely & stream cleanly inside Boomerang lanes!
        d.vx += (u.x * 0.44 - d.vx - sf.gx * 5.2) * 1.7 * dt;
        d.vz += (u.z * 0.44 - d.vz - sf.gz * 5.2) * 1.7 * dt;
        // Wrap organically around solid rocks & islets
        for (const t of w.terrain) {
          const dx = d.x - t.x, dz = d.z - t.z, dd = Math.hypot(dx, dz);
          if (dd < t.r + 0.12 && dd > 1e-4) {
            const nx = dx / dd, nz = dz / dd;
            d.x = t.x + nx * (t.r + 0.12);
            d.z = t.z + nz * (t.r + 0.12);
          }
        }
      }
      d.x += d.vx * dt;
      d.z += d.vz * dt;
      d.spin += (d.landed ? (d.vx * 0.26 - d.vz * 0.14) : d.vx * 0.42 + Math.sin(now * 2 + d.ph) * 0.7) * dt;
    }
    this.drifters = this.drifters.filter(
      (d) => d.age < (d.landed ? 26 : 36) && Math.abs(d.x - v.cx) < v.hx + 4.5 && Math.abs(d.z - v.cz) < v.hz + 4.5,
    );
  }

  private spawnDrifter(ux: number, uz: number) {
    const r = this.rnd, v = this.view;
    const U = Math.hypot(ux, uz);
    const kind: 0 | 1 | 2 = r() < 0.56 ? 0 : r() < 0.62 ? 1 : 2;
    let x: number, z: number;
    if (U > 0.35) {
      const dx = ux / U, dz = uz / U;
      const ext = Math.abs(dx) * v.hx + Math.abs(dz) * v.hz + 1.0;
      const lat = (r() - 0.5) * 2 * (Math.abs(dz) * v.hx + Math.abs(dx) * v.hz + 1.2);
      x = v.cx - dx * ext - dz * lat;
      z = v.cz - dz * ext + dx * lat;
    } else {
      x = v.cx + (r() - 0.5) * v.hx * 2;
      z = v.cz + (r() - 0.5) * v.hz * 2;
    }
    this.drifters.push({
      x, z, y: r() < 0.35 && kind !== 2 ? 0 : 0.45 + r() * 1.9,
      vx: ux * 0.45, vz: uz * 0.45, vy: 0,
      kind, hue: Math.floor(r() * 5),
      spin: r() * 6.28, flip: r() * 6.28, ph: r() * 6.28,
      age: 0, size: kind === 1 ? 0.10 + r() * 0.05 : 0.13 + r() * 0.06,
      landed: false,
    });
  }

  /**
   * Pack every aeroelastic 3D reed stalk, arched V-folded ribbon blade, Typha cattail spike,
   * and curled 3D floating/airborne willow leaf or petal into one interleaved Float32Array (stride 10).
   * Returns total vertex count written (zero per-frame allocations).
   */
  packFoliage(out: Float32Array): number {
    const w = this.world;
    if (!w) return 0;
    let ptr = 0;
    const limit = MAX_FOLIAGE_VERTS * 10 - 900;
    const pushV = (x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number, gl: number) => {
      out[ptr++] = x; out[ptr++] = y; out[ptr++] = z;
      out[ptr++] = nx; out[ptr++] = ny; out[ptr++] = nz;
      out[ptr++] = r; out[ptr++] = g; out[ptr++] = b;
      out[ptr++] = gl;
    };
    const pushQuad = (
      ax: number, ay: number, az: number, anx: number, any: number, anz: number, ar: number, ag: number, ab: number, agl: number,
      bx: number, by: number, bz: number, bnx: number, bny: number, bnz: number, br: number, bg: number, bb: number, bgl: number,
      cx: number, cy: number, cz: number, cnx: number, cny: number, cnz: number, cr: number, cg: number, cb: number, cgl: number,
      dx: number, dy: number, dz: number, dnx: number, dny: number, dnz: number, dr: number, dg: number, db: number, dgl: number,
    ) => {
      pushV(ax, ay, az, anx, any, anz, ar, ag, ab, agl);
      pushV(bx, by, bz, bnx, bny, bnz, br, bg, bb, bgl);
      pushV(cx, cy, cz, cnx, cny, cnz, cr, cg, cb, cgl);
      pushV(ax, ay, az, anx, any, anz, ar, ag, ab, agl);
      pushV(cx, cy, cz, cnx, cny, cnz, cr, cg, cb, cgl);
      pushV(dx, dy, dz, dnx, dny, dnz, dr, dg, db, dgl);
    };

    const { cx: vcx, cz: vcz, hx: vhx, hz: vhz } = this.view;

    // A. Aeroelastic 3D reed culms, V-folded arched leaf blades, and plush beveled cattail spikes
    for (const cl of this.clusters) {
      if (Math.abs(cl.x - vcx) > vhx + 2.8 || Math.abs(cl.z - vcz) > vhz + 3.2) continue;
      const isReed = cl.kind === "reeds";
      for (const b of cl.blades) {
        if (ptr >= limit) break;
        const x0 = cl.x + b.x, z0 = cl.z + b.z, y0 = b.y0;
        const bend = Math.hypot(b.bx, b.bz);
        const hEff = b.h * (1 - 0.28 * Math.min(1.05, bend));
        const sx = Math.cos(b.az + 1.5708), sz = Math.sin(b.az + 1.5708);
        const fx = -sz, fz = sx;
        const rBase = (isReed ? 0.14 : 0.17) + b.tone * 0.06;
        const gBase = (isReed ? 0.34 : 0.42) + b.tone * 0.10;
        const bBase = (isReed ? 0.14 : 0.15) + b.tone * 0.04;
        const rTip = (isReed ? 0.36 : 0.44) + b.tone * 0.14;
        const gTip = (isReed ? 0.62 : 0.72) + b.tone * 0.12;
        const bTip = (isReed ? 0.20 : 0.22) + b.tone * 0.05;

        const segs = 3;
        let px = x0, py = y0, pz = z0;
        let pnx = fx, pny = 0.25, pnz = fz;
        for (let k = 1; k <= segs; k++) {
          const t0 = (k - 1) / segs;
          const t1 = k / segs;
          const e1 = Math.pow(t1, 1.75);
          const nxP = x0 + b.bx * b.h * e1;
          const nzP = z0 + b.bz * b.h * e1;
          const nyP = y0 + (hEff - y0) * Math.sin(t1 * Math.PI * 0.52);
          const w0 = b.w * (1 - t0 * (b.head ? 0.42 : 0.88));
          const w1 = b.w * (1 - t1 * (b.head ? 0.42 : 0.88));
          const fold0 = w0 * 0.48, fold1 = w1 * 0.48;
          const r0 = rBase + (rTip - rBase) * t0, g0 = gBase + (gTip - gBase) * t0, bl0 = bBase + (bTip - bBase) * t0;
          const r1 = rBase + (rTip - rBase) * t1, g1 = gBase + (gTip - gBase) * t1, bl1 = bBase + (bTip - bBase) * t1;
          const nnx = fx * 0.65 - b.bx * 0.35, nny = 0.55 + t1 * 0.35, nnz = fz * 0.65 - b.bz * 0.35;
          const nl = Math.hypot(nnx, nny, nnz) || 1;
          const unx = nnx / nl, uny = nny / nl, unz = nnz / nl;
          // Left wing of V-folded 3D arched botanical blade (catches distinct dual-plane sun sheen along midrib)
          const lnx = unx - sx * 0.42, lnz = unz - sz * 0.42;
          const rnx = unx + sx * 0.42, rnz = unz + sz * 0.42;
          pushQuad(
            px - sx * w0, py, pz - sz * w0, lnx, pny, lnz, r0 * 0.88, g0 * 0.90, bl0 * 0.86, 0.36,
            px + fx * fold0, py + fold0 * 0.35, pz + fz * fold0, pnx, pny + 0.15, pnz, r0 * 1.06, g0 * 1.08, bl0 * 1.02, 0.58,
            nxP + fx * fold1, nyP + fold1 * 0.35, nzP + fz * fold1, unx, uny + 0.15, unz, r1 * 1.08, g1 * 1.10, bl1 * 1.02, 0.60,
            nxP - sx * w1, nyP, nzP - sz * w1, lnx, uny, lnz, r1 * 0.88, g1 * 0.92, bl1 * 0.86, 0.36,
          );
          // Right wing of V-folded blade
          pushQuad(
            px + fx * fold0, py + fold0 * 0.35, pz + fz * fold0, pnx, pny + 0.15, pnz, r0 * 1.06, g0 * 1.08, bl0 * 1.02, 0.58,
            px + sx * w0, py, pz + sz * w0, rnx, pny, rnz, r0 * 0.78, g0 * 0.84, bl0 * 0.82, 0.32,
            nxP + sx * w1, nyP, nzP + sz * w1, rnx, uny, rnz, r1 * 0.78, g1 * 0.86, bl1 * 0.82, 0.32,
            nxP + fx * fold1, nyP + fold1 * 0.35, nzP + fz * fold1, unx, uny + 0.15, unz, r1 * 1.08, g1 * 1.10, bl1 * 1.02, 0.60,
          );
          if (b.head && k === segs) {
            // Plush 5-sided velvety beveled Typha cattail flower cylinder aligned along exact tip tangent!
            let tx = nxP - px, ty = nyP - py, tz = nzP - pz;
            const tl = Math.hypot(tx, ty, tz) || 1;
            tx /= tl; ty /= tl; tz /= tl;
            const c0x = nxP - tx * 0.24, c0y = nyP - ty * 0.24, c0z = nzP - tz * 0.24;
            const c1x = nxP + tx * 0.04, c1y = nyP + ty * 0.04, c1z = nzP + tz * 0.04;
            const spireX = nxP + tx * 0.17, spireY = nyP + ty * 0.17, spireZ = nzP + tz * 0.17;
            const upx = Math.abs(ty) > 0.92 ? 1 : 0, upy = Math.abs(ty) > 0.92 ? 0 : 1;
            let u1x = -tz * upy, u1y = tz * upx, u1z = tx * upy - ty * upx;
            const u1l = Math.hypot(u1x, u1y, u1z) || 1;
            u1x /= u1l; u1y /= u1l; u1z /= u1l;
            const u2x = ty * u1z - tz * u1y, u2y = tz * u1x - tx * u1z, u2z = tx * u1y - ty * u1x;
            const hr = 0.044 + b.tone * 0.011;
            const crA = 0.44 + b.tone * 0.09, cgA = 0.23 + b.tone * 0.05, cbA = 0.12 + b.tone * 0.03;
            const sides = 5;
            for (let s = 0; s < sides; s++) {
              const a0 = (s / sides) * 6.2832, a1 = ((s + 1) / sides) * 6.2832;
              const d0x = u1x * Math.cos(a0) + u2x * Math.sin(a0), d0y = u1y * Math.cos(a0) + u2y * Math.sin(a0), d0z = u1z * Math.cos(a0) + u2z * Math.sin(a0);
              const d1x = u1x * Math.cos(a1) + u2x * Math.sin(a1), d1y = u1y * Math.cos(a1) + u2y * Math.sin(a1), d1z = u1z * Math.cos(a1) + u2z * Math.sin(a1);
              pushQuad(
                c0x + d0x * hr, c0y + d0y * hr, c0z + d0z * hr, d0x, d0y, d0z, crA * 0.86, cgA * 0.84, cbA * 0.84, 0.14,
                c0x + d1x * hr, c0y + d1y * hr, c0z + d1z * hr, d1x, d1y, d1z, crA * 0.86, cgA * 0.84, cbA * 0.84, 0.14,
                c1x + d1x * hr, c1y + d1y * hr, c1z + d1z * hr, d1x, d1y, d1z, crA * 1.12, cgA * 1.08, cbA * 1.02, 0.18,
                c1x + d0x * hr, c1y + d0y * hr, c1z + d0z * hr, d0x, d0y, d0z, crA * 1.12, cgA * 1.08, cbA * 1.02, 0.18,
              );
              // Rounded velvety crown cap fading to pale golden-buff seed tip spire
              pushV(c1x + d0x * hr, c1y + d0y * hr, c1z + d0z * hr, d0x, d0y + 0.4, d0z, crA * 1.18, cgA * 1.12, cbA * 1.04, 0.18);
              pushV(c1x + d1x * hr, c1y + d1y * hr, c1z + d1z * hr, d1x, d1y + 0.4, d1z, crA * 1.18, cgA * 1.12, cbA * 1.04, 0.18);
              pushV(spireX, spireY, spireZ, tx, ty, tz, 0.78, 0.68, 0.44, 0.24);
            }
          }
          px = nxP; py = nyP; pz = nzP;
          pnx = unx; pny = uny; pnz = unz;
        }
      }
    }

    return ptr / 10;
  }

  /** Lightweight 2D details strictly suited to crisp hairline vectors: gossamer dandelion seeds, leaf height shadows & parachute landing cues. */
  drawAirOverlay(c: CanvasRenderingContext2D, P: P3, ppu: number, now: number) {
    const w = this.world;
    if (!w) return;
    // Pad and rock contact shadows are cast directly underwater inside fragWater (uBodies).
    for (const d of this.drifters) {
      const fade = Math.min(1, d.age * 1.6) * (d.landed ? Math.min(1, (26 - d.age) / 3) : 1);
      if (fade <= 0) continue;
      if (d.y > 0.08 && d.kind !== 2) {
        const g = P(d.x + 0.14 + d.y * 0.12, d.z + 0.12 + d.y * 0.1);
        const s = d.size * ppu;
        c.fillStyle = `rgba(2, 42, 50, ${(0.18 * fade) / (1 + d.y * 0.55)})`;
        c.beginPath();
        c.ellipse(g.x, g.y, s * 1.15, s * 0.45, d.spin, 0, 6.283);
        c.fill();
      } else if (d.kind === 2) {
        // Delicate luminous sunlit dandelion pappus filament star
        const p = P(d.x, d.z, d.y);
        const s = d.size * ppu * 0.92;
        c.save();
        c.globalAlpha = fade * 0.88;
        c.translate(p.x, p.y);
        c.strokeStyle = "rgba(255,253,244,0.82)";
        c.lineWidth = 0.95;
        c.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = d.spin + (i * Math.PI) / 4;
          c.moveTo(0, 0);
          c.lineTo(Math.cos(a) * s * 1.65, Math.sin(a) * s * 1.25);
        }
        c.stroke();
        c.fillStyle = "#fff9dc";
        c.beginPath();
        c.arc(0, 0, Math.max(1.3, s * 0.26), 0, 6.283);
        c.fill();
        c.restore();
      }
    }
    // Parachute predicted wind-drifted landing target & tap-puff affordance ring (canopy itself is now a real 3D WebGL2 mesh!)
    for (const a of w.air) {
      if (a.chute <= 0 || a.delay > 0) continue;
      const land = w.predictChuteLanding(a);
      const inside = w.inZone(land.x, land.z);
      const lp = P(land.x, land.z);
      const tp = P(a.x, a.z, a.y);
      const accent = inside ? COLORS[(a.id * 7) % 4].hex : "#ff7e8a";
      const altFade = Math.min(1, Math.max(0.28, 1 - a.y / 9));
      c.save();
      c.strokeStyle = accent;
      c.globalAlpha = 0.42 * altFade;
      c.lineWidth = 1.4;
      c.setLineDash([4, 6]);
      c.beginPath();
      c.moveTo(tp.x, tp.y + 8);
      c.lineTo(lp.x, lp.y);
      c.stroke();
      c.setLineDash([]);
      const rRing = Math.max(10, (FLY_R[a.kind as keyof typeof FLY_R] ?? 0.4) * ppu * (0.95 + 0.1 * Math.sin(now * 6 + a.id)));
      c.globalAlpha = 0.72 * altFade;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(lp.x, lp.y, rRing, 0, 6.283);
      c.stroke();
      // Faint pulse ring around canopy showing it is ready to be puffed
      if (a.puffCd <= 0 && a.y > 0.7) {
        const cp = P(a.x + Math.sin(a.sw) * 0.48, a.z + Math.sin(a.swz) * 0.48, a.y + 1.38);
        c.strokeStyle = `rgba(255,255,255,${0.22 + 0.12 * Math.sin(now * 5.2 + a.id)})`;
        c.lineWidth = 1.5;
        c.setLineDash([3, 6]);
        c.beginPath();
        c.arc(cp.x, cp.y, a.chute * ppu * 1.18, 0, 6.283);
        c.stroke();
        c.setLineDash([]);
        // Compact pill reading toy emoji overhead when high so players immediately plan tactical puffs
        if (a.kind !== "ball" && a.y > 1.8) {
          c.font = "600 11px 'Fredoka Variable',sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          const label = OBJECTS[a.kind].emoji;
          c.fillStyle = "rgba(5,32,40,0.58)";
          c.beginPath();
          c.arc(cp.x, cp.y - a.chute * ppu * 1.02, 11, 0, 6.283);
          c.fill();
          c.strokeStyle = accent;
          c.lineWidth = 1.3;
          c.stroke();
          c.fillStyle = "#fff";
          c.fillText(label, cp.x, cp.y - a.chute * ppu * 1.02 + 0.5);
        }
      }
      c.restore();
    }
  }
}
