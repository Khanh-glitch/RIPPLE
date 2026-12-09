// Deterministic fixed-timestep game world: bodies, rules, scoring, objects, end conditions.
// No DOM / three dependency. Rendering and audio only consume `events` and read state.
import {
  COMBO_WINDOW, DT, OBJECTS, R1, comboBonus, holeRadius, massOf, radiusOf, scoreOf, zoneSd,
  type Cond, type LevelDef, type ObjKind,
} from "./defs";
import { HX, HZ, GRID, Water } from "./water";

export const TAP_A = 0.55;
export const TAP_S = 0.3;
export const TUNE = { G: 12, GD: 90 }; // G: slope force, GD: wave-momentum (radiation pressure ~ amplitude^2, always along propagation)
const DRAG1 = 0.9, DRAG2 = 0.28; // linear + quadratic hydrodynamic drag
const VMAX = 6; // speed cap: 7*DT*2 < min contact distance => no tunnelling at the fixed tick
const MERGE_COOL = 0.2;
const SINK_T = 0.75;
const GRACE = 6;
const SETTLE_MAX = 5;

export type BodyKind = "ball" | "duck" | "sponge" | "bomb" | "fish" | "frog";
export interface Body {
  id: number; kind: BodyKind;
  x: number; z: number; vx: number; vz: number; r: number; m: number; sf: number;
  color: number; tier: number; assisted: Partial<Record<ObjKind, number>>;
  cool: number; sink: number; sinkHole: number; sinkOk: boolean; dead: boolean;
  age: number; life: number; fuse: number; hx: number; hz: number;
  hops: number; st: number; air: boolean; sx: number; sz: number; tx: number; tz: number;
}
export interface Falling { id: number; kind: ObjKind; x: number; z: number; t: number; T: number }
export interface Hole { x: number; z: number; c: number; t: number; R: number }
export interface Ev { e: string; x: number; z: number; [k: string]: any }
export interface Action { tick: number; k: "tap" | ObjKind; x: number; z: number }
export interface Stats { used: Partial<Record<ObjKind, number>>; assists: Partial<Record<ObjKind, number>>; captured: number; lost: number; wrong: number; merges: number; swaps: number; maxTier: number; maxCombo: number; spent: number; earned: number }
export interface Result { score: number; stars: boolean[]; count: number; pass: boolean; stats: Stats; coins: number; timeLeft: number }

function mk(id: number, kind: BodyKind, x: number, z: number, r: number, m: number, sf: number): Body {
  return {
    id, kind, x, z, vx: 0, vz: 0, r, m, sf, color: 0, tier: 1, assisted: {}, cool: 0, sink: 0, sinkHole: -1, sinkOk: false, dead: false,
    age: 0, life: 0, fuse: 0, hx: 0, hz: 1, hops: 0, st: 0, air: false, sx: x, sz: z, tx: x, tz: z,
  };
}

export class World {
  lv!: LevelDef;
  water!: Water;
  bodies: Body[] = [];
  falling: Falling[] = [];
  holes: Hole[] = [];
  tick = 0; time = 0; settleT = 0; graceT = 0; endT = 0; started = false;
  phase: "run" | "settle" | "end" = "run";
  score = 0; coins = 0; combo = 0; lastCap = -99;
  stats: Stats = { used: {}, assists: {}, captured: 0, lost: 0, wrong: 0, merges: 0, swaps: 0, maxTier: 0, maxCombo: 0, spent: 0, earned: 0 };
  events: Ev[] = [];
  contacts = new Set<number>();
  nextId = 1;
  sandbox = false;
  result: Result | null = null;
  actions: Action[] = [];
  adrift = 0;

  constructor(lv?: LevelDef, sandbox = false) {
    if (!lv) return;
    this.lv = lv; this.sandbox = sandbox; this.water = new Water(); this.coins = lv.budget;
    for (const b of lv.balls) this.addBall(b.x, b.z, b.c, b.t);
    this.holes = lv.holes.map((h) => ({ ...h, R: holeRadius(h.t) }));
  }

