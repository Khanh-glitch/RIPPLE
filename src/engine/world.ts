// RIPPLE world v3 — deterministic fixed-step simulation.
// Every object is a real 3D body: it is released from a hand at height, flies ballistically (gravity + drag + inherited
// throw velocity), hits the heightfield with an impact whose energy digs a crater, throws a rim wave and a delayed
// Worthington jet, then floats on a buoyancy spring that is coupled back into the water.
import {
  BUOY_RADIUS,
  buoyPoints,
  COMBO_WINDOW,
  DT,
  OBJECTS,
  TOOL_RULES,
  R1,
  comboBonus,
  holeRadius,
  massOf,
  radiusOf,
  scoreOf,
  zoneSd,
  SAIL,
  WIND_RULES,
  sailOfBall,
  type Cond,
  type LevelDef,
  type ObjKind,
} from "./defs";
import { HX, HZ, GRID, Water } from "./water";
import { SHELTER, Wind, type Obstacle, type WindInfo } from "./wind";

export type AssistKind = ObjKind | "wind";
export type AirFn = (x: number, y: number, z: number) => { x: number; z: number };

export const TAP_A = 0.55;
export const TAP_S = 0.3;
export const TUNE = { G: 12, GD: 90 };
export const GRAV = 30; // world units / s² (1 unit ≈ 10 cm, scaled up for game feel)
export const HAND_Y = 3.2; // default release height of a held toy
export const THROW_MAX = 2.6; // max horizontal speed inherited from the hand
const DRAG1 = 0.9,
  DRAG2 = 0.28;
const VMAX = 6;
const MERGE_COOL = 0.2;
const SINK_T = 0.85;
const GRACE = 6;
const SETTLE_MAX = 5;

// Per-kind flight / flotation properties.
export const PHYS: Record<ObjKind | "ball", { mass: number; air: number; splash: number; width: number; buoy: number; damp: number }> = {
  pebble: { mass: 3.2, air: 0.08, splash: 0.3, width: 0.24, buoy: 0, damp: 0 },
  bowling: { mass: 12, air: 0.04, splash: 0.95, width: 0.8, buoy: 0, damp: 0 },
  duck: { mass: 0.8, air: 0.75, splash: 0.2, width: 0.34, buoy: 70, damp: 4.2 },
  sponge: { mass: 1.2, air: 0.5, splash: 0.22, width: 0.36, buoy: 55, damp: 6.5 },
  bomb: { mass: 0.7, air: 1.5, splash: 0.2, width: 0.28, buoy: 85, damp: 3.4 },
  fish: { mass: 1.1, air: 0.35, splash: 0.2, width: 0.28, buoy: 75, damp: 4 },
  frog: { mass: 0.9, air: 0.35, splash: 0.2, width: 0.28, buoy: 75, damp: 4 },
  vane: { mass: 1.9, air: 0.28, splash: 0.28, width: 0.44, buoy: 62, damp: 5.8 },
  sail: { mass: 1.4, air: 0.52, splash: 0.24, width: 0.36, buoy: 68, damp: 4.5 },
  drogue: { mass: 2.0, air: 0.16, splash: 0.26, width: 0.3, buoy: 74, damp: 5.2 },
  ball: { mass: 1, air: 0.25, splash: 0.16, width: 0.3, buoy: 80, damp: 3.2 },
};

export type BodyKind = "ball" | "duck" | "sponge" | "bomb" | "fish" | "frog" | "vane" | "sail" | "drogue";
export interface Body {
  id: number;
  kind: BodyKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  m: number;
  sf: number;
  color: number;
  tier: number;
  assisted: Partial<Record<AssistKind, number>>;
  shelterT: number; // seconds spent in a wind shadow (decays slowly)
  gift: boolean;
  cool: number;
  sink: number;
  sinkHole: number;
  sinkOk: boolean;
  sa: number; // spiral start angle
  sr: number; // spiral start radius
  dead: boolean;
  age: number;
  life: number;
  fuse: number;
  hx: number;
  hz: number;
  anchored: boolean;
  stored: number;
  release: number;
  goalX: number;
  goalZ: number;
  targetId: number;
  hops: number;
  st: number;
  air: boolean; // frog mid-hop
  sx: number;
  sz: number;
  tx: number;
  tz: number;
  // vertical float state (relative to the local water surface)
  y: number;
  vy: number;
  yaw: number;
  wy: number;
  hurt: number; // impact flash timer (visual)
  // wind-powered toy states (Chapter 02+)
  boom: number; // sailboat boom angle relative to hull centerline
  heel: number; // sailboat roll heel from lateral sail force
  drive: number; // normalized aerodynamic drive (sail), flex (vane), or tether tension (drogue)
  luff: number; // 0..1 sail luffing state when pointed into headwind
  links: number[]; // tethered ball IDs for drift anchor (drogue)
  chuteX: number; // trailing submerged sea-anchor world x
  chuteZ: number; // trailing submerged sea-anchor world z
}
export type TerrainBody = { kind: "rock" | "isle" | "reeds"; x: number; z: number; r: number; seed?: number };
/** Buoyant weathered driftwood timber driven by differential wind torque, waves and loose bottom mooring. */
export interface DriftLog {
  id: number;
  x: number;
  z: number;
  mx: number;
  mz: number;
  vx: number;
  vz: number;
  angle: number;
  wy: number;
  r: number;
  len: number;
  slack: number;
  seed: number;
}
export interface ToolField {
  kind: "bowling";
  x: number;
  z: number;
  age: number;
  burst: boolean;
}
/** Anything in flight: toys thrown by the player and level balls dropping in. */
export interface Air {
  id: number;
  kind: ObjKind | "ball";
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  wy: number;
  t: number;
  delay: number;
  color: number;
  tier: number;
  r: number;
  intro: boolean;
  chute: number; // >0: hanging under a parachute of this canopy radius
  sw: number; // canopy sway X angle (simulated deterministically)
  sv: number;
  swz: number; // canopy sway Z angle
  svz: number;
  puffCd: number;
  gift: boolean;
}
export interface Hole {
  x: number;
  z: number;
  c: number;
  t: number;
  R: number;
}
export interface Ev {
  e: string;
  x: number;
  z: number;
  [k: string]: any;
}
export interface Stats {
  used: Partial<Record<ObjKind, number>>;
  assists: Partial<Record<AssistKind, number>>;
  captured: number;
  lee: number;
  gifts: number;
  puffs: number;
  lost: number;
  wrong: number;
  merges: number;
  swaps: number;
  maxTier: number;
  maxCombo: number;
  spent: number;
  earned: number;
}
export interface Result {
  score: number;
  stars: boolean[];
  count: number;
  pass: boolean;
  stats: Stats;
  coins: number;
  timeLeft: number;
}
export interface DropOpts {
  y?: number;
  vx?: number;
  vz?: number;
  yaw?: number;
  wy?: number;
}

function mk(id: number, kind: BodyKind, x: number, z: number, r: number, m: number, sf: number): Body {
  return {
    id, kind, x, z, vx: 0, vz: 0, r, m, sf, color: 0, tier: 1, assisted: {}, shelterT: 0, gift: false, cool: 0, sink: 0, sinkHole: -1, sinkOk: false,
    sa: 0, sr: 0, dead: false, age: 0, life: 0, fuse: 0, hx: 0, hz: 1, anchored: true, stored: 0, release: 0, goalX: x,
    goalZ: z, targetId: 0, hops: 0, st: 0, air: false, sx: x, sz: z, tx: x, tz: z, y: 0, vy: 0, yaw: 0, wy: 0, hurt: 0,
    boom: 0.45, heel: 0, drive: 0, luff: 0, links: [], chuteX: x, chuteZ: z,
  };
}

/** Apparent-wind sailboat polar efficiency (0 = dead headwind / in irons, peak ~1.28 on a beam reach). */
export function sailPolar(beta: number) {
  const a = Math.abs(beta);
  if (a < 0.44) return 0;
  if (a < 0.78) {
    const t = (a - 0.44) / 0.34;
    return t * t * (3 - 2 * t) * 0.78;
  }
  if (a < 1.66) {
    const t = (a - 0.78) / 0.88;
    return 0.78 + Math.sin(t * Math.PI * 0.5) * 0.52;
  }
  const t = Math.min(1, (a - 1.66) / (Math.PI - 1.66));
  return 1.3 - t * t * 0.42;
}

/** Ballistic prediction shared by the UI reticle and the simulation (so the preview is exact). */
export function predictLanding(kind: ObjKind | "ball", x: number, y: number, z: number, vx: number, vz: number, wind?: AirFn) {
  const k = PHYS[kind].air;
  let vy = 0,
    t = 0;
  for (let i = 0; i < 240 && y > 0; i++) {
    vy += -GRAV * DT - k * vy * DT;
    if (wind) {
      const u = wind(x, y, z);
      vx += k * WIND_RULES.airRate * (u.x - vx) * DT;
      vz += k * WIND_RULES.airRate * (u.z - vz) * DT;
    }
    vx -= k * 0.35 * vx * DT;
    vz -= k * 0.35 * vz * DT;
    x += vx * DT;
    z += vz * DT;
    y += vy * DT;
    t += DT;
  }
  return { x, z, t, speed: -vy };
}

/** Sample points along the exact wind-bent ballistic curve for held-toy throw anticipation. */
export function predictArc(kind: ObjKind | "ball", x: number, y: number, z: number, vx: number, vz: number, wind?: AirFn) {
  const k = PHYS[kind].air;
  let vy = 0;
  const pts: { x: number; y: number; z: number }[] = [{ x, y, z }];
  for (let i = 0; i < 240 && y > 0; i++) {
    vy += -GRAV * DT - k * vy * DT;
    if (wind) {
      const u = wind(x, y, z);
      vx += k * WIND_RULES.airRate * (u.x - vx) * DT;
      vz += k * WIND_RULES.airRate * (u.z - vz) * DT;
    }
    vx -= k * 0.35 * vx * DT;
    vz -= k * 0.35 * vz * DT;
    x += vx * DT;
    z += vz * DT;
    y += vy * DT;
    if (i % 3 === 2 || y <= 0) pts.push({ x, y: Math.max(0, y), z });
  }
  return pts;
}

export class World {
  lv!: LevelDef;
  water!: Water;
  bodies: Body[] = [];
  buoys: { x: number; z: number }[] = [];
  air: Air[] = [];
  fields: ToolField[] = [];
  jets: { t: number; x: number; z: number; amp: number; r: number; e: number }[] = [];
  holes: Hole[] = [];
  tick = 0;
  time = 0;
  settleT = 0;
  graceT = 0;
  endT = 0;
  started = false;
  phase: "run" | "settle" | "end" = "run";
  score = 0;
  coins = 0;
  combo = 0;
  lastCap = -99;
  stats: Stats = {
    used: {}, assists: {}, captured: 0, lee: 0, gifts: 0, puffs: 0, lost: 0, wrong: 0, merges: 0, swaps: 0, maxTier: 0, maxCombo: 0, spent: 0, earned: 0,
  };
  events: Ev[] = [];
  contacts = new Set<number>();
  nextId = 1;
  sandbox = false;
  result: Result | null = null;
  adrift = 0;
  private acc = 0;
  // ---- Chapter 02: the living air (null on every level without wind or terrain) ----
  wind: Wind | null = null;
  windFade = 1;
  /** Wave forcing cadence in ticks (2 normally, 4 when the device cannot hold 60 fps). */
  windEvery = 2;
  windFn: AirFn | undefined;
  terrain: TerrainBody[] = [];
  logs: DriftLog[] = [];
  private tetheredSet = new Set<number>();
  private hasVane = false;
  seed = 1;
  private rand: () => number = Math.random;
  private giftPlan: { t: number; kind: ObjKind; x: number; z: number }[] = [];
  private giftIdx = 0;
  private uTmp = { x: 0, z: 0 };
  private leeTick = 0;