  clone(): World {
    const w = new World();
    Object.assign(w, this);
    w.water = this.water.clone();
    w.bodies = this.bodies.map((b) => ({ ...b, assisted: { ...b.assisted } }));
    w.falling = this.falling.map((f) => ({ ...f }));
    w.stats = { ...this.stats, used: { ...this.stats.used }, assists: { ...this.stats.assists } };
    w.events = []; w.actions = [];
    w.contacts = new Set(this.contacts);
    return w;
  }

  private ev(e: string, x: number, z: number, o: Record<string, any> = {}) { this.events.push({ e, x, z, ...o }); }
  get clock() { return this.tick * DT; }
  get timeLeft() { return Math.max(0, this.lv.time - this.time); }
  inZone(x: number, z: number) { return zoneSd(this.lv.zone, x, z) <= 0; }

  addBall(x: number, z: number, c: number, t: number) {
    const r = radiusOf(t);
    const b = mk(this.nextId++, "ball", x, z, r, massOf(r), Math.pow(r / R1, 0.8));
    b.color = c; b.tier = t;
    this.bodies.push(b);
    return b;
  }
  aliveBalls() { return this.bodies.filter((b) => b.kind === "ball" && !b.dead && !b.sink); }
  nearestBall(x: number, z: number) {
    let best: Body | null = null, bd = 1e9;
    for (const b of this.bodies) {
      if (b.kind !== "ball" || b.dead || b.sink) continue;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // ---------- player actions ----------
  private canAct(x: number, z: number) {
    if (this.phase !== "run" || !Number.isFinite(x) || !Number.isFinite(z)) return false;
    return this.sandbox || this.inZone(x, z);
  }
  tap(x: number, z: number) {
    if (!this.canAct(x, z)) { if (this.phase === "run") this.ev("badtap", x, z); return false; }
    this.started = true;
    this.actions.push({ tick: this.tick, k: "tap", x, z });
    this.water.bump(x, z, TAP_A, TAP_S);
    this.ev("tap", x, z);
    return true;
  }
  drop(kind: ObjKind, x: number, z: number) {
    const def = OBJECTS[kind];
    if (!this.canAct(x, z) || this.coins < def.cost || !this.lv.objects.includes(kind)) { this.ev("badtap", x, z); return false; }
    this.started = true;
    this.coins -= def.cost; this.stats.spent += def.cost;
    this.actions.push({ tick: this.tick, k: kind, x, z });
    this.falling.push({ id: this.nextId++, kind, x, z, t: 0, T: def.fall });
    this.ev("drop", x, z, { kind });
    return true;
  }
  finish() { if (this.phase === "run") { this.phase = "settle"; this.settleT = 0; this.ev("timeup", 0, 0, { early: true }); } }

  // ---------- simulation ----------
  step() {
    if (this.phase === "end") { this.water.step(); return; }
    this.tick++;
    if (this.phase === "run" && this.started && !this.sandbox) {
      this.time += DT;
      if (this.time >= this.lv.time) { this.phase = "settle"; this.settleT = 0; this.ev("timeup", 0, 0); }
    } else if (this.phase === "settle") this.settleT += DT;
    this.water.clearMask();
    this.updateFalling();
    this.updateObjects();
    this.integrate();
    this.water.step();
    this.collide();
    this.captures();
    this.cleanup();
    if (!this.sandbox) this.checkEnd();
  }

  private updateFalling() {
    for (const f of this.falling) {
      f.t += DT;
      if (f.t >= f.T) this.land(f);
    }
    this.falling = this.falling.filter((f) => f.t < f.T);
  }

  private markAssist(b: Body, kind: ObjKind) { if (b.kind === "ball") b.assisted[kind] = this.tick + 60 * 8; }

  private bonk(x: number, z: number, reach: number, speed: number, kind: ObjKind) {
    for (const b of this.bodies) {
      if (b.dead || b.sink || b.air) continue;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < b.r + reach) {
        const nx = d > 1e-4 ? (b.x - x) / d : 1, nz = d > 1e-4 ? (b.z - z) / d : 0;
        const k = (speed * (1 - 0.5 * Math.min(1, d / (b.r + reach)))) / Math.sqrt(b.sf);
        b.vx += nx * k; b.vz += nz * k;
        this.markAssist(b, kind);
        this.ev("bonk", b.x, b.z, { id: b.id });
      }
    }
  }

  private land(f: Falling) {
    const { x, z } = f;
    const w = this.water;
    this.ev("land", x, z, { kind: f.kind });
    this.stats.used[f.kind] = (this.stats.used[f.kind] || 0) + 1;
    switch (f.kind) {
      case "pebble": w.bump(x, z, 0.7, 0.22); this.bonk(x, z, 0.12, 2.8, "pebble"); break;
      case "bowling": for (const b of this.aliveBalls()) if (Math.hypot(b.x-x,b.z-z)<2.5) this.markAssist(b,"bowling"); w.bump(x, z, -0.6, 0.75); this.bonk(x, z, 0.3, 3.2, "bowling"); break;
      default: {
        const d = OBJECTS[f.kind];
        w.bump(x, z, 0.22, 0.28);
        const kind: BodyKind = f.kind === "bomb" ? "bomb" : f.kind === "duck" ? "duck" : f.kind === "sponge" ? "sponge" : f.kind === "fish" ? "fish" : "frog";
        const sf = kind === "duck" ? 1.7 : kind === "sponge" ? 1.5 : kind === "bomb" ? 0.8 : 3;
        const b = mk(f.id, kind, x, z, d.r, kind === "duck" ? 1.8 : kind === "sponge" ? 1.2 : kind === "bomb" ? 0.9 : kind === "fish" ? 4 : 2.5, sf);
        if (kind === "bomb") b.fuse = 2.0;
        if (kind === "sponge") b.life = 14;
        if (kind === "fish") {
          b.life = 2.6;
          const n = this.nearestBall(x, z);
          const dx = n ? n.x - x : -x, dz = n ? n.z - z : -z, dd = Math.hypot(dx, dz) || 1;
          b.hx = dx / dd; b.hz = dz / dd;
        }
        if (kind === "frog") { b.st = 0.25; b.hops = 0; }
        this.bodies.push(b);
        // shove balls already under the landing spot out of the way
        for (const o of this.bodies) {
          if (o === b || o.dead || o.sink) continue;
          const dd = Math.hypot(o.x - x, o.z - z);
          if (dd < o.r + b.r) { const nx = (o.x - x) / (dd || 1), nz = (o.z - z) / (dd || 1); o.vx += nx * 1.2; o.vz += nz * 1.2; }
        }
      }
    }
  }

  private updateObjects() {
    for (const b of this.bodies) {
      if (b.dead || b.kind === "ball") continue;
      b.age += DT;
      if (b.kind === "bomb") {
        b.fuse -= DT;
        if (b.fuse <= 0) {
          this.water.bump(b.x, b.z, 0.3, 0.5);
          for (const o of this.bodies) {
            if (o === b || o.dead || o.sink || o.air) continue;
            const d = Math.hypot(o.x - b.x, o.z - b.z);
            if (d < 2.8) {
              const k = (3.6 * (1 - d / 2.8)) / Math.sqrt(o.sf);
              const nx = (o.x - b.x) / (d || 1), nz = (o.z - b.z) / (d || 1);
              o.vx += nx * k; o.vz += nz * k;
              this.markAssist(o, "bomb");
            }
          }
          this.ev("explode", b.x, b.z);
          b.dead = true;
        }
      } else if (b.kind === "sponge") {
        b.life -= DT;
        this.water.absorb(b.x, b.z, 1.7, 0.1);
        for (const o of this.aliveBalls()) if (Math.hypot(o.x-b.x,o.z-b.z)<1.7) this.markAssist(o,"sponge");
        if (b.life <= 0) { b.dead = true; this.ev("vanish", b.x, b.z, { kind: "sponge" }); }
      } else if (b.kind === "fish") {
        b.life -= DT;
        b.vx = b.hx * 2.0; b.vz = b.hz * 2.0;
        if (b.life <= 0) { b.dead = true; this.ev("vanish", b.x, b.z, { kind: "fish" }); }
      } else if (b.kind === "frog") {
        if (b.air) {
          b.st += DT;
          const p = Math.min(1, b.st / 0.5);
          b.x = b.sx + (b.tx - b.sx) * p; b.z = b.sz + (b.tz - b.sz) * p;
          if (p >= 1) {
            b.air = false; b.st = 0.4; b.hops++;
            this.water.bump(b.x, b.z, 0.42, 0.3);
            for (const o of this.aliveBalls()) if (Math.hypot(o.x-b.x,o.z-b.z)<1.6) this.markAssist(o,"frog");
            this.ev("hop", b.x, b.z, { id: b.id, n: b.hops });
          }
        } else {
          b.st -= DT;
          if (b.st <= 0) {
            if (b.hops >= 3) { b.dead = true; this.ev("vanish", b.x, b.z, { kind: "frog" }); continue; }
            const n = this.nearestBall(b.x, b.z);
            let step = 0, dx = 0, dz = 1;
            if (n) {
              const d = Math.hypot(n.x - b.x, n.z - b.z) || 1;
              dx = (n.x - b.x) / d; dz = (n.z - b.z) / d;
              step = Math.min(1.8, Math.max(0, d - (n.r + b.r + 0.16)));
            }
            b.air = true; b.st = 0; b.sx = b.x; b.sz = b.z; b.tx = b.x + dx * step; b.tz = b.z + dz * step; b.hx = dx; b.hz = dz;
            this.ev("jump", b.x, b.z, { id: b.id });
          }
        }
      }
    }
  }

  private integrate() {
    const w = this.water;
    const mods = this.lv.mods;
    for (const b of this.bodies) {
      if (b.dead) continue;
      if (b.cool > 0) b.cool -= DT;
      if (b.sink > 0) {
        b.sink += DT / SINK_T;
        const h = this.holes[b.sinkHole];
        const k = 1 - Math.pow(0.001, DT);
        b.x += (h.x - b.x) * k; b.z += (h.z - b.z) * k;
        b.vx = b.vz = 0;
        continue;
      }
      if (b.air) continue;
      if (b.kind !== "fish" && b.kind !== "frog") {
        const r = b.r * 0.6;
        const smp = (a: Float32Array) => a === null ? 0 : w.sample(a, b.x, b.z) * 0.4 + (w.sample(a, b.x + r, b.z) + w.sample(a, b.x - r, b.z) + w.sample(a, b.x, b.z + r) + w.sample(a, b.x, b.z - r)) * 0.15;
        const gx = smp(w.gx), gz = smp(w.gz), vh = smp(w.v) * 60;
        const lim = (a: number) => 30 * Math.tanh(a / 30); // soft acceleration cap: near-field taps stay readable
        const kx = lim(TUNE.G * gx + TUNE.GD * vh * gx), kz = lim(TUNE.G * gz + TUNE.GD * vh * gz);
        b.vx -= (kx * DT) / b.sf;
        b.vz -= (kz * DT) / b.sf;
        if (mods) for (const m of mods) { b.vx += m.x * DT / b.sf; b.vz += m.z * DT / b.sf; }
        if (b.kind === "ball") {
          // hole rim: gentle local slope toward the centre, only for balls that fit (no pull from afar)
          for (const h of this.holes) {
            if (b.tier > h.t) continue;
            const dx = h.x - b.x, dz = h.z - b.z, d = Math.hypot(dx, dz);
            if (d < h.R && d > 1e-4) { const k = 2.2 * (1 - d / h.R); b.vx += (dx / d) * k * DT * 6; b.vz += (dz / d) * k * DT * 6; }
          }
        }
        const sp = Math.hypot(b.vx, b.vz);
        const f = Math.exp(-((DRAG1 + DRAG2 * sp) / Math.sqrt(Math.max(0.6, b.r / R1))) * DT);
        b.vx *= f; b.vz *= f;
        if (sp > VMAX) { b.vx *= VMAX / sp; b.vz *= VMAX / sp; }
      }
      if (b.kind !== "frog") { b.x += b.vx * DT; b.z += b.vz * DT; }
      // two-way coupling: a moving body shoves water ahead and leaves a trough behind (also brakes it via the slope)
      const sp = Math.hypot(b.vx, b.vz);
      if (sp > 0.4 && !(b.kind === "sponge")) {
        const ux = b.vx / sp, uz = b.vz / sp, a = 0.0055 * Math.min(sp, 4) * b.r;
        w.bump(b.x + ux * b.r * 0.7, b.z + uz * b.r * 0.7, a, 0.28);
        w.bump(b.x - ux * b.r * 0.7, b.z - uz * b.r * 0.7, -a, 0.28);
      }
    }
  }

  private collide() {
    const bs = this.bodies;
    const spawn: Body[] = [];
    // static hole rims for oversized balls
    for (const b of bs) {
      if (b.dead || b.sink || b.kind !== "ball") continue;
      for (const h of this.holes) {
        if (b.tier <= h.t) continue;
        const dx = b.x - h.x, dz = b.z - h.z, d = Math.hypot(dx, dz), rs = b.r + h.R * 0.95;
        if (d < rs) {
          const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0;
          b.x = h.x + nx * rs; b.z = h.z + nz * rs;
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) { b.vx -= 1.45 * vn * nx; b.vz -= 1.45 * vn * nz; if (vn < -0.8) this.ev("ring", b.x, b.z, { s: -vn }); }
        }
      }
    }
    for (let i = 0; i < bs.length; i++) {
      const a = bs[i];
      if (a.dead || a.sink || a.air) continue;
      for (let j = i + 1; j < bs.length; j++) {
        const b = bs[j];
        if (b.dead || b.sink || b.air || a.dead) continue;
        const key = a.id * 16384 + b.id;
        const dx = b.x - a.x, dz = b.z - a.z, rs = a.r + b.r, d2 = dx * dx + dz * dz;
        if (d2 > (rs + 0.07) * (rs + 0.07)) { this.contacts.delete(key); continue; }
        const touch = d2 < (rs + 0.012) * (rs + 0.012);
        let register = true;
        if (touch && !this.contacts.has(key) && a.kind === "ball" && b.kind === "ball") {
          if (a.color === b.color && a.tier === b.tier) {
            if (a.cool <= 0 && b.cool <= 0) { this.merge(a, b, spawn); continue; }
            register = false; // cooling down: re-trigger later, still physically collide
          } else if (a.color !== b.color) {
            const c = a.color; a.color = b.color; b.color = c;
            this.stats.swaps++;
            this.ev("swap", (a.x + b.x) / 2, (a.z + b.z) / 2, { a: a.id, b: b.id, ca: a.color, cb: b.color });
            this.water.bump((a.x + b.x) / 2, (a.z + b.z) / 2, 0.1, 0.3);
          }
        }
        if (d2 >= rs * rs) { if (touch && register) this.contacts.add(key); continue; }
        const d = Math.sqrt(d2) || 1e-6;
        const nx = d > 1e-5 ? dx / d : 1, nz = d > 1e-5 ? dz / d : 0;
        const ia = 1 / a.m, ib = 1 / b.m, pen = rs - d, isum = ia + ib;
        a.x -= nx * pen * (ia / isum) * 0.85; a.z -= nz * pen * (ia / isum) * 0.85;
        b.x += nx * pen * (ib / isum) * 0.85; b.z += nz * pen * (ib / isum) * 0.85;
        const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (vn < 0) {
          if (a.kind === "ball" && b.kind !== "ball") this.markAssist(a,b.kind);
          if (b.kind === "ball" && a.kind !== "ball") this.markAssist(b,a.kind);
          const j2 = (-(1 + 0.55) * vn) / isum;
          a.vx -= j2 * ia * nx; a.vz -= j2 * ia * nz;
          b.vx += j2 * ib * nx; b.vz += j2 * ib * nz;
          if (vn < -0.7 && !this.contacts.has(key)) {
            this.ev("hit", (a.x + b.x) / 2, (a.z + b.z) / 2, { s: -vn, a: a.id, b: b.id, ka: a.kind, kb: b.kind });
            this.water.bump((a.x + b.x) / 2, (a.z + b.z) / 2, 0.035 * Math.min(-vn, 4), 0.25);
          }
        }
        if (register) this.contacts.add(key);
      }
    }
    for (const s of spawn) bs.push(s);
  }

  private merge(a: Body, b: Body, spawn: Body[]) {
    a.dead = b.dead = true;
    const nt = a.tier + 1, m = a.m + b.m;
    const x = (a.x * a.m + b.x * b.m) / m, z = (a.z * a.m + b.z * b.m) / m;
    const r = radiusOf(nt);
    const n = mk(this.nextId++, "ball", x, z, r, massOf(r), Math.pow(r / R1, 0.8));
    n.color = a.color; n.tier = nt; n.cool = MERGE_COOL;
    for (const k of Object.keys(OBJECTS) as ObjKind[]) { const expiry = Math.max(a.assisted[k] || 0,b.assisted[k] || 0); if (expiry) n.assisted[k] = expiry; }
    n.vx = ((a.vx * a.m + b.vx * b.m) / m) * 0.85; n.vz = ((a.vz * a.m + b.vz * b.m) / m) * 0.85;
    spawn.push(n);
    this.stats.merges++;
    this.water.bump(x, z, 0.16 + 0.05 * nt, 0.36);
    this.ev("merge", x, z, { tier: nt, color: n.color, id: n.id, a: a.id, b: b.id });
  }

  private captures() {
    for (const b of this.bodies) {
      if (b.dead || b.sink || b.kind !== "ball") continue;
      for (let hi = 0; hi < this.holes.length; hi++) {
        const h = this.holes[hi];
        if (b.tier > h.t) continue;
        if (Math.hypot(b.x - h.x, b.z - h.z) >= h.R * 0.8) continue;
        b.sink = 1e-4; b.sinkHole = hi;
        this.water.bump(h.x, h.z, -0.14, 0.4);
        if (b.color === h.c) {
          const base = scoreOf(b.tier);
          this.combo = this.clock - this.lastCap <= COMBO_WINDOW ? this.combo + 1 : 1;
          this.lastCap = this.clock;
          const bonus = comboBonus(base, this.combo);
          this.score += base + bonus;
          this.coins += b.tier; this.stats.earned += b.tier;
          this.stats.captured++;
          for (const k of Object.keys(b.assisted) as ObjKind[]) if ((b.assisted[k] || 0) >= this.tick) this.stats.assists[k] = (this.stats.assists[k] || 0) + 1;
          this.stats.maxTier = Math.max(this.stats.maxTier, b.tier);
          this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
          b.sinkOk = true;
          this.ev("capture", h.x, h.z, { ok: true, color: b.color, tier: b.tier, pts: base + bonus, bonus, combo: this.combo, id: b.id, coins: b.tier });
        } else {
          this.stats.lost++; this.stats.wrong++;
          this.ev("capture", h.x, h.z, { ok: false, color: b.color, tier: b.tier, pts: 0, combo: this.combo, id: b.id });
        }
        break;
      }
    }
  }