  constructor(lv?: LevelDef, sandbox = false, intro = true, seedIn?: number) {
    if (!lv) return;
    const seed = seedIn ?? (lv.wind || lv.terrain || lv.gifts ? (Math.random() * 1e9) | 0 : 1);
    this.buoys = buoyPoints(lv.zone, lv.gaps);
    this.lv = lv;
    this.sandbox = sandbox;
    this.water = new Water();
    this.seed = seed;
    if (lv.wind || lv.terrain || lv.gifts) {
      let a = seed >>> 0;
      this.rand = () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      this.terrain = (lv.terrain ?? [])
        .filter((t): t is TerrainBody => t.kind !== "driftwood")
        .map((t) => ({ kind: t.kind, x: t.x, z: t.z, r: t.r, seed: t.seed }));
      this.logs = (lv.terrain ?? [])
        .filter((t) => t.kind === "driftwood")
        .map((t, i) => ({
          id: 900 + i,
          x: t.x,
          z: t.z,
          mx: t.x,
          mz: t.z,
          vx: 0,
          vz: 0,
          angle: t.angle ?? 0.3,
          wy: 0,
          r: t.r || 0.27,
          len: t.len ?? 1.25,
          slack: t.slack ?? 1.35,
          seed: t.seed ?? i + 1,
        }));
      if (this.terrain.length) this.water.setTerrain(this.terrain);
      this.wind = new Wind({ wind: lv.wind ?? { dir: 0, keys: [[0, 0]] }, terrain: lv.terrain, zone: lv.zone }, seed);
      const wd = this.wind,
        tmp = { x: 0, z: 0 };
      this.windFn = (x, y, z) => wd.air(x, y, z, tmp);
      if (lv.gifts) this.planGifts(lv);
    }
    this.coins = lv.budget;
    this.holes = lv.holes.map((h) => ({ ...h, R: holeRadius(h.t) }));
    // Balls are not simply "there": they fall in one after another from above the pond.
    lv.balls.forEach((b, i) => {
      if (!intro) return void this.addBall(b.x, b.z, b.c, b.t);
      const h = 2.2 + ((i * 37) % 5) * 0.35;
      this.air.push({
        id: this.nextId++, kind: "ball", x: b.x, y: h, z: b.z, vx: 0, vy: 0, vz: 0, yaw: i * 1.7, wy: (i % 2 ? 1 : -1) * 2.5,
        t: 0, delay: 0.25 + i * 0.16, color: b.c, tier: b.t, r: radiusOf(b.t), intro: true, chute: 0, sw: 0, sv: 0, swz: 0, svz: 0, puffCd: 0, gift: false,
      });
    });
  }