  private cleanup() {
    for (const b of this.bodies) {
      if (b.dead) continue;
      if (b.sink >= 1) { b.dead = true; continue; }
      if (b.kind === "ball" && !b.sink && (Math.abs(b.x) > HX + 0.4 || Math.abs(b.z - GRID.cz) > HZ + 0.4)) {
        b.dead = true; this.stats.lost++;
        this.ev("drift", b.x, b.z, { id: b.id });
      }
    }
    this.bodies = this.bodies.filter((b) => !b.dead || b.kind === "ball" && false);
    if (this.combo > 0 && this.clock - this.lastCap > COMBO_WINDOW) { this.combo = 0; this.ev("combo0", 0, 0); }
  }

  private busy() {
    if (this.falling.length) return true;
    for (const b of this.bodies) {
      if (b.dead) continue;
      if (b.kind === "bomb" || b.kind === "fish" || b.kind === "frog") return true;
      if (b.kind === "ball" && (b.sink || b.cool > 0)) return true;
    }
    return false;
  }

  private checkEnd() {
    if (this.phase === "end") return;
    const alive = this.aliveBalls();
    const busy = this.busy();
    if (this.phase === "settle") {
      const moving = alive.some((b) => Math.hypot(b.vx, b.vz) > 0.3 && this.inZone(b.x, b.z));
      if (this.settleT >= SETTLE_MAX || (!busy && !moving)) this.end();
      return;
    }
    if (!this.started) return;
    if (alive.length === 0 && !busy) { this.endT += DT; if (this.endT > 0.9) this.end(); return; }
    this.endT = 0;
    const inside = alive.some((b) => zoneSd(this.lv.zone, b.x, b.z) <= 0.1);
    if (alive.length > 0 && !inside) {
      this.graceT += DT;
      this.adrift = Math.max(0, GRACE - this.graceT);
      if (this.graceT > GRACE && !busy) this.end();
    } else { this.graceT = 0; this.adrift = 0; }
  }

  evalCond(c: Cond): boolean {
    const s = this.stats;
    switch (c.k) {
      case "score": return this.score >= c.v;
      case "tier": return s.maxTier >= c.v;
      case "combo": return s.maxCombo >= c.v;
      case "noloss": return s.lost === 0 && (this.phase !== "end" || this.aliveBalls().length === 0);
      case "budget": return this.coins >= c.v;
      case "merges": return s.merges >= c.v;
      case "swaps": return s.swaps >= c.v;
      case "time": return this.lv.time - this.time >= c.v;
      case "clear": return this.aliveBalls().length === 0;
      case "object": return (s.used[c.kind] || 0) >= c.v;
      case "assist": return (s.assists[c.kind] || 0) >= c.v;
    }
  }

  private end() {
    this.phase = "end";
    const st = this.lv.stars.map((cs) => cs.every((c) => this.evalCond(c)));
    st[0] = st[0] && this.score >= this.lv.minScore;
    st[1] = st[0] && st[1]; st[2] = st[1] && st[2];
    const pass = st[0];
    this.result = { score: this.score, stars: st, count: pass ? st.filter(Boolean).length : 0, pass, stats: { ...this.stats, used: { ...this.stats.used }, assists: { ...this.stats.assists } }, coins: this.coins, timeLeft: this.timeLeft };
    this.ev("end", 0, 0, { pass });
  }

  /** Advance by wall-clock seconds using fixed ticks (frame-rate independent). Returns ticks run. */
  private acc = 0;
  advance(dt: number, pre?: () => void) {
    this.acc += Math.min(dt, 0.1);
    let n = 0;
    while (this.acc >= DT && n < 6) { pre?.(); this.step(); this.acc -= DT; n++; }
    return n;
  }
}