  private planGifts(lv: LevelDef) {
    const g = lv.gifts!;
    const kinds = g.kinds.slice();
    if (!g.ordered) {
      for (let i = kinds.length - 1; i > 0; i--) {
        const j = Math.floor(this.rand() * (i + 1));
        [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
      }
    }
    let t = g.from;
    for (const kind of kinds) {
      this.giftPlan.push({ t, kind, x: g.x[0] + this.rand() * (g.x[1] - g.x[0]), z: g.z[0] + this.rand() * (g.z[1] - g.z[0]) });
      t += g.every[0] + this.rand() * (g.every[1] - g.every[0]);
    }
  }
  windInfo(): WindInfo | null {
    return this.wind && this.lv.wind ? this.wind.info(this.time) : null;
  }
  /** The next parachute still to come (seconds), for the HUD. */
  giftsLeft() {
    return this.giftPlan.length - this.giftIdx;
  }
  private updateWind() {
    const wd = this.wind;
    if (!wd) return;
    const clear = this.started && this.aliveBalls().length === 0 && !this.air.some((a) => a.kind === "ball");
    const target = clear || this.phase === "end" ? 0 : 1;
    this.windFade += (target - this.windFade) * (1 - Math.exp(-DT / (target ? 0.25 : this.lv.finale ? 1.1 : 0.7)));
    const dyn: Obstacle[] = [];
    this.hasVane = false;
    for (const b of this.bodies) {
      if (b.dead || b.sink) continue;
      if (b.kind === "duck" || b.kind === "sponge") dyn.push({ x: b.x, z: b.z, r: b.r * 0.9, s: 0.42, len: 3.6 });
      else if (b.kind === "vane") {
        this.hasVane = true;
        dyn.push({
          x: b.x,
          z: b.z,
          r: TOOL_RULES.vane.thickness,
          s: TOOL_RULES.vane.shelter,
          len: TOOL_RULES.vane.wakeLen,
          hw: TOOL_RULES.vane.halfWidth,
          nx: b.hx,
          nz: b.hz,
          deflect: TOOL_RULES.vane.deflect,
        });
      }
    }
    for (const l of this.logs) {
      dyn.push({
        x: l.x,
        z: l.z,
        r: l.r,
        s: SHELTER.driftwood.s,
        len: SHELTER.driftwood.len,
        hw: l.len,
        nx: -Math.sin(l.angle),
        nz: Math.cos(l.angle),
      });
    }
    wd.update(this.time, this.tick * DT, this.windFade, dyn);
    for (const g of wd.spawned.splice(0)) this.ev("gust", 0, 0, { amp: g.amp, d: g.d, width: g.width });
  }
  private updateGifts() {
    const plan = this.giftPlan;
    const clock = this.tick * DT;
    while (this.giftIdx < plan.length && plan[this.giftIdx].t <= clock) {
      const g = plan[this.giftIdx++];
      this.started = true;
      const y = this.lv.gifts?.altitude ?? 6.6;
      this.air.push({
        id: this.nextId++, kind: g.kind, x: g.x, y, z: g.z, vx: 0, vy: -0.6, vz: 0, yaw: this.rand() * 6, wy: (this.rand() - 0.5) * 1.6,
        t: 0, delay: 0, color: 0, tier: 1, r: OBJECTS[g.kind].r || 0.3, intro: false, chute: 0.84, sw: 0, sv: 0, swz: 0, svz: 0, puffCd: 0, gift: true,
      });
      this.ev("gift", g.x, g.z, { kind: g.kind, id: this.nextId - 1, y });
    }
  }
  pickChute(x: number, z: number) {
    let best: Air | null = null,
      bd = 1.25;
    for (const a of this.air) {
      if (a.chute <= 0 || a.delay > 0 || this.phase !== "run") continue;
      const d = Math.hypot(x - a.x, z - (a.z - 0.38 * (a.y + 1.0)));
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    return best;
  }
  /** Blow a parachute away from the tapped point. Free, rate-limited, and the only way to steer a gift. */
  puff(a: Air, x: number, z: number) {
    if (a.puffCd > 0) return false;
    const cx = a.x,
      cz = a.z - 0.38 * (a.y + 1.0);
    let dx = cx - x,
      dz = cz - z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    a.vx += dx * 2.1;
    a.vz += dz * 2.1;
    const s = Math.hypot(a.vx, a.vz);
    if (s > 3.4) {
      a.vx *= 3.4 / s;
      a.vz *= 3.4 / s;
    }
    a.puffCd = 0.28;
    a.sv += dx * 2.4;
    a.svz += dz * 2.0;
    this.started = true;
    this.stats.puffs++;
    this.ev("puff", a.x, a.z, { id: a.id, y: a.y, dx, dz });
    return true;
  }
  /** Estimate where a descending parachute will touch down under current local wind. */
  predictChuteLanding(a: Air) {
    if (!this.wind) return { x: a.x, z: a.z };
    const tLeft = Math.max(0, a.y / Math.max(0.55, WIND_RULES.chuteFall));
    const u = this.wind.air(a.x, a.y * 0.5, a.z, this.uTmp);
    const tx = u.x * WIND_RULES.chuteWind,
      tz = u.z * WIND_RULES.chuteWind;
    const blend = Math.min(1, tLeft * 0.35);
    return {
      x: a.x + (a.vx * (1 - blend) + tx * blend) * tLeft,
      z: a.z + (a.vz * (1 - blend) + tz * blend) * tLeft,
    };
  }
  private windPush(b: Body) {
    const u = this.wind!.at(b.x, b.z, this.uTmp);
    let sail = b.kind === "ball" ? sailOfBall(b.tier) : SAIL[b.kind as ObjKind];
    if (b.kind === "ball" && this.tetheredSet.has(b.id)) sail *= 1 - TOOL_RULES.drogue.windCut;
    const rx = u.x - b.vx * 0.4,
      rz = u.z - b.vz * 0.4;
    const k = WIND_RULES.drag * sail * Math.hypot(rx, rz) * DT;
    b.vx += rx * k;
    b.vz += rz * k;
    if (b.kind === "ball" && k > 0.0022) this.markAssist(b, "wind");
  }
  private ev(e: string, x: number, z: number, o: Record<string, any> = {}) {
    this.events.push({ e, x, z, ...o });
  }
  get clock() {
    return this.tick * DT;
  }
  get timeLeft() {
    return Math.max(0, this.lv.time - this.time);
  }
  inZone(x: number, z: number) {
    return zoneSd(this.lv.zone, x, z) <= 0;
  }

  addBall(x: number, z: number, c: number, t: number) {
    const r = radiusOf(t);
    const b = mk(this.nextId++, "ball", x, z, r, massOf(r), Math.pow(r / R1, 0.8));
    b.color = c;
    b.tier = t;
    this.bodies.push(b);
    return b;
  }
  aliveBalls() {
    return this.bodies.filter((b) => b.kind === "ball" && !b.dead && !b.sink);
  }
  nearestBall(x: number, z: number) {
    let best: Body | null = null,
      bd = 1e9;
    for (const b of this.bodies) {
      if (b.kind !== "ball" || b.dead || b.sink) continue;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }

  // ---------- player actions ----------
  canDrop(x: number, z: number) {
    return (
      this.phase === "run" &&
      Number.isFinite(x) &&
      Number.isFinite(z) &&
      Math.abs(x - GRID.cx) <= HX - 0.2 &&
      Math.abs(z - GRID.cz) <= HZ - 0.2 &&
      !this.inTerrain(x, z)
    );
  }
  private inTerrain(x: number, z: number) {
    for (const t of this.terrain) if (Math.hypot(x - t.x, z - t.z) < t.r) return true;
    return false;
  }
  tap(x: number, z: number) {
    if (!this.canDrop(x, z)) {
      if (this.phase === "run") this.ev("badtap", x, z);
      return false;
    }
    this.started = true;
    this.water.bump(x, z, TAP_A, TAP_S);
    this.water.addFoam(x, z, 0.2, 0.25);
    this.ev("tap", x, z);
    return true;
  }
  precisionTarget(x: number, z: number) {
    return (
      this.aliveBalls()
        .filter((b) => Math.hypot(b.x - x, b.z - z) < b.r + TOOL_RULES.pebble.reach)
        .sort(
          (a, b) =>
            Math.hypot(a.x - x, a.z - z) / (a.r + TOOL_RULES.pebble.reach) -
              Math.hypot(b.x - x, b.z - z) / (b.r + TOOL_RULES.pebble.reach) || a.id - b.id,
        )[0] || null
    );
  }
  planTool(kind: ObjKind, x: number, z: number) {
    const n = kind === "pebble" ? this.precisionTarget(x, z) : this.nearestBall(x, z),
      dx = n ? n.x - x : 1,
      dz = n ? n.z - z : 0,
      d = Math.hypot(dx, dz);
    const hx = d > 0.001 ? dx / d : 1,
      hz = d > 0.001 ? dz / d : 0;
    const target = kind === "pebble" && n && d > n.r + TOOL_RULES.pebble.reach ? null : n;
    return { hx, hz, targetId: target?.id || 0, goalX: (n?.x ?? x) + hx * 1.2, goalZ: (n?.z ?? z) + hz * 1.2 };
  }
  pickTool(x: number, z: number) {
    if (!Number.isFinite(x + z) || this.phase !== "run") return null;
    const distOf = (b: Body) => {
      if (b.kind === "vane") {
        const tx = -Math.sin(b.yaw + Math.PI * 0.5),
          tz = -Math.cos(b.yaw + Math.PI * 0.5);
        const rx = x - b.x,
          rz = z - b.z;
        const proj = Math.max(-TOOL_RULES.vane.halfWidth, Math.min(TOOL_RULES.vane.halfWidth, rx * tx + rz * tz));
        return Math.hypot(rx - tx * proj, rz - tz * proj) - 0.18;
      }
      return Math.hypot(b.x - x, b.z - z);
    };
    return (
      this.bodies
        .filter((b) => b.kind !== "ball" && !b.dead && !b.sink && distOf(b) < b.r + 0.22)
        .sort((a, b) => distOf(a) / a.r - distOf(b) / b.r || a.id - b.id)[0] || null
    );
  }
  use(x: number, z: number) {
    const b = this.pickTool(x, z);
    if (!b || !(b.kind === "duck" || b.kind === "sponge" || b.kind === "bomb" || b.kind === "drogue")) return false;
    this.started = true;
    if (b.kind === "drogue") {
      // Tap cork float to haul/cut loose so tethered balls rocket free into the favorable gust!
      if (b.links.length > 0) {
        const had = b.links.length;
        for (const id of b.links) {
          const ball = this.bodies.find((o) => o.id === id && !o.dead);
          if (ball) {
            this.markAssist(ball, "drogue");
            ball.vy += 0.9;
          }
        }
        b.links = [];
        b.anchored = false; // stays unhooked until vanishing briefly after
        b.life = Math.min(b.life, 0.35);
        b.vy = 2.6;
        this.water.bump(b.x, b.z, 0.14, 0.32);
        this.water.addFoam(b.x, b.z, 0.48, 0.35);
        this.ev("drogue_release", b.x, b.z, { id: b.id, count: had });
      } else {
        b.dead = true;
        this.ev("vanish", b.x, b.z, { kind: "drogue", id: b.id });
      }
      return true;
    }
    if (b.kind === "duck") {
      b.anchored = !b.anchored;
      b.m = b.anchored ? 8 : 1.8;
      b.sf = b.anchored ? 6 : 1.7;
      if (b.anchored) {
        b.sx = b.x;
        b.sz = b.z;
      }
      b.vy = b.anchored ? -1.6 : 1.2;
      this.ev("anchor", b.x, b.z, { on: b.anchored, id: b.id });
    }
    if (b.kind === "bomb") b.fuse = 0;
    if (b.kind === "sponge") {
      if (b.stored >= TOOL_RULES.sponge.minimum && b.release <= 0) {
        const charge = b.stored;
        b.stored = 0;
        b.release = TOOL_RULES.sponge.release;
        this.water.bump(b.x, b.z, 0.18 + charge * 0.45, 0.4 + charge * 0.4);
        this.water.addFoam(b.x, b.z, 0.8, 0.5 * charge);
        b.vy = 2.4;
        for (const ball of this.aliveBalls())
          if (Math.hypot(ball.x - b.x, ball.z - b.z) < TOOL_RULES.sponge.radius) this.markAssist(ball, "sponge");
        this.ev("squeeze", b.x, b.z, { charge, id: b.id });
      } else this.ev("dry", b.x, b.z, { id: b.id });
    }
    return true;
  }
  aim(id: number, x: number, z: number) {
    const b = this.bodies.find(
      (b) => b.id === id && !b.dead && !b.sink && (b.kind === "fish" || b.kind === "frog" || b.kind === "sail" || b.kind === "vane"),
    );
    if (!b || !this.canDrop(x, z) || Math.hypot(x - b.x, z - b.z) < 0.15) return false;
    this.started = true;
    const d = Math.hypot(x - b.x, z - b.z);
    b.hx = (x - b.x) / d;
    b.hz = (z - b.z) / d;
    b.targetId = 0;
    b.goalX = x;
    b.goalZ = z;
    if (b.kind === "frog" && !b.air) b.st = Math.min(b.st, 0.1);
    if (b.kind === "sail") this.ev("sail_trim", b.x, b.z, { id, hx: b.hx, hz: b.hz });
    else if (b.kind === "vane") this.ev("vane_set", b.x, b.z, { id, hx: b.hx, hz: b.hz });
    else this.ev("aim", b.x, b.z, { kind: b.kind, tx: x, tz: z, id });
    return true;
  }
  /** Release a toy from the player's hand: position, height and velocity are real; where it lands is physics. */
  drop(kind: ObjKind, x: number, z: number, o: DropOpts = {}) {
    const def = OBJECTS[kind];
    if (!this.canDrop(x, z) || this.coins < def.cost || !this.lv.objects.includes(kind)) {
      this.ev("badtap", x, z);
      return false;
    }
    const y = o.y ?? HAND_Y;
    const vx = o.vx ?? 0,
      vz = o.vz ?? 0;
    const land = predictLanding(kind, x, y, z, vx, vz, this.windFn);
    if (!this.canDrop(land.x, land.z)) {
      this.ev("badtap", x, z);
      return false;
    }
    this.started = true;
    this.coins -= def.cost;
    this.stats.spent += def.cost;
    this.air.push({
      id: this.nextId++, kind, x, y, z, vx, vy: 0, vz, yaw: o.yaw ?? -0.4, wy: o.wy ?? (vx > 0 ? -2.2 : 2.2),
      t: 0, delay: 0, color: 0, tier: 1, r: def.r || 0.3, intro: false, chute: 0, sw: 0, sv: 0, swz: 0, svz: 0, puffCd: 0, gift: false,
    });
    this.ev("drop", x, z, { kind });
    return true;
  }
  finish() {
    if (this.phase === "run") {
      this.phase = "settle";
      this.settleT = 0;
      this.ev("timeup", 0, 0, { early: true });
    }
  }

  // ---------- simulation ----------
  step() {
    if (this.phase === "end") {
      if (this.wind) this.tick++;
      this.updateWind();
      this.updateAir();
      if (this.wind && this.tick % this.windEvery === 0) this.water.windStep(this.wind, this.tick * DT, this.windEvery);
      this.water.step();
      return;
    }
    this.tick++;
    if (this.phase === "run" && this.started && !this.sandbox) {
      this.time += DT;
      if (this.time >= this.lv.time) {
        this.phase = "settle";
        this.settleT = 0;
        this.ev("timeup", 0, 0);
      }
    } else if (this.phase === "settle") this.settleT += DT;
    this.water.clearMask();
    if (this.wind) {
      if (this.phase === "run" && this.lv.gifts) this.updateGifts();
      this.updateWind();
    }
    this.updateAir();
    this.updateJets();
    this.updateObjects();
    this.updateFields();
    this.integrate();
    this.floatVertical();
    if (this.wind && this.tick % this.windEvery === 0) this.water.windStep(this.wind, this.tick * DT, this.windEvery);
    this.water.step();
    this.collide();
    this.collideBuoys();
    if (this.logs.length) {
      this.updateLogs();
      this.collideLogs();
    }
    if (this.terrain.length) this.collideTerrain();
    this.captures();
    this.cleanup();
    if (!this.sandbox) this.checkEnd();
  }

  private markAssist(b: Body, kind: AssistKind) {
    if (b.kind === "ball") b.assisted[kind] = this.tick + 60 * 8;
  }

  private updateAir() {
    for (const a of this.air) {
      if (a.delay > 0) {
        a.delay -= DT;
        continue;
      }
      a.t += DT;
      const k = PHYS[a.kind].air;
      if (a.chute > 0 && this.wind) {
        // Parachute: the canopy inflates, terminal speed is low, and the load follows the air with a lag.
        const u = this.wind.air(a.x, a.y, a.z, this.uTmp);
        const open = Math.min(1, Math.max(0, (a.t - 0.15) / 0.6));
        const follow = WIND_RULES.chuteFollow * open + 0.25 * (1 - open);
        const ax = (u.x * WIND_RULES.chuteWind - a.vx) * follow,
          az = (u.z * WIND_RULES.chuteWind - a.vz) * follow;
        a.vx += ax * DT;
        a.vz += az * DT;
        a.vy += ((-WIND_RULES.chuteFall - a.vy) * 3 * open + (1 - open) * (-GRAV * 0.35)) * DT;
        a.sv += (-a.sw * 15 - a.sv * 1.5 - ax * 0.55 + Math.sin(a.t * 3.1 + a.id) * 0.28) * DT;
        a.sw += a.sv * DT;
        a.svz += (-a.swz * 15 - a.svz * 1.5 - az * 0.55 + Math.cos(a.t * 2.5 + a.id * 1.3) * 0.2) * DT;
        a.swz += a.svz * DT;
        a.puffCd = Math.max(0, a.puffCd - DT);
        a.x += a.vx * DT;
        a.z += a.vz * DT;
        a.y += a.vy * DT;
        a.yaw += a.wy * DT * 0.4;
        continue;
      }
      a.vy += -GRAV * DT - k * a.vy * DT;
      if (this.windFn) {
        const u = this.windFn(a.x, a.y, a.z);
        a.vx += k * WIND_RULES.airRate * (u.x - a.vx) * DT;
        a.vz += k * WIND_RULES.airRate * (u.z - a.vz) * DT;
      }
      a.vx -= k * 0.35 * a.vx * DT;
      a.vz -= k * 0.35 * a.vz * DT;
      a.x += a.vx * DT;
      a.z += a.vz * DT;
      a.y += a.vy * DT;
      a.yaw += a.wy * DT;
    }
    const done = this.air.filter((a) => a.delay <= 0 && a.y <= 0);
    if (done.length) {
      this.air = this.air.filter((a) => !done.includes(a));
      for (const a of done) this.land(a);
    }
  }

  /** Water entry: kinetic energy sets crater depth, rim wave, foam, spray and a delayed Worthington jet. */
  private impact(x: number, z: number, kind: ObjKind | "ball", speed: number, id = 0) {
    const P = PHYS[kind];
    const energy = 0.5 * P.mass * speed * speed;
    const s = speed / 10.5; // normalised against a default drop
    const depth = P.splash * Math.pow(Math.max(0.25, s), 1.15) * (kind === "ball" ? 0.9 : 1);
    this.water.crater(x, z, P.width, depth);
    this.water.addFoam(x, z, P.width * 2.4, Math.min(1, 0.35 + s * 0.5));
    // Worthington jet: cavity collapse focuses water upward ~ density-ratio-weighted fraction of the drop height.
    const jetH = Math.min(1.6, ((speed * speed) / (2 * GRAV)) * (P.mass / (P.mass + 0.5)) * 0.5);
    this.jets.push({ t: 0.09 + P.width * 0.3, x, z, amp: depth * 0.7, r: P.width * 0.55, e: jetH });
    this.ev("splash", x, z, { kind, speed, energy, depth, r: P.width, jet: jetH, id });
    // shove floating bodies under the spot, scaled by energy
    for (const o of this.bodies) {
      if (o.dead || o.sink || o.air) continue;
      const dd = Math.hypot(o.x - x, o.z - z);
      const reach = o.r + P.width * 1.2;
      if (dd < reach && dd > 1e-4) {
        const push = (Math.min(2.4, 0.28 * Math.sqrt(energy)) * (1 - dd / reach)) / Math.sqrt(o.sf);
        o.vx += ((o.x - x) / dd) * push;
        o.vz += ((o.z - z) / dd) * push;
        o.vy -= push * 0.8;
      }
    }
    return { energy, depth };
  }

  private updateJets() {
    for (const j of this.jets) {
      j.t -= DT;
      if (j.t <= 0) {
        this.water.bump(j.x, j.z, j.amp, j.r);
        this.ev("jet", j.x, j.z, { h: j.e });
      }
    }
    this.jets = this.jets.filter((j) => j.t > 0);
  }

  private land(a: Air) {
    const { x, z } = a;
    const speed = Math.max(0.5, -a.vy);
    const kind = a.kind;
    this.ev("land", x, z, { kind, speed, vx: a.vx, vz: a.vz });
    if (kind === "ball") {
      const b = this.addBall(x, z, a.color, a.tier);
      b.yaw = a.yaw;
      b.wy = a.wy * 0.4;
      b.vy = -speed * 0.28;
      b.y = -0.02;
      b.vx = a.vx * 0.3;
      b.vz = a.vz * 0.3;
      this.impact(x, z, "ball", speed, b.id);
      this.ev("spawn", x, z, { id: b.id, color: b.color, tier: b.tier });
      return;
    }
    this.stats.used[kind] = (this.stats.used[kind] || 0) + 1;
    const w = this.water;
    switch (kind) {
      case "pebble": {
        this.impact(x, z, "pebble", speed, a.id);
        const target = this.precisionTarget(x, z);
        if (target && Math.hypot(target.x - x, target.z - z) < target.r + TOOL_RULES.pebble.reach) {
          const dx = target.x - x,
            dz = target.z - z,
            d = Math.hypot(dx, dz),
            nx = d > 0.001 ? dx / d : 1,
            nz = d > 0.001 ? dz / d : 0;
          const impulse = (TOOL_RULES.pebble.strike * Math.min(1.25, 0.55 + speed / 22)) / Math.sqrt(target.sf);
          target.vx += nx * impulse + a.vx * 0.12;
          target.vz += nz * impulse + a.vz * 0.12;
          target.vy -= 1.2;
          target.wy += (nx * a.vz - nz * a.vx) * 0.8 + 3 * (Math.random() - 0.5);
          this.markAssist(target, "pebble");
          this.ev("bonk", target.x, target.z, { id: target.id, sx: x, sz: z, s: impulse });
        }
        this.ev("sinkprop", x, z, { kind: "pebble", yaw: a.yaw, wy: a.wy, vx: a.vx, vz: a.vz });
        break;
      }
      case "bowling":
        this.impact(x, z, "bowling", speed, a.id);
        w.bump(x, z, -0.55, 0.9);
        this.fields.push({ kind: "bowling", x, z, age: 0, burst: false });
        this.ev("sinkprop", x, z, { kind: "bowling", yaw: a.yaw, wy: a.wy * 0.3, vx: a.vx * 0.3, vz: a.vz * 0.3 });
        break;
      default: {
        const d = OBJECTS[kind];
        this.impact(x, z, kind, speed, a.id);
        const plan = this.planTool(kind, x, z);
        const bk: BodyKind = kind;
        const sf = bk === "duck" ? 6 : bk === "sponge" || bk === "vane" ? 7 : bk === "bomb" ? 1.4 : bk === "drogue" ? 5.5 : 4;
        const m = bk === "duck" || bk === "sponge" || bk === "fish" || bk === "vane" || bk === "sail" ? 8 : bk === "bomb" ? 1.2 : 3.2;
        const b = mk(a.id, bk, x, z, d.r, m, sf);
        b.gift = a.gift;
        if (a.gift) {
          const inside = this.inZone(x, z);
          if (inside) this.stats.gifts++;
          this.ev("catch", x, z, { inside, kind });
        }
        b.yaw = a.yaw;
        b.wy = a.wy * 0.5;
        b.vy = -speed * 0.3;
        b.y = -0.02;
        b.vx = a.vx * 0.25;
        b.vz = a.vz * 0.25;
        if (bk === "bomb") b.fuse = TOOL_RULES.bomb.fuse;
        if (bk === "sponge") b.life = TOOL_RULES.sponge.life;
        if (bk === "fish" || bk === "frog") {
          b.hx = plan.hx;
          b.hz = plan.hz;
          b.targetId = plan.targetId;
          b.goalX = plan.goalX;
          b.goalZ = plan.goalZ;
          b.yaw = Math.atan2(plan.hx, plan.hz);
        }
        if (bk === "fish") b.life = TOOL_RULES.fish.life;
        if (bk === "frog") {
          b.st = 0.3;
          b.hops = 0;
        }
        if (bk === "vane") {
          b.life = TOOL_RULES.vane.life;
          // Orient broadside to the local wind so dropping it carves a wide mirror shelter instantly.
          const u = this.wind ? this.wind.at(x, z, this.uTmp) : { x: 1, z: 0 };
          const sp = Math.hypot(u.x, u.z);
          b.hx = sp > 0.15 ? u.x / sp : 1;
          b.hz = sp > 0.15 ? u.z / sp : 0;
          b.yaw = Math.atan2(b.hx, b.hz);
          this.ev("vane_set", x, z, { id: b.id, hx: b.hx, hz: b.hz });
        }
        if (bk === "sail") {
          b.life = TOOL_RULES.sail.life;
          // Pick heading toward nearest ball, gently eased out of dead headwind into a fast tack!
          let hx = plan.hx,
            hz = plan.hz;
          if (this.wind) {
            const u = this.wind.at(x, z, this.uTmp);
            const sp = Math.hypot(u.x, u.z);
            if (sp > 0.4) {
              const wx = u.x / sp,
                wz = u.z / sp;
              const cosInto = -(hx * wx + hz * wz);
              if (cosInto > Math.cos(0.76)) {
                const side = hx * -wz + hz * wx >= 0 ? 1 : -1;
                const wAng = Math.atan2(-wz, -wx) + side * 0.92;
                hx = Math.cos(wAng);
                hz = Math.sin(wAng);
              }
            }
          }
          b.hx = hx;
          b.hz = hz;
          b.targetId = plan.targetId;
          b.yaw = Math.atan2(hx, hz);
          this.ev("sail_trim", x, z, { id: b.id, hx, hz });
        }
        if (bk === "drogue") {
          b.life = TOOL_RULES.drogue.life;
          b.anchored = true;
          const u = this.wind ? this.wind.at(x, z, this.uTmp) : { x: 1, z: 0 };
          const sp = Math.hypot(u.x, u.z);
          b.chuteX = x - (sp > 0.2 ? (u.x / sp) * 0.72 : 0.72);
          b.chuteZ = z - (sp > 0.2 ? (u.z / sp) * 0.72 : 0);
          this.grabDrogueTargets(b);
        }
        this.bodies.push(b);
      }
    }
  }

  private updateObjects() {
    if (this.tetheredSet.size) this.tetheredSet.clear();
    for (const b of this.bodies) {
      if (b.dead) continue;
      b.age += DT;
      if (b.hurt > 0) b.hurt -= DT;
      if (b.kind === "ball") continue;
      if ((b.kind === "duck" && b.anchored) || b.kind === "sponge" || b.kind === "vane") {
        const rule = TOOL_RULES[b.kind];
        b.vx += ((b.sx - b.x) * rule.anchor - b.vx * rule.damping) * DT;
        b.vz += ((b.sz - b.z) * rule.anchor - b.vz * rule.damping) * DT;
      }
      if (b.kind === "bomb") {
        b.fuse -= DT;
        if (b.fuse <= 0) this.detonate(b);
      } else if (b.kind === "sponge") {
        b.life -= DT;
        b.release = Math.max(0, b.release - DT);
        if (b.release <= 0) {
          let absorbed = 0;
          for (const [dx, dz] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]])
            absorbed +=
              Math.abs(this.water.sample(this.water.v, b.x + dx, b.z + dz)) * 60 +
              Math.abs(this.water.sample(this.water.h, b.x + dx, b.z + dz));
          b.stored = Math.min(TOOL_RULES.sponge.capacity, b.stored + (absorbed / 5) * DT * TOOL_RULES.sponge.refill);
          this.water.absorb(b.x, b.z, TOOL_RULES.sponge.radius, TOOL_RULES.sponge.absorb);
          for (const o of this.aliveBalls()) {
            const distance = Math.hypot(o.x - b.x, o.z - b.z);
            if (distance >= TOOL_RULES.sponge.radius) continue;
            const weight = 1 - distance / TOOL_RULES.sponge.radius,
              brake = Math.exp(-DT * TOOL_RULES.sponge.brake * weight * weight);
            o.vx *= brake;
            o.vz *= brake;
            this.markAssist(o, "sponge");
          }
        }
        if (b.life <= 0) {
          b.dead = true;
          this.ev("vanish", b.x, b.z, { kind: "sponge", id: b.id });
        }
      } else if (b.kind === "fish") this.updateFish(b);
      else if (b.kind === "frog") this.updateFrog(b);
      else if (b.kind === "vane") this.updateVane(b);
      else if (b.kind === "sail") this.updateSail(b);
      else if (b.kind === "drogue") this.updateDrogue(b);
    }
  }

  private updateVane(b: Body) {
    b.life -= DT;
    const want = Math.atan2(b.hx, b.hz);
    const dy = Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw));
    b.yaw += dy * Math.min(1, DT * 7.5);
    const u = this.wind ? this.wind.at(b.x, b.z, this.uTmp) : { x: 0, z: 0 };
    const normalLoad = u.x * b.hx + u.z * b.hz;
    const targetFlex = Math.max(-1, Math.min(1, normalLoad / 5.5));
    b.drive += (targetFlex - b.drive) * Math.min(1, DT * 6);
    // Gentle ripple damping across the pontoon beams
    this.water.absorb(b.x, b.z, 0.9, 0.08);
    // Mark balls sheltered directly inside this windbreak's wake
    if (this.wind && Math.hypot(u.x, u.z) > 1.2) {
      const sp = Math.hypot(u.x, u.z),
        ex = u.x / sp,
        ez = u.z / sp;
      for (const o of this.aliveBalls()) {
        const rx = o.x - b.x,
          rz = o.z - b.z;
        const along = rx * ex + rz * ez,
          across = Math.abs(-rx * ez + rz * ex);
        if (along > 0.2 && along < 4.6 && across < 1.35 && this.wind.shelter(o.x, o.z) > 0.45) {
          this.markAssist(o, "vane");
        }
      }
    }
    if (b.life <= 0) {
      b.dead = true;
      this.ev("vanish", b.x, b.z, { kind: "vane", id: b.id });
    }
  }

  private updateSail(b: Body) {
    const rule = TOOL_RULES.sail;
    b.life -= DT;
    const u = this.wind ? this.wind.at(b.x, b.z, this.uTmp) : { x: 0, z: 0 };
    // Smooth helmsman turning toward chosen tack heading
    const want = Math.atan2(b.hx, b.hz);
    const dy = Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw));
    b.yaw += dy * Math.min(1, DT * rule.turnRate);
    const fx = Math.sin(b.yaw),
      fz = Math.cos(b.yaw);
    const rx = Math.cos(b.yaw),
      rz = -Math.sin(b.yaw); // starboard unit
    // Apparent wind past the moving rig: Va = Vwind - 0.55 * Vboat
    const vax = u.x - b.vx * 0.55,
      vaz = u.z - b.vz * 0.55;
    const va = Math.hypot(vax, vaz);
    const prevLuff = b.luff;
    let targetBoom = b.boom,
      targetHeel = 0,
      targetDrive = 0,
      targetLuff = 0;
    if (va > 0.25) {
      const cosBeta = Math.max(-1, Math.min(1, -(vax * fx + vaz * fz) / va));
      const beta = Math.acos(cosBeta);
      const eff = sailPolar(beta);
      const leeSide = vax * rx + vaz * rz >= 0 ? 1 : -1;
      targetLuff = beta < rule.noGoRad ? Math.min(1, (rule.noGoRad - beta) / 0.22) : 0;
      targetBoom = leeSide * Math.min(1.36, Math.max(0.16, beta * 0.43));
      const driveAcc = eff * Math.min(7.2, va) * rule.thrust * 0.38;
      b.vx += fx * driveAcc * DT;
      b.vz += fz * driveAcc * DT;
      // Slight realistic leeward drift when pressed close-hauled / beam reaching
      const latForce = Math.sin(beta) * Math.min(6.5, va) * (1 - targetLuff * 0.7);
      b.vx += rx * leeSide * latForce * 0.085 * DT;
      b.vz += rz * leeSide * latForce * 0.085 * DT;
      targetHeel = leeSide * Math.min(0.48, latForce * 0.072);
      targetDrive = Math.min(1, (eff * va) / 5.2);
    }
    b.boom += (targetBoom - b.boom) * Math.min(1, DT * 7.5);
    b.heel += (targetHeel - b.heel) * Math.min(1, DT * 5.2);
    b.drive += (targetDrive - b.drive) * Math.min(1, DT * 5.5);
    b.luff += (targetLuff - b.luff) * Math.min(1, DT * 8);
    if (prevLuff < 0.55 && b.luff >= 0.55 && va > 1.2) this.ev("sail_luff", b.x, b.z, { id: b.id });
    // Deep-keel hydrodynamics: strong lateral resistance perpendicular to hull, sleek forward glide
    const vFwd = b.vx * fx + b.vz * fz;
    const vLat = b.vx * rx + b.vz * rz;
    const nFwd = vFwd * Math.exp(-rule.hullDrag * DT);
    const nLat = vLat * Math.exp(-rule.keelGrip * DT);
    // Gentle hull steering nudge from the heightfield
    const s = this.water.surface(b.x, b.z);
    b.vx = fx * nFwd + rx * nLat - s.gx * 1.4 * DT;
    b.vz = fz * nFwd + rz * nLat - s.gz * 1.4 * DT;
    const spd = Math.hypot(b.vx, b.vz);
    if (spd > rule.maxSpeed) {
      b.vx *= rule.maxSpeed / spd;
      b.vz *= rule.maxSpeed / spd;
    }
    // Sweeping bow push on balls cleanly ahead of the boat
    if (vFwd > 0.35) {
      for (const o of this.aliveBalls()) {
        const dx = o.x - b.x,
          dz = o.z - b.z;
        const d = Math.hypot(dx, dz);
        const along = dx * fx + dz * fz;
        if (d < b.r + o.r + rule.pushReach && along > -0.08) {
          const bfwd = o.vx * fx + o.vz * fz;
          const push = Math.max(0, vFwd * 1.06 - bfwd) * (1 - Math.exp((-DT * rule.pushMotor) / Math.sqrt(o.sf)));
          o.vx += fx * push;
          o.vz += fz * push;
          this.markAssist(o, "sail");
        }
      }
    }
    // Distinct Kelvin twin-arm bow wake pumped into the real water heightfield
    if (spd > 0.55) {
      const a = 0.0082 * Math.min(spd, 4) * b.r;
      this.water.bump(b.x + fx * b.r * 0.95, b.z + fz * b.r * 0.95, a * 1.35, 0.24);
      this.water.bump(b.x - fx * b.r * 0.45 + rx * b.r * 0.65, b.z - fz * b.r * 0.45 + rz * b.r * 0.65, a * 0.72, 0.25);
      this.water.bump(b.x - fx * b.r * 0.45 - rx * b.r * 0.65, b.z - fz * b.r * 0.45 - rz * b.r * 0.65, a * 0.72, 0.25);
      this.water.bump(b.x - fx * b.r * 0.9, b.z - fz * b.r * 0.9, -a * 0.95, 0.27);
      if (spd > 1.75) this.water.addFoam(b.x - fx * b.r * 0.85, b.z - fz * b.r * 0.85, 0.32, 0.045 * spd);
    }
    if (b.life <= 0) {
      b.dead = true;
      this.ev("vanish", b.x, b.z, { kind: "sail", id: b.id });
    }
  }

  private grabDrogueTargets(b: Body) {
    const rule = TOOL_RULES.drogue;
    if (!b.anchored || b.links.length >= rule.maxLinks) return;
    const cands = this.aliveBalls()
      .filter((o) => !b.links.includes(o.id) && Math.hypot(o.x - b.x, o.z - b.z) <= rule.grabRadius + o.r)
      .sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z));
    for (const o of cands) {
      if (b.links.length >= rule.maxLinks) break;
      b.links.push(o.id);
      this.markAssist(o, "drogue");
      this.ev("drogue_lock", o.x, o.z, { id: b.id, ball: o.id });
    }
  }

  private updateDrogue(b: Body) {
    const rule = TOOL_RULES.drogue;
    b.life -= DT;
    // Prune dead or already-sinking tethered balls
    b.links = b.links.filter((id) => this.bodies.some((o) => o.id === id && !o.dead && !o.sink));
    if (b.anchored && b.links.length < rule.maxLinks) this.grabDrogueTargets(b);
    let tension = 0;
    let avgX = b.x,
      avgZ = b.z,
      cnt = 0;
    for (const id of b.links) {
      const o = this.bodies.find((q) => q.id === id);
      if (!o) continue;
      this.tetheredSet.add(o.id);
      // Submerged chute drag cuts both drift AND wave acceleration (genuine tactical trade-off!)
      const brake = Math.exp(-rule.waveDrag * DT);
      o.vx *= brake;
      o.vz *= brake;
      const dx = o.x - b.x,
        dz = o.z - b.z,
        d = Math.hypot(dx, dz) || 1e-4;
      const rest = rule.tetherLen + o.r * 0.4;
      if (d > rest) {
        const stretch = Math.min(1.6, d - rest);
        const nx = dx / d,
          nz = dz / d;
        const pull = stretch * rule.spring;
        o.vx -= nx * pull * DT;
        o.vz -= nz * pull * DT;
        // Heavy subsurface drag lets float yield only very gradually under storm pull
        b.vx += nx * pull * 0.14 * DT;
        b.vz += nz * pull * 0.14 * DT;
        tension = Math.max(tension, Math.min(1, stretch * 1.45));
      }
      if (this.wind) {
        const u = this.wind.at(o.x, o.z, this.uTmp);
        const us = Math.hypot(u.x, u.z);
        if (us > 1.4) {
          this.markAssist(o, "drogue");
          tension = Math.max(tension, Math.min(1, us / 6.2));
        }
      }
      avgX += o.x;
      avgZ += o.z;
      cnt++;
    }
    // Strong underwater sea-anchor damping keeps the float heavily planted
    const fDamp = Math.exp(-rule.damping * DT);
    b.vx *= fDamp;
    b.vz *= fDamp;
    if (cnt > 0) {
      avgX = (avgX - b.x) / cnt;
      avgZ = (avgZ - b.z) / cnt;
    }
    // Trail the submerged conical drogue canopy opposite the tether/wind load vector
    const u = this.wind ? this.wind.at(b.x, b.z, this.uTmp) : { x: 1, z: 0 };
    let dirX = cnt > 0 ? b.x - avgX : -u.x;
    let dirZ = cnt > 0 ? b.z - avgZ : -u.z;
    const dl = Math.hypot(dirX, dirZ);
    if (dl > 0.08) {
      dirX /= dl;
      dirZ /= dl;
      const trail = 0.62 + tension * 0.34;
      b.chuteX += (b.x + dirX * trail - b.chuteX) * Math.min(1, DT * 4.5);
      b.chuteZ += (b.z + dirZ * trail - b.chuteZ) * Math.min(1, DT * 4.5);
      b.yaw = Math.atan2(-dirX, -dirZ);
    }
    b.drive += (tension - b.drive) * Math.min(1, DT * 5);
    if (b.life <= 0) {
      b.dead = true;
      this.ev("vanish", b.x, b.z, { kind: "drogue", id: b.id });
    }
  }

  /** Buoyant cedar driftwood driven by differential wind torque at bow & stern + elastic mooring. */
  private updateLogs() {
    const wd = this.wind;
    for (const l of this.logs) {
      const cx = Math.cos(l.angle),
        cz = Math.sin(l.angle);
      const ax = l.x + cx * l.len * 0.72,
        az = l.z + cz * l.len * 0.72;
      const bx = l.x - cx * l.len * 0.72,
        bz = l.z - cz * l.len * 0.72;
      let fx = 0,
        fz = 0,
        torque = 0;
      if (wd) {
        const ua = wd.at(ax, az, { x: 0, z: 0 });
        const ub = wd.at(bx, bz, { x: 0, z: 0 });
        const ux = (ua.x + ub.x) * 0.5,
          uz = (ua.z + ub.z) * 0.5;
        const sp = Math.hypot(ux, uz);
        // Stronger broadside drag than axial drag: natural logs weathervane sideways across steady flow
        const nx = -cz,
          nz = cx;
        const vn = ux * nx + uz * nz,
          vt = ux * cx + uz * cz;
        fx += (nx * vn * 0.34 + cx * vt * 0.1) * (0.4 + sp * 0.16);
        fz += (nz * vn * 0.34 + cz * vt * 0.1) * (0.4 + sp * 0.16);
        // Differential wind across the two ends twists the timber realistically
        const duN = (ua.x - ub.x) * nx + (ua.z - ub.z) * nz;
        torque += duN * 0.42;
        // Hydrodynamic broadside-seeking moment + subtle vortex flutter
        torque += -Math.sign(vn * vt || 1) * Math.min(1, Math.abs(vn * vt) / 9) * 0.22;
        torque += Math.sin(this.time * 0.9 + l.seed * 3.7) * 0.08 * Math.min(1.5, sp * 0.35);
      }
      // Wave-slope coupling at ends
      const sa = this.water.surface(ax, az),
        sb = this.water.surface(bx, bz);
      fx -= (sa.gx + sb.gx) * 1.1;
      fz -= (sa.gz + sb.gz) * 1.1;
      const dgN = (sb.gx - sa.gx) * -cz + (sb.gz - sa.gz) * cx;
      torque += dgN * 0.45;
      // Elastic submerged mooring leash anchored at (mx, mz) near the log's off-center root end
      const dx = l.mx - bx,
        dz = l.mz - bz,
        d = Math.hypot(dx, dz);
      const rest = l.slack;
      if (d > rest) {
        const stretch = d - rest;
        const px = (dx / d) * stretch * 2.2,
          pz = (dz / d) * stretch * 2.2;
        fx += px;
        fz += pz;
        const rx = bx - l.x,
          rz = bz - l.z;
        torque += (rx * pz - rz * px) * 0.55;
      } else {
        // Gentle centering memory in calm water
        fx += (l.mx - l.x) * 0.12;
        fz += (l.mz - l.z) * 0.12;
      }
      l.vx = (l.vx + fx * DT) * Math.exp(-1.95 * DT);
      l.vz = (l.vz + fz * DT) * Math.exp(-1.95 * DT);
      l.wy = (l.wy + torque * DT) * Math.exp(-2.6 * DT);
      l.x += l.vx * DT;
      l.z += l.vz * DT;
      l.angle += l.wy * DT;
      const spd = Math.hypot(l.vx, l.vz) + Math.abs(l.wy) * l.len * 0.5;
      if (spd > 0.22) {
        this.water.bump(l.x, l.z, 0.004 * Math.min(2, spd), 0.35);
      }
    }
  }

  private collideLogs() {
    for (const b of this.bodies) {
      if (b.dead || b.sink || b.air) continue;
      for (const l of this.logs) {
        const cx = Math.cos(l.angle),
          cz = Math.sin(l.angle);
        const relX = b.x - l.x,
          relZ = b.z - l.z;
        const proj = Math.max(-l.len, Math.min(l.len, relX * cx + relZ * cz));
        const px = l.x + cx * proj,
          pz = l.z + cz * proj;
        const dx = b.x - px,
          dz = b.z - pz,
          d = Math.hypot(dx, dz);
        const reach = b.r + l.r;
        if (d >= reach) continue;
        const nx = d > 1e-5 ? dx / d : -cz,
          nz = d > 1e-5 ? dz / d : cx;
        b.x = px + nx * reach;
        b.z = pz + nz * reach;
        const vpx = l.vx - l.wy * (pz - l.z),
          vpz = l.vz + l.wy * (px - l.x);
        const vn = (b.vx - vpx) * nx + (b.vz - vpz) * nz;
        if (vn < 0) {
          const e = 0.52;
          b.vx -= (1 + e) * vn * nx;
          b.vz -= (1 + e) * vn * nz;
          // Heavy floating timber recoils subtly with realistic yaw torque
          const imp = -vn * 0.14;
          l.vx -= nx * imp;
          l.vz -= nz * imp;
          l.wy -= ((px - l.x) * (nz * imp) - (pz - l.z) * (nx * imp)) * 0.85;
          if (b.kind === "sail") {
            const dot = b.hx * nx + b.hz * nz;
            if (dot < 0) {
              b.hx -= 1.8 * dot * nx;
              b.hz -= 1.8 * dot * nz;
              const hl = Math.hypot(b.hx, b.hz) || 1;
              b.hx /= hl;
              b.hz /= hl;
            }
          }
          if (vn < -0.55) {
            this.water.bump(px, pz, 0.03 * Math.min(3, -vn), 0.25);
            this.ev("wood_knock", px, pz, { s: -vn });
          }
        }
      }
    }
  }

  /** Aggregate live sailing/tether telemetry for continuous adaptive foley audio. */
  toyAudio() {
    let sail = 0,
      drogue = 0;
    for (const b of this.bodies) {
      if (b.dead || b.sink) continue;
      if (b.kind === "sail") sail = Math.max(sail, Math.min(1, Math.hypot(b.vx, b.vz) / 3.2) * (0.4 + 0.6 * b.drive));
      else if (b.kind === "drogue" && b.links.length > 0) drogue = Math.max(drogue, b.drive);
    }
    return { sail, drogue };
  }

  private detonate(b: Body) {
    const surfaceY = this.water.sample(this.water.h, b.x, b.z);
    this.water.crater(b.x, b.z, 0.8, 0.55);
    this.water.bump(b.x, b.z, 0.35, 0.7);
    this.water.addFoam(b.x, b.z, 2.2, 1);
    this.radialKick(b.x, b.z, TOOL_RULES.bomb.radius, TOOL_RULES.bomb.blast, "bomb", b.id);
    for (const other of this.bodies)
      if (other !== b && !other.dead && other.kind === "bomb" && Math.hypot(other.x - b.x, other.z - b.z) < TOOL_RULES.bomb.radius) {
        const oldFuse = other.fuse;
        other.fuse = Math.min(other.fuse, TOOL_RULES.bomb.chain);
        this.ev("prime", other.x, other.z, { id: other.id, source: b.id, sx: b.x, sz: b.z, oldFuse, delay: other.fuse });
      }
    this.ev("explode", b.x, b.z, { id: b.id, surfaceY });
    b.dead = true;
  }

  private updateFish(b: Body) {
    b.life -= DT;
    const ahead = (o: Body) => {
      const dx = o.x - b.x,
        dz = o.z - b.z;
      return o.kind === "ball" && !o.dead && !o.sink && dx * b.hx + dz * b.hz > -0.1 && Math.abs(dx * b.hz - dz * b.hx) < 1.1;
    };
    let target = this.bodies.find((o) => o.id === b.targetId && ahead(o));
    if (!target) {
      target = this.aliveBalls()
        .filter(ahead)
        .filter((o) => Math.hypot(o.x - b.x, o.z - b.z) < 3.5)
        .sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z))[0];
      b.targetId = target?.id || 0;
    }
    const rule = TOOL_RULES.fish;
    let desiredX = b.hx * rule.speed,
      desiredZ = b.hz * rule.speed;
    if (target) {
      const reach = b.r + target.r - 0.04;
      desiredX += (target.x - b.hx * reach - b.x) * rule.steering;
      desiredZ += (target.z - b.hz * reach - b.z) * rule.steering;
      const d = Math.hypot(target.x - b.x, target.z - b.z);
      if (d < b.r + target.r + rule.reach && (target.x - b.x) * b.hx + (target.z - b.z) * b.hz > -0.1) {
        const forward = target.vx * b.hx + target.vz * b.hz;
        const push = Math.max(0, rule.speed - forward) * (1 - Math.exp((-DT * rule.motor) / Math.sqrt(target.sf)));
        target.vx += b.hx * push;
        target.vz += b.hz * push;
        this.markAssist(target, "fish");
      }
    }
    if (this.wind) {
      const u = this.wind.at(b.x, b.z, this.uTmp);
      desiredX += u.x * 0.3;
      desiredZ += u.z * 0.3;
    }
    const speed = Math.hypot(desiredX, desiredZ),
      limit = Math.min(1, 3.8 / (speed || 1));
    b.vx = desiredX * limit;
    b.vz = desiredZ * limit;
    // the fish body turns toward its heading at a limited rate (it has to swim round, not snap)
    const want = Math.atan2(b.hx, b.hz);
    let dy = want - b.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    b.yaw += dy * Math.min(1, DT * 9);
    if (b.life <= 0) {
      b.dead = true;
      this.ev("vanish", b.x, b.z, { kind: "fish", id: b.id });
    }
  }

  private updateFrog(b: Body) {
    if (b.air) {
      b.st += DT;
      const p = Math.min(1, b.st / 0.5);
      b.x = b.sx + (b.tx - b.sx) * p;
      b.z = b.sz + (b.tz - b.sz) * p;
      b.y = Math.sin(p * Math.PI) * 0.95;
      if (p >= 1) {
        b.air = false;
        b.st = 0.4;
        b.hops++;
        b.y = 0;
        b.vy = -3.2;
        this.impact(b.x, b.z, "frog", 7.5, b.id);
        this.water.bump(b.x, b.z, TOOL_RULES.frog.wave, 0.38);
        this.radialKick(b.x, b.z, TOOL_RULES.frog.reach, TOOL_RULES.frog.kick, "frog", b.id);
        this.ev("hop", b.x, b.z, { id: b.id, n: b.hops });
      }
    } else {
      b.st -= DT;
      if (b.st <= 0) {
        if (b.hops >= TOOL_RULES.frog.hops) {
          b.dead = true;
          this.ev("vanish", b.x, b.z, { kind: "frog", id: b.id });
          return;
        }
        const dx = b.goalX - b.x,
          dz = b.goalZ - b.z,
          d = Math.hypot(dx, dz);
        const step = Math.min(TOOL_RULES.frog.jump, d / Math.max(1, TOOL_RULES.frog.hops - b.hops)),
          ux = d > 0.001 ? dx / d : b.hx,
          uz = d > 0.001 ? dz / d : b.hz;
        b.air = true;
        b.st = 0;
        b.sx = b.x;
        b.sz = b.z;
        b.tx = b.x + ux * step;
        b.tz = b.z + uz * step;
        if (this.wind) {
          const u = this.wind.at(b.x, b.z, this.uTmp);
          b.tx += u.x * 0.2;
          b.tz += u.z * 0.2;
        }
        b.hx = ux;
        b.hz = uz;
        b.yaw = Math.atan2(ux, uz);
        this.ev("jump", b.x, b.z, { id: b.id });
      }
    }
  }

  private radialKick(x: number, z: number, radius: number, power: number, kind: ObjKind, source = 0) {
    for (const o of this.bodies) {
      if (o.id === source || o.dead || o.sink || o.air || (kind !== "bomb" && o.kind !== "ball")) continue;
      const dx = o.x - x,
        dz = o.z - z,
        d = Math.hypot(dx, dz);
      if (d >= radius) continue;
      const speed = (power * (1 - d / radius)) / Math.sqrt(o.sf),
        nx = d > 0.0001 ? dx / d : 1,
        nz = d > 0.0001 ? dz / d : 0;
      o.vx += nx * speed;
      o.vz += nz * speed;
      o.vy += speed * 0.35; // blast lifts the object off the surface a little
      o.wy += (Math.random() - 0.5) * speed * 1.2;
      this.markAssist(o, kind);
      if (o.kind === "ball") this.ev("toolforce", o.x, o.z, { id: o.id, kind, sx: x, sz: z, ix: nx * speed, iz: nz * speed });
    }
  }

  private updateFields() {
    const rule = TOOL_RULES.bowling;
    for (const field of this.fields) {
      field.age += DT;
      if (!field.burst && field.age >= rule.gather) {
        field.burst = true;
        this.water.bump(field.x, field.z, rule.rebound, 0.85);
        this.water.addFoam(field.x, field.z, 1.2, 0.6);
        this.jets.push({ t: 0.02, x: field.x, z: field.z, amp: 0.12, r: 0.5, e: 0.9 });
        this.ev("rebound", field.x, field.z);
      }
      if (!field.burst) this.water.absorb(field.x, field.z, rule.radius, 0.04);
      if (!field.burst)
        for (const b of this.aliveBalls()) {
          const dx = field.x - b.x,
            dz = field.z - b.z,
            d = Math.hypot(dx, dz);
          if (d >= rule.radius || d < 0.001) continue;
          const force = (rule.pull * (1 - d / rule.radius) * DT) / Math.sqrt(b.sf),
            drag = Math.exp(-DT * 2.2);
          b.vx = b.vx * drag + (dx / d) * force;
          b.vz = b.vz * drag + (dz / d) * force;
          this.markAssist(b, "bowling");
        }
    }
    this.fields = this.fields.filter((f) => f.age < rule.life);
  }

  private integrate() {
    const w = this.water;
    const mods = this.lv.mods;
    for (const b of this.bodies) {
      if (b.dead) continue;
      if (b.cool > 0) b.cool -= DT;
      b.yaw += b.wy * DT;
      b.wy *= Math.exp(-DT * 1.4);
      if (b.sink > 0) {
        // whirlpool capture: spiral inward while sinking
        b.sink += DT / SINK_T;
        const h = this.holes[b.sinkHole];
        const s = Math.min(1, b.sink);
        const rr = b.sr * Math.pow(1 - s, 1.6);
        const ang = b.sa + s * s * 7.5 + s * 1.5;
        b.x = h.x + Math.cos(ang) * rr;
        b.z = h.z + Math.sin(ang) * rr;
        b.vx = b.vz = 0;
        b.yaw += 6 * DT;
        continue;
      }
      if (b.air) continue;
      if (b.kind !== "fish" && b.kind !== "frog" && b.kind !== "sail") {
        const r = b.r * 0.6;
        const smp = (a: Float32Array) =>
          w.sample(a, b.x, b.z) * 0.4 +
          (w.sample(a, b.x + r, b.z) + w.sample(a, b.x - r, b.z) + w.sample(a, b.x, b.z + r) + w.sample(a, b.x, b.z - r)) * 0.15;
        const gx = smp(w.gx),
          gz = smp(w.gz),
          vh = smp(w.v) * 60;
        const lim = (a: number) => 30 * Math.tanh(a / 30);
        const kx = lim(TUNE.G * gx + TUNE.GD * vh * gx),
          kz = lim(TUNE.G * gz + TUNE.GD * vh * gz);
        b.vx -= (kx * DT) / b.sf;
        b.vz -= (kz * DT) / b.sf;
        // a body also gets swung round by the local wave shear
        b.wy += (gx * b.vz - gz * b.vx) * 0.02;
        if (mods)
          for (const m of mods) {
            b.vx += (m.x * DT) / b.sf;
            b.vz += (m.z * DT) / b.sf;
          }
        if (this.wind) {
          this.windPush(b);
          if (b.kind === "ball" && (this.terrain.length || this.logs.length || this.hasVane) && (this.leeTick = (this.leeTick + 1) % 5) === 0) {
            const sh = this.wind.shelter(b.x, b.z);
            b.shelterT = sh > 0.45 ? b.shelterT + DT * 5 : Math.max(0, b.shelterT - DT * 5 * 0.25);
          }
        }
        if (b.kind === "ball") {
          for (const h of this.holes) {
            if (b.tier > h.t) continue;
            const dx = h.x - b.x,
              dz = h.z - b.z,
              d = Math.hypot(dx, dz);
            if (d < h.R && d > 1e-4) {
              const k = 2.2 * (1 - d / h.R);
              b.vx += (dx / d) * k * DT * 6;
              b.vz += (dz / d) * k * DT * 6;
              // gentle circulation around the whirlpool
              b.vx += (-dz / d) * k * DT * 2.2;
              b.vz += (dx / d) * k * DT * 2.2;
            }
          }
        }
        const sp = Math.hypot(b.vx, b.vz);
        const f = Math.exp(-((DRAG1 + DRAG2 * sp) / Math.sqrt(Math.max(0.6, b.r / R1))) * DT);
        b.vx *= f;
        b.vz *= f;
        if (sp > VMAX) {
          b.vx *= VMAX / sp;
          b.vz *= VMAX / sp;
        }
      }
      if (b.kind !== "frog") {
        b.x += b.vx * DT;
        b.z += b.vz * DT;
      }
      // two-way coupling: a moving body shoves water ahead and leaves a trough behind
      const sp = Math.hypot(b.vx, b.vz);
      if (sp > 0.4 && b.kind !== "sponge" && b.kind !== "sail") {
        const ux = b.vx / sp,
          uz = b.vz / sp,
          a = 0.0055 * Math.min(sp, 4) * b.r;
        w.bump(b.x + ux * b.r * 0.7, b.z + uz * b.r * 0.7, a, 0.28);
        w.bump(b.x - ux * b.r * 0.7, b.z - uz * b.r * 0.7, -a, 0.28);
        if (sp > 2.4) w.addFoam(b.x - ux * b.r, b.z - uz * b.r, b.r * 0.9, 0.05 * sp);
      }
    }
  }

  /** Buoyancy spring: bodies bob after impact, and a bobbing body pumps the water in turn. */
  private floatVertical() {
    for (const b of this.bodies) {
      if (b.dead || b.sink || (b.kind === "frog" && b.air)) continue;
      const P = PHYS[b.kind];
      if (b.y === 0 && b.vy === 0) continue;
      b.vy += (-P.buoy * b.y - P.damp * b.vy) * DT;
      b.y += b.vy * DT;
      if (b.y > 0.22) b.vy -= GRAV * 0.5 * DT; // ejected above the surface: extra gravity
      if (Math.abs(b.vy) > 0.5 && Math.abs(b.y) < 0.35) this.water.bump(b.x, b.z, -b.vy * DT * 0.3 * b.r, b.r * 0.9);
      if (Math.abs(b.y) < 0.002 && Math.abs(b.vy) < 0.02) {
        b.y = 0;
        b.vy = 0;
      }
    }
  }

  private collide() {
    const bs = this.bodies;
    const spawn: Body[] = [];
    for (const b of bs) {
      if (b.dead || b.sink || b.kind !== "ball") continue;
      for (const h of this.holes) {
        if (b.tier <= h.t) continue;
        const dx = b.x - h.x,
          dz = b.z - h.z,
          d = Math.hypot(dx, dz),
          rs = b.r + h.R * 0.95;
        if (d < rs) {
          const nx = d > 1e-4 ? dx / d : 1,
            nz = d > 1e-4 ? dz / d : 0;
          b.x = h.x + nx * rs;
          b.z = h.z + nz * rs;
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            b.vx -= 1.45 * vn * nx;
            b.vz -= 1.45 * vn * nz;
            b.vy += -vn * 0.25;
            if (vn < -0.8) this.ev("ring", b.x, b.z, { s: -vn });
          }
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
        if (a.kind === "vane" || b.kind === "vane") {
          const vnBody = a.kind === "vane" ? a : b;
          const other = a.kind === "vane" ? b : a;
          if (other.kind === "vane") continue;
          const tx = -Math.sin(vnBody.yaw + Math.PI * 0.5),
            tz = -Math.cos(vnBody.yaw + Math.PI * 0.5);
          const hw = TOOL_RULES.vane.halfWidth;
          const rx = other.x - vnBody.x,
            rz = other.z - vnBody.z;
          const proj = Math.max(-hw, Math.min(hw, rx * tx + rz * tz));
          const px = vnBody.x + tx * proj,
            pz = vnBody.z + tz * proj;
          const cdx = other.x - px,
            cdz = other.z - pz,
            cd = Math.hypot(cdx, cdz);
          const reach = other.r + TOOL_RULES.vane.thickness;
          if (cd < reach) {
            const cnx = cd > 1e-5 ? cdx / cd : vnBody.hx,
              cnz = cd > 1e-5 ? cdz / cd : vnBody.hz;
            other.x = px + cnx * reach;
            other.z = pz + cnz * reach;
            const vn = (other.vx - vnBody.vx) * cnx + (other.vz - vnBody.vz) * cnz;
            if (vn < 0) {
              if (other.kind === "ball") this.markAssist(other, "vane");
              const rest = other.kind === "sail" ? 0.45 : 0.72;
              other.vx -= (1 + rest) * vn * cnx;
              other.vz -= (1 + rest) * vn * cnz;
              vnBody.vx += vn * 0.08 * cnx;
              vnBody.vz += vn * 0.08 * cnz;
              if (other.kind === "sail") {
                const dot = other.hx * cnx + other.hz * cnz;
                if (dot < 0) {
                  other.hx -= 1.8 * dot * cnx;
                  other.hz -= 1.8 * dot * cnz;
                  const hl = Math.hypot(other.hx, other.hz) || 1;
                  other.hx /= hl;
                  other.hz /= hl;
                }
              }
              if (vn < -0.5) this.ev("wood_knock", px, pz, { s: -vn });
            }
          }
          continue;
        }
        const dx = b.x - a.x,
          dz = b.z - a.z,
          rs = a.r + b.r,
          d2 = dx * dx + dz * dz;
        if (d2 > (rs + 0.07) * (rs + 0.07)) {
          this.contacts.delete(key);
          continue;
        }
        const touch = d2 < (rs + 0.012) * (rs + 0.012);
        let register = true;
        if (touch && !this.contacts.has(key) && a.kind === "ball" && b.kind === "ball") {
          if (a.color === b.color && a.tier === b.tier) {
            if (a.cool <= 0 && b.cool <= 0) {
              this.merge(a, b, spawn);
              continue;
            }
            register = false;
          } else if (a.color !== b.color) {
            const c = a.color;
            a.color = b.color;
            b.color = c;
            this.stats.swaps++;
            a.hurt = b.hurt = 0.35;
            this.ev("swap", (a.x + b.x) / 2, (a.z + b.z) / 2, { a: a.id, b: b.id, ca: a.color, cb: b.color });
            this.water.bump((a.x + b.x) / 2, (a.z + b.z) / 2, 0.1, 0.3);
          }
        }
        if (d2 >= rs * rs) {
          if (touch && register) this.contacts.add(key);
          continue;
        }
        const d = Math.sqrt(d2) || 1e-6;
        const nx = d > 1e-5 ? dx / d : 1,
          nz = d > 1e-5 ? dz / d : 0;
        const ia = 1 / a.m,
          ib = 1 / b.m,
          pen = rs - d,
          isum = ia + ib;
        a.x -= nx * pen * (ia / isum) * 0.85;
        a.z -= nz * pen * (ia / isum) * 0.85;
        b.x += nx * pen * (ib / isum) * 0.85;
        b.z += nz * pen * (ib / isum) * 0.85;
        const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (vn < 0) {
          if (a.kind === "ball" && b.kind !== "ball") this.markAssist(a, b.kind);
          if (b.kind === "ball" && a.kind !== "ball") this.markAssist(b, a.kind);
          const restitution =
            a.kind === "duck" || b.kind === "duck"
              ? TOOL_RULES.duck.restitution
              : a.kind === "fish" || b.kind === "fish" || a.kind === "sail" || b.kind === "sail"
                ? 0.14
                : 0.55;
          const j2 = (-(1 + restitution) * vn) / isum;
          a.vx -= j2 * ia * nx;
          a.vz -= j2 * ia * nz;
          b.vx += j2 * ib * nx;
          b.vz += j2 * ib * nz;
          // tangential friction transfers spin (billiard-style english)
          const tang = (b.vx - a.vx) * -nz + (b.vz - a.vz) * nx;
          a.wy += ((tang * 0.9) * ib) / isum;
          b.wy += ((tang * 0.9) * ia) / isum;
          if (vn < -0.2) {
            a.vy += Math.min(1.6, -vn * 0.3);
            b.vy += Math.min(1.6, -vn * 0.3);
          }
          if (vn < -0.12 && ((a.kind === "duck" && b.kind === "ball") || (b.kind === "duck" && a.kind === "ball"))) {
            const ball = a.kind === "ball" ? a : b,
              duck = a.kind === "duck" ? a : b;
            this.ev("bounce", ball.x, ball.z, { id: ball.id, source: duck.id, sx: duck.x, sz: duck.z, s: -vn });
          }
          if (vn < -0.7 && !this.contacts.has(key)) {
            this.ev("hit", (a.x + b.x) / 2, (a.z + b.z) / 2, { s: -vn, a: a.id, b: b.id, ka: a.kind, kb: b.kind });
            this.water.bump((a.x + b.x) / 2, (a.z + b.z) / 2, 0.035 * Math.min(-vn, 4), 0.25);
            this.water.addFoam((a.x + b.x) / 2, (a.z + b.z) / 2, 0.35, Math.min(0.6, -vn * 0.1));
          }
        }
        if (register) this.contacts.add(key);
      }
    }
    for (const s of spawn) bs.push(s);
  }

  private collideBuoys() {
    for (const b of this.bodies) {
      if (b.dead || b.sink || (b.kind !== "ball" && b.kind !== "sail")) continue;
      for (let pass = 0; pass < 3; pass++)
        for (let i = 0; i < this.buoys.length; i++) {
          const p = this.buoys[i],
            dx = b.x - p.x,
            dz = b.z - p.z;
          const d = Math.hypot(dx, dz),
            reach = b.r + BUOY_RADIUS;
          if (d >= reach) continue;
          const nx = d > 1e-6 ? dx / d : -1,
            nz = d > 1e-6 ? dz / d : 0;
          b.x = p.x + nx * reach;
          b.z = p.z + nz * reach;
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            b.vx -= 1.5 * vn * nx;
            b.vz -= 1.5 * vn * nz;
            b.wy += (b.vx * -nz + b.vz * nx) * 0.4;
            if (b.kind === "sail") {
              const dot = b.hx * nx + b.hz * nz;
              if (dot < 0) {
                b.hx -= 1.85 * dot * nx;
                b.hz -= 1.85 * dot * nz;
                const hl = Math.hypot(b.hx, b.hz) || 1;
                b.hx /= hl;
                b.hz /= hl;
              }
            }
            if (vn < -0.6) this.ev("buoyhit", p.x, p.z, { s: -vn, i });
          }
        }
    }
  }

  /** Rocks, islets and reed beds are real obstacles: bodies bounce off them like they do off the buoys. */
  private collideTerrain() {
    for (const b of this.bodies) {
      if (b.dead || b.sink || b.air) continue;
      for (let pass = 0; pass < 2; pass++)
        for (const t of this.terrain) {
          const dx = b.x - t.x,
            dz = b.z - t.z,
            d = Math.hypot(dx, dz),
            reach = b.r + t.r * (t.kind === "reeds" ? 0.92 : 0.96);
          if (d >= reach) continue;
          const nx = d > 1e-6 ? dx / d : 1,
            nz = d > 1e-6 ? dz / d : 0;
          b.x = t.x + nx * reach;
          b.z = t.z + nz * reach;
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            const e = t.kind === "reeds" ? 0.25 : 0.55;
            b.vx -= (1 + e) * vn * nx;
            b.vz -= (1 + e) * vn * nz;
            b.wy += (b.vx * -nz + b.vz * nx) * 0.3;
            if (b.kind === "sail") {
              const dot = b.hx * nx + b.hz * nz;
              if (dot < 0) {
                b.hx -= 1.85 * dot * nx;
                b.hz -= 1.85 * dot * nz;
                const hl = Math.hypot(b.hx, b.hz) || 1;
                b.hx /= hl;
                b.hz /= hl;
              }
            }
            if (vn < -0.7) this.ev(t.kind === "reeds" ? "reed_brush" : "terrainhit", b.x - nx * b.r, b.z - nz * b.r, { s: -vn, kind: t.kind });
          }
        }
    }
  }

  private merge(a: Body, b: Body, spawn: Body[]) {
    const m = a.m + b.m;
    const x = (a.x * a.m + b.x * b.m) / m,
      z = (a.z * a.m + b.z * b.m) / m;
    const nt = a.tier + 1;
    const r = radiusOf(nt);
    a.dead = b.dead = true;
    const n = mk(this.nextId++, "ball", x, z, r, massOf(r), Math.pow(r / R1, 0.8));
    n.color = a.color;
    n.tier = nt;
    n.cool = MERGE_COOL;
    n.shelterT = Math.max(a.shelterT, b.shelterT);
    n.vy = 3.4; // the merged ball pops out of the surface and settles back
    n.y = 0.001;
    n.wy = (a.wy + b.wy) * 0.5 + 3;
    for (const k of [...(Object.keys(OBJECTS) as ObjKind[]), "wind" as const]) {
      const expiry = Math.max(a.assisted[k] || 0, b.assisted[k] || 0);
      if (expiry) n.assisted[k] = expiry;
    }
    n.vx = ((a.vx * a.m + b.vx * b.m) / m) * 0.85;
    n.vz = ((a.vz * a.m + b.vz * b.m) / m) * 0.85;
    // Transfer any active drift-anchor tether cleanly onto the merged heavier ball
    for (const o of this.bodies) {
      if (o.kind === "drogue" && !o.dead && o.links.length) {
        const had = o.links.includes(a.id) || o.links.includes(b.id);
        if (had) o.links = [...o.links.filter((id) => id !== a.id && id !== b.id), n.id];
      }
    }
    spawn.push(n);
    this.stats.merges++;
    this.water.bump(x, z, 0.16 + 0.05 * nt, 0.36);
    this.water.addFoam(x, z, r * 1.8, 0.5);
    this.ev("merge", x, z, { tier: nt, color: n.color, id: n.id, a: a.id, b: b.id, r });
  }

  private captures() {
    for (const b of this.bodies) {
      if (b.dead || b.sink || b.kind !== "ball") continue;
      for (let hi = 0; hi < this.holes.length; hi++) {
        const h = this.holes[hi];
        if (b.tier > h.t) continue;
        if (Math.hypot(b.x - h.x, b.z - h.z) >= h.R * 0.8) continue;
        b.sink = 1e-4;
        b.sinkHole = hi;
        b.sa = Math.atan2(b.z - h.z, b.x - h.x);
        b.sr = Math.hypot(b.x - h.x, b.z - h.z);
        this.water.bump(h.x, h.z, -0.14, 0.4);
        if (b.color === h.c) {
          const base = scoreOf(b.tier);
          this.combo = this.clock - this.lastCap <= COMBO_WINDOW ? this.combo + 1 : 1;
          this.lastCap = this.clock;
          const bonus = comboBonus(base, this.combo);
          this.score += base + bonus;
          this.coins += b.tier;
          this.stats.earned += b.tier;
          this.stats.captured++;
          for (const k of Object.keys(b.assisted) as AssistKind[])
            if ((b.assisted[k] || 0) >= this.tick) this.stats.assists[k] = (this.stats.assists[k] || 0) + 1;
          this.stats.maxTier = Math.max(this.stats.maxTier, b.tier);
          this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
          b.sinkOk = true;
          if (b.shelterT >= 1.2) this.stats.lee++;
          this.ev("capture", h.x, h.z, { ok: true, color: b.color, tier: b.tier, pts: base + bonus, bonus, combo: this.combo, id: b.id, coins: b.tier, hole: hi });
        } else {
          this.stats.lost++;
          this.stats.wrong++;
          this.ev("capture", h.x, h.z, { ok: false, color: b.color, tier: b.tier, pts: 0, combo: this.combo, id: b.id, hole: hi });
        }
        break;
      }
    }
  }

  private cleanup() {
    for (const b of this.bodies) {
      if (b.dead) continue;
      if (b.sink >= 1) {
        b.dead = true;
        continue;
      }
      if (b.kind === "ball" && !b.sink && ((this.lv.drain !== undefined && zoneSd(this.lv.zone,b.x,b.z) > this.lv.drain) || Math.abs(b.x) > HX + 0.4 || Math.abs(b.z - GRID.cz) > HZ + 0.4)) {
        b.dead = true;
        this.stats.lost++;
        this.ev("drift", b.x, b.z, { id: b.id });
      }
    }
    this.bodies = this.bodies.filter((b) => !b.dead);
    if (this.combo > 0 && this.clock - this.lastCap > COMBO_WINDOW) {
      this.combo = 0;
      this.ev("combo0", 0, 0);
    }
  }

  private busy() {
    if (this.air.length || this.fields.length) return true;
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
    if (alive.length === 0 && !busy) {
      if (this.endT === 0 && this.lv.finale && this.score >= this.lv.minScore) this.ev("finale_exhale", 0, 0);
      this.endT += DT;
      if (this.endT > (this.lv.finale ? 3.4 : 0.9)) this.end();
      return;
    }
    this.endT = 0;
    const inside = alive.some((b) => zoneSd(this.lv.zone, b.x, b.z) <= 0.1);
    if (alive.length > 0 && !inside) {
      this.graceT += DT;
      this.adrift = Math.max(0, GRACE - this.graceT);
      if (this.graceT > GRACE && !busy) this.end();
    } else {
      this.graceT = 0;
      this.adrift = 0;
    }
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
      case "clear": return this.aliveBalls().length === 0 && this.air.every((a) => a.kind !== "ball");
      case "object": return (s.used[c.kind] || 0) >= c.v;
      case "assist": return (s.assists[c.kind] || 0) >= c.v;
      case "assists": return (Object.entries(s.assists).reduce((n, [k, v]) => n + (k === "wind" ? 0 : v || 0), 0)) >= c.v;
      case "lee": return s.lee >= c.v;
      case "gift": return s.gifts >= c.v;
    }
    return false;
  }

  private end() {
    this.phase = "end";
    const st = this.lv.stars.map((cs) => cs.every((c) => this.evalCond(c)));
    st[0] = st[0] && this.score >= this.lv.minScore;
    st[1] = st[0] && st[1];
    st[2] = st[1] && st[2];
    const pass = st[0];
    this.result = {
      score: this.score,
      stars: st,
      count: pass ? st.filter(Boolean).length : 0,
      pass,
      stats: { ...this.stats, used: { ...this.stats.used }, assists: { ...this.stats.assists } },
      coins: this.coins,
      timeLeft: this.timeLeft,
    };
    this.ev("end", 0, 0, { pass });
  }

  /** Advance by wall-clock seconds using fixed ticks (frame-rate independent). */
  advance(dt: number, pre?: () => void) {
    this.acc += Math.min(dt, 0.1);
    let n = 0;
    while (this.acc >= DT && n < 4) {
      pre?.();
      this.step();
      this.acc -= DT;
      n++;
    }
    if (n >= 4) this.acc = 0;
    return n;
  }
}
