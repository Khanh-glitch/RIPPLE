// Deterministic fixed-timestep game world: bodies, rules, scoring, objects, end conditions.
// No DOM / three dependency. Rendering and audio only consume `events` and read state.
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
  type Cond,
  type LevelDef,
  type ObjKind,
} from "./defs";
import { HX, HZ, GRID, Water } from "./water";

export const TAP_A = 0.55;
export const TAP_S = 0.3;
export const TUNE = { G: 12, GD: 90 }; // G: slope force, GD: wave-momentum (radiation pressure ~ amplitude^2, always along propagation)
const DRAG1 = 0.9,
  DRAG2 = 0.28; // linear + quadratic hydrodynamic drag
const VMAX = 6; // speed cap: 7*DT*2 < min contact distance => no tunnelling at the fixed tick
const MERGE_COOL = 0.2;
const SINK_T = 0.75;
const GRACE = 6;
const SETTLE_MAX = 5;

export type BodyKind = "ball" | "duck" | "sponge" | "bomb" | "fish" | "frog";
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
  assisted: Partial<Record<ObjKind, number>>;
  cool: number;
  sink: number;
  sinkHole: number;
  sinkOk: boolean;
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
  air: boolean;
  sx: number;
  sz: number;
  tx: number;
  tz: number;
}
export interface ToolField {
  kind: "bowling";
  x: number;
  z: number;
  age: number;
  burst: boolean;
}
export interface Falling {
  id: number;
  kind: ObjKind;
  x: number;
  z: number;
  t: number;
  T: number;
  hx: number;
  hz: number;
  targetId: number;
  goalX: number;
  goalZ: number;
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
export interface Action {
  tick: number;
  k: "tap" | "use" | "aim" | ObjKind;
  id?: number;
  x: number;
  z: number;
}
export interface Stats {
  used: Partial<Record<ObjKind, number>>;
  assists: Partial<Record<ObjKind, number>>;
  captured: number;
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

function mk(
  id: number,
  kind: BodyKind,
  x: number,
  z: number,
  r: number,
  m: number,
  sf: number,
): Body {
  return {
    id,
    kind,
    x,
    z,
    vx: 0,
    vz: 0,
    r,
    m,
    sf,
    color: 0,
    tier: 1,
    assisted: {},
    cool: 0,
    sink: 0,
    sinkHole: -1,
    sinkOk: false,
    dead: false,
    age: 0,
    life: 0,
    fuse: 0,
    hx: 0,
    hz: 1,
    anchored: true,
    stored: 0,
    release: 0,
    goalX: x,
    goalZ: z,
    targetId: 0,
    hops: 0,
    st: 0,
    air: false,
    sx: x,
    sz: z,
    tx: x,
    tz: z,
  };
}

export class World {
  lv!: LevelDef;
  water!: Water;
  bodies: Body[] = [];
  buoys: { x: number; z: number }[] = [];
  falling: Falling[] = [];
  fields: ToolField[] = [];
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
    used: {},
    assists: {},
    captured: 0,
    lost: 0,
    wrong: 0,
    merges: 0,
    swaps: 0,
    maxTier: 0,
    maxCombo: 0,
    spent: 0,
    earned: 0,
  };
  events: Ev[] = [];
  contacts = new Set<number>();
  nextId = 1;
  sandbox = false;
  result: Result | null = null;
  actions: Action[] = [];
  adrift = 0;

  constructor(lv?: LevelDef, sandbox = false) {
    if (!lv) return;
    this.buoys = buoyPoints(lv.zone);
    this.lv = lv;
    this.sandbox = sandbox;
    this.water = new Water();
    this.coins = lv.budget;
    for (const b of lv.balls) this.addBall(b.x, b.z, b.c, b.t);
    this.holes = lv.holes.map((h) => ({ ...h, R: holeRadius(h.t) }));
  }

  clone(): World {
    const w = new World();
    Object.assign(w, this);
    w.water = this.water.clone();
    w.bodies = this.bodies.map((b) => ({ ...b, assisted: { ...b.assisted } }));
    w.fields = this.fields.map((f) => ({ ...f }));
    w.falling = this.falling.map((f) => ({ ...f }));
    w.stats = {
      ...this.stats,
      used: { ...this.stats.used },
      assists: { ...this.stats.assists },
    };
    w.events = [];
    w.actions = [];
    w.contacts = new Set(this.contacts);
    return w;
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
    const b = mk(
      this.nextId++,
      "ball",
      x,
      z,
      r,
      massOf(r),
      Math.pow(r / R1, 0.8),
    );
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
  private canAct(x: number, z: number) {
    return this.canDrop(x, z);
  }
  // The visible pond is inside the simulated field, including outer water.
  canDrop(x: number, z: number) {
    return (
      this.phase === "run" &&
      Number.isFinite(x) &&
      Number.isFinite(z) &&
      Math.abs(x - GRID.cx) <= HX - 0.2 &&
      Math.abs(z - GRID.cz) <= HZ - 0.2
    );
  }
  tap(x: number, z: number) {
    if (!this.canAct(x, z)) {
      if (this.phase === "run") this.ev("badtap", x, z);
      return false;
    }
    this.started = true;
    this.actions.push({ tick: this.tick, k: "tap", x, z });
    this.water.bump(x, z, TAP_A, TAP_S);
    this.ev("tap", x, z);
    return true;
  }
  precisionTarget(x: number, z: number) {
    return (
      this.aliveBalls()
        .filter(
          (b) => Math.hypot(b.x - x, b.z - z) < b.r + TOOL_RULES.pebble.reach,
        )
        .sort(
          (a, b) =>
            Math.hypot(a.x - x, a.z - z) / (a.r + TOOL_RULES.pebble.reach) -
              Math.hypot(b.x - x, b.z - z) / (b.r + TOOL_RULES.pebble.reach) ||
            a.id - b.id,
        )[0] || null
    );
  }
  planTool(kind: ObjKind, x: number, z: number) {
    const n =
        kind === "pebble" ? this.precisionTarget(x, z) : this.nearestBall(x, z),
      dx = n ? n.x - x : 1,
      dz = n ? n.z - z : 0,
      d = Math.hypot(dx, dz);
    const hx = d > 0.001 ? dx / d : 1,
      hz = d > 0.001 ? dz / d : 0;
    const target =
      kind === "pebble" && n && d > n.r + TOOL_RULES.pebble.reach ? null : n;
    return {
      hx,
      hz,
      targetId: target?.id || 0,
      goalX: (n?.x ?? x) + hx * 1.2,
      goalZ: (n?.z ?? z) + hz * 1.2,
    };
  }
  pickTool(x: number, z: number) {
    if (!Number.isFinite(x + z) || this.phase !== "run") return null;
    return (
      this.bodies
        .filter(
          (b) =>
            b.kind !== "ball" &&
            !b.dead &&
            !b.sink &&
            Math.hypot(b.x - x, b.z - z) < b.r + 0.14,
        )
        .sort(
          (a, b) =>
            Math.hypot(a.x - x, a.z - z) / a.r -
              Math.hypot(b.x - x, b.z - z) / b.r || a.id - b.id,
        )[0] || null
    );
  }
  use(x: number, z: number) {
    const b = this.pickTool(x, z);
    if (!b || !(b.kind === "duck" || b.kind === "sponge" || b.kind === "bomb"))
      return false;
    this.started = true;
    this.actions.push({ tick: this.tick, k: "use", x, z, id: b.id });
    if (b.kind === "duck") {
      b.anchored = !b.anchored;
      b.m = b.anchored ? 8 : 1.8;
      b.sf = b.anchored ? 6 : 1.7;
      if (b.anchored) {
        b.sx = b.x;
        b.sz = b.z;
      }
      this.ev("anchor", b.x, b.z, { on: b.anchored, id: b.id });
    }
    if (b.kind === "bomb") b.fuse = 0;
    if (b.kind === "sponge") {
      if (b.stored >= TOOL_RULES.sponge.minimum && b.release <= 0) {
        const charge = b.stored;
        b.stored = 0;
        b.release = TOOL_RULES.sponge.release;
        this.water.bump(b.x, b.z, 0.18 + charge * 0.45, 0.4 + charge * 0.4);
        for (const ball of this.aliveBalls())
          if (Math.hypot(ball.x - b.x, ball.z - b.z) < TOOL_RULES.sponge.radius)
            this.markAssist(ball, "sponge");
        this.ev("squeeze", b.x, b.z, { charge });
      } else this.ev("dry", b.x, b.z);
    }
    return true;
  }
  aim(id: number, x: number, z: number) {
    const b = this.bodies.find(
      (b) =>
        b.id === id &&
        !b.dead &&
        !b.sink &&
        (b.kind === "fish" || b.kind === "frog"),
    );
    if (!b || !this.canDrop(x, z) || Math.hypot(x - b.x, z - b.z) < 0.15)
      return false;
    this.started = true;
    const d = Math.hypot(x - b.x, z - b.z);
    b.hx = (x - b.x) / d;
    b.hz = (z - b.z) / d;
    b.targetId = 0;
    b.goalX = x;
    b.goalZ = z;
    if (b.kind === "frog" && !b.air) b.st = Math.min(b.st, 0.1);
    this.actions.push({ tick: this.tick, k: "aim", id, x, z });
    this.ev("aim", b.x, b.z, { kind: b.kind, tx: x, tz: z });
    return true;
  }
  applyAction(a: Action) {
    return a.k === "tap"
      ? this.tap(a.x, a.z)
      : a.k === "use"
        ? this.use(a.x, a.z)
        : a.k === "aim"
          ? this.aim(a.id || 0, a.x, a.z)
          : this.drop(a.k, a.x, a.z);
  }
  drop(kind: ObjKind, x: number, z: number) {
    const def = OBJECTS[kind];
    if (
      !this.canDrop(x, z) ||
      this.coins < def.cost ||
      !this.lv.objects.includes(kind)
    ) {
      this.ev("badtap", x, z);
      return false;
    }
    this.started = true;
    this.coins -= def.cost;
    this.stats.spent += def.cost;
    this.actions.push({ tick: this.tick, k: kind, x, z });
    this.falling.push({
      id: this.nextId++,
      kind,
      x,
      z,
      t: 0,
      T: def.fall,
      ...this.planTool(kind, x, z),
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
    this.updateFalling();
    this.updateObjects();
    this.updateFields();
    this.integrate();
    this.water.step();
    this.collide();
    this.collideBuoys();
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

  private markAssist(b: Body, kind: ObjKind) {
    if (b.kind === "ball") b.assisted[kind] = this.tick + 60 * 8;
  }

  private land(f: Falling) {
    const { x, z } = f;
    const w = this.water;
    this.ev("land", x, z, { kind: f.kind });
    this.stats.used[f.kind] = (this.stats.used[f.kind] || 0) + 1;
    switch (f.kind) {
      case "pebble": {
        w.bump(x, z, TOOL_RULES.pebble.wave, TOOL_RULES.pebble.width);
        const target = this.precisionTarget(x, z);
        if (
          target &&
          Math.hypot(target.x - x, target.z - z) <
            target.r + TOOL_RULES.pebble.reach
        ) {
          const dx = target.x - x,
            dz = target.z - z,
            d = Math.hypot(dx, dz),
            nx = d > 0.001 ? dx / d : 1,
            nz = d > 0.001 ? dz / d : 0;
          const impulse = TOOL_RULES.pebble.strike / Math.sqrt(target.sf);
          target.vx += nx * impulse;
          target.vz += nz * impulse;
          this.markAssist(target, "pebble");
          this.ev("bonk", target.x, target.z, { id: target.id, sx: x, sz: z });
        }
        break;
      }
      case "bowling":
        w.bump(x, z, -0.8, 0.9);
        this.fields.push({ kind: "bowling", x, z, age: 0, burst: false });
        break;
      default: {
        const d = OBJECTS[f.kind];
        w.bump(x, z, 0.22, 0.28);
        const kind: BodyKind =
          f.kind === "bomb"
            ? "bomb"
            : f.kind === "duck"
              ? "duck"
              : f.kind === "sponge"
                ? "sponge"
                : f.kind === "fish"
                  ? "fish"
                  : "frog";
        const sf =
          kind === "duck"
            ? 6
            : kind === "sponge"
              ? 7
              : kind === "bomb"
                ? 1.4
                : 4;
        const b = mk(
          f.id,
          kind,
          x,
          z,
          d.r,
          kind === "duck"
            ? 8
            : kind === "sponge"
              ? 8
              : kind === "bomb"
                ? 1.2
                : kind === "fish"
                  ? 8
                  : 2.5,
          sf,
        );
        if (kind === "bomb") b.fuse = TOOL_RULES.bomb.fuse;
        if (kind === "sponge") b.life = TOOL_RULES.sponge.life;
        if (kind === "fish" || kind === "frog") {
          b.hx = f.hx;
          b.hz = f.hz;
          b.targetId = f.targetId;
          b.goalX = f.goalX;
          b.goalZ = f.goalZ;
        }
        if (kind === "fish") b.life = TOOL_RULES.fish.life;
        if (kind === "frog") {
          b.st = 0.25;
          b.hops = 0;
        }
        this.bodies.push(b);
        // shove balls already under the landing spot out of the way
        for (const o of this.bodies) {
          if (o === b || o.dead || o.sink) continue;
          const dd = Math.hypot(o.x - x, o.z - z);
          if (dd < o.r + b.r) {
            const nx = (o.x - x) / (dd || 1),
              nz = (o.z - z) / (dd || 1);
            o.vx += nx * 1.2;
            o.vz += nz * 1.2;
            this.markAssist(o, f.kind);
          }
        }
      }
    }
  }

  private updateObjects() {
    for (const b of this.bodies) {
      if (b.dead || b.kind === "ball") continue;
      b.age += DT;
      if ((b.kind === "duck" && b.anchored) || b.kind === "sponge") {
        const rule = TOOL_RULES[b.kind];
        b.vx += ((b.sx - b.x) * rule.anchor - b.vx * rule.damping) * DT;
        b.vz += ((b.sz - b.z) * rule.anchor - b.vz * rule.damping) * DT;
      }
      if (b.kind === "bomb") {
        b.fuse -= DT;
        if (b.fuse <= 0) {
          const surfaceY = this.water.sample(this.water.h, b.x, b.z);
          this.water.bump(b.x, b.z, 0.65, 0.7);
          this.radialKick(
            b.x,
            b.z,
            TOOL_RULES.bomb.radius,
            TOOL_RULES.bomb.blast,
            "bomb",
            b.id,
          );
          for (const other of this.bodies)
            if (
              other !== b &&
              !other.dead &&
              other.kind === "bomb" &&
              Math.hypot(other.x - b.x, other.z - b.z) < TOOL_RULES.bomb.radius
            ) {
              const oldFuse = other.fuse;
              other.fuse = Math.min(other.fuse, TOOL_RULES.bomb.chain);
              this.ev("prime", other.x, other.z, {
                id: other.id,
                source: b.id,
                sx: b.x,
                sz: b.z,
                oldFuse,
                delay: other.fuse,
                sourceY: surfaceY,
                tick: this.tick,
              });
            }
          this.ev("explode", b.x, b.z, { id: b.id, tick: this.tick, surfaceY });
          b.dead = true;
        }
      } else if (b.kind === "sponge") {
        b.life -= DT;
        b.release = Math.max(0, b.release - DT);
        if (b.release <= 0) {
          let absorbed = 0;
          for (const [dx, dz] of [
            [0, 0],
            [1.2, 0],
            [-1.2, 0],
            [0, 1.2],
            [0, -1.2],
          ])
            absorbed +=
              Math.abs(this.water.sample(this.water.v, b.x + dx, b.z + dz)) *
                60 +
              Math.abs(this.water.sample(this.water.h, b.x + dx, b.z + dz));
          b.stored = Math.min(
            TOOL_RULES.sponge.capacity,
            b.stored + (absorbed / 5) * DT * TOOL_RULES.sponge.refill,
          );
          this.water.absorb(
            b.x,
            b.z,
            TOOL_RULES.sponge.radius,
            TOOL_RULES.sponge.absorb,
          );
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
          this.ev("vanish", b.x, b.z, { kind: "sponge" });
        }
      } else if (b.kind === "fish") {
        b.life -= DT;
        const ahead = (o: Body) => {
          const dx = o.x - b.x,
            dz = o.z - b.z;
          return (
            o.kind === "ball" &&
            !o.dead &&
            !o.sink &&
            dx * b.hx + dz * b.hz > -0.1 &&
            Math.abs(dx * b.hz - dz * b.hx) < 1.1
          );
        };
        let target = this.bodies.find((o) => o.id === b.targetId && ahead(o));
        if (!target) {
          target = this.aliveBalls()
            .filter(ahead)
            .filter((o) => Math.hypot(o.x - b.x, o.z - b.z) < 3.5)
            .sort(
              (a, c) =>
                Math.hypot(a.x - b.x, a.z - b.z) -
                Math.hypot(c.x - b.x, c.z - b.z),
            )[0];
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
          if (
            d < b.r + target.r + rule.reach &&
            (target.x - b.x) * b.hx + (target.z - b.z) * b.hz > -0.1
          ) {
            const forward = target.vx * b.hx + target.vz * b.hz;
            const push =
              Math.max(0, rule.speed - forward) *
              (1 - Math.exp((-DT * rule.motor) / Math.sqrt(target.sf)));
            target.vx += b.hx * push;
            target.vz += b.hz * push;
            this.markAssist(target, "fish");
          }
        }
        const speed = Math.hypot(desiredX, desiredZ),
          limit = Math.min(1, 3.8 / (speed || 1));
        b.vx = desiredX * limit;
        b.vz = desiredZ * limit;
        if (b.life <= 0) {
          b.dead = true;
          this.ev("vanish", b.x, b.z, { kind: "fish" });
        }
      } else if (b.kind === "frog") {
        if (b.air) {
          b.st += DT;
          const p = Math.min(1, b.st / 0.5);
          b.x = b.sx + (b.tx - b.sx) * p;
          b.z = b.sz + (b.tz - b.sz) * p;
          if (p >= 1) {
            b.air = false;
            b.st = 0.4;
            b.hops++;
            this.water.bump(b.x, b.z, TOOL_RULES.frog.wave, 0.38);
            this.radialKick(
              b.x,
              b.z,
              TOOL_RULES.frog.reach,
              TOOL_RULES.frog.kick,
              "frog",
              b.id,
            );
            this.ev("hop", b.x, b.z, { id: b.id, n: b.hops });
          }
        } else {
          b.st -= DT;
          if (b.st <= 0) {
            if (b.hops >= TOOL_RULES.frog.hops) {
              b.dead = true;
              this.ev("vanish", b.x, b.z, { kind: "frog" });
              continue;
            }
            const dx = b.goalX - b.x,
              dz = b.goalZ - b.z,
              d = Math.hypot(dx, dz);
            const step = Math.min(
                TOOL_RULES.frog.jump,
                d / Math.max(1, TOOL_RULES.frog.hops - b.hops),
              ),
              ux = d > 0.001 ? dx / d : b.hx,
              uz = d > 0.001 ? dz / d : b.hz;
            b.air = true;
            b.st = 0;
            b.sx = b.x;
            b.sz = b.z;
            b.tx = b.x + ux * step;
            b.tz = b.z + uz * step;
            b.hx = ux;
            b.hz = uz;
            this.ev("jump", b.x, b.z, { id: b.id });
          }
        }
      }
    }
  }

  private radialKick(
    x: number,
    z: number,
    radius: number,
    power: number,
    kind: ObjKind,
    source = 0,
  ) {
    for (const o of this.bodies) {
      if (
        o.id === source ||
        o.dead ||
        o.sink ||
        o.air ||
        (kind !== "bomb" && o.kind !== "ball")
      )
        continue;
      const dx = o.x - x,
        dz = o.z - z,
        d = Math.hypot(dx, dz);
      if (d >= radius) continue;
      const speed = (power * (1 - d / radius)) / Math.sqrt(o.sf),
        nx = d > 0.0001 ? dx / d : 1,
        nz = d > 0.0001 ? dz / d : 0;
      o.vx += nx * speed;
      o.vz += nz * speed;
      this.markAssist(o, kind);
      if (o.kind === "ball")
        this.ev("toolforce", o.x, o.z, {
          id: o.id,
          kind,
          sx: x,
          sz: z,
          ix: nx * speed,
          iz: nz * speed,
          tick: this.tick,
        });
    }
  }
  private updateFields() {
    const rule = TOOL_RULES.bowling;
    for (const field of this.fields) {
      field.age += DT;
      if (!field.burst && field.age >= rule.gather) {
        field.burst = true;
        this.water.bump(field.x, field.z, rule.rebound, 0.85);
        this.ev("rebound", field.x, field.z);
      }
      if (!field.burst) this.water.absorb(field.x, field.z, rule.radius, 0.04);
      if (!field.burst)
        for (const b of this.aliveBalls()) {
          const dx = field.x - b.x,
            dz = field.z - b.z,
            d = Math.hypot(dx, dz);
          if (d >= rule.radius || d < 0.001) continue;
          const force =
              (rule.pull * (1 - d / rule.radius) * DT) / Math.sqrt(b.sf),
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
      if (b.sink > 0) {
        b.sink += DT / SINK_T;
        const h = this.holes[b.sinkHole];
        const k = 1 - Math.pow(0.001, DT);
        b.x += (h.x - b.x) * k;
        b.z += (h.z - b.z) * k;
        b.vx = b.vz = 0;
        continue;
      }
      if (b.air) continue;
      if (b.kind !== "fish" && b.kind !== "frog") {
        const r = b.r * 0.6;
        const smp = (a: Float32Array) =>
          a === null
            ? 0
            : w.sample(a, b.x, b.z) * 0.4 +
              (w.sample(a, b.x + r, b.z) +
                w.sample(a, b.x - r, b.z) +
                w.sample(a, b.x, b.z + r) +
                w.sample(a, b.x, b.z - r)) *
                0.15;
        const gx = smp(w.gx),
          gz = smp(w.gz),
          vh = smp(w.v) * 60;
        const lim = (a: number) => 30 * Math.tanh(a / 30); // soft acceleration cap: near-field taps stay readable
        const kx = lim(TUNE.G * gx + TUNE.GD * vh * gx),
          kz = lim(TUNE.G * gz + TUNE.GD * vh * gz);
        b.vx -= (kx * DT) / b.sf;
        b.vz -= (kz * DT) / b.sf;
        if (mods)
          for (const m of mods) {
            b.vx += (m.x * DT) / b.sf;
            b.vz += (m.z * DT) / b.sf;
          }
        if (b.kind === "ball") {
          // hole rim: gentle local slope toward the centre, only for balls that fit (no pull from afar)
          for (const h of this.holes) {
            if (b.tier > h.t) continue;
            const dx = h.x - b.x,
              dz = h.z - b.z,
              d = Math.hypot(dx, dz);
            if (d < h.R && d > 1e-4) {
              const k = 2.2 * (1 - d / h.R);
              b.vx += (dx / d) * k * DT * 6;
              b.vz += (dz / d) * k * DT * 6;
            }
          }
        }
        const sp = Math.hypot(b.vx, b.vz);
        const f = Math.exp(
          -((DRAG1 + DRAG2 * sp) / Math.sqrt(Math.max(0.6, b.r / R1))) * DT,
        );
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
      // two-way coupling: a moving body shoves water ahead and leaves a trough behind (also brakes it via the slope)
      const sp = Math.hypot(b.vx, b.vz);
      if (sp > 0.4 && !(b.kind === "sponge")) {
        const ux = b.vx / sp,
          uz = b.vz / sp,
          a = 0.0055 * Math.min(sp, 4) * b.r;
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
        if (
          touch &&
          !this.contacts.has(key) &&
          a.kind === "ball" &&
          b.kind === "ball"
        ) {
          if (a.color === b.color && a.tier === b.tier) {
            if (a.cool <= 0 && b.cool <= 0) {
              this.merge(a, b, spawn);
              continue;
            }
            register = false; // cooling down: re-trigger later, still physically collide
          } else if (a.color !== b.color) {
            const c = a.color;
            a.color = b.color;
            b.color = c;
            this.stats.swaps++;
            this.ev("swap", (a.x + b.x) / 2, (a.z + b.z) / 2, {
              a: a.id,
              b: b.id,
              ca: a.color,
              cb: b.color,
            });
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
          if (a.kind === "ball" && b.kind !== "ball")
            this.markAssist(a, b.kind);
          if (b.kind === "ball" && a.kind !== "ball")
            this.markAssist(b, a.kind);
          const restitution =
            a.kind === "duck" || b.kind === "duck"
              ? TOOL_RULES.duck.restitution
              : a.kind === "fish" || b.kind === "fish"
                ? 0.08
                : 0.55;
          const j2 = (-(1 + restitution) * vn) / isum;
          a.vx -= j2 * ia * nx;
          a.vz -= j2 * ia * nz;
          b.vx += j2 * ib * nx;
          b.vz += j2 * ib * nz;
          // A shallow contact can be registered before penetration, so `hit` is not a reliable bumper cue.
          if (
            vn < -0.12 &&
            ((a.kind === "duck" && b.kind === "ball") ||
              (b.kind === "duck" && a.kind === "ball"))
          ) {
            const ball = a.kind === "ball" ? a : b,
              duck = a.kind === "duck" ? a : b;
            this.ev("bounce", ball.x, ball.z, {
              id: ball.id,
              source: duck.id,
              sx: duck.x,
              sz: duck.z,
              vx: ball.vx,
              vz: ball.vz,
              s: -vn,
              ix: (duck === a ? -nx : nx) * j2,
              iz: (duck === a ? -nz : nz) * j2,
            });
          }
          if (vn < -0.7 && !this.contacts.has(key)) {
            this.ev("hit", (a.x + b.x) / 2, (a.z + b.z) / 2, {
              s: -vn,
              a: a.id,
              b: b.id,
              ka: a.kind,
              kb: b.kind,
            });
            this.water.bump(
              (a.x + b.x) / 2,
              (a.z + b.z) / 2,
              0.035 * Math.min(-vn, 4),
              0.25,
            );
          }
        }
        if (register) this.contacts.add(key);
      }
    }
    for (const s of spawn) bs.push(s);
  }

  private collideBuoys() {
    for (const b of this.bodies) {
      if (b.dead || b.sink || b.kind !== "ball") continue;
      // Adjacent float contacts are solved together; no hidden zone wall or water mask.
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
          b.x = p.x + nx * (reach + 0.001);
          b.z = p.z + nz * (reach + 0.001);
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            b.vx -= 1.55 * vn * nx;
            b.vz -= 1.55 * vn * nz;
            if (vn < -0.3) {
              this.ev("buoy", p.x, p.z, { index: i, s: -vn, nx, nz });
              this.water.bump(p.x, p.z, Math.min(0.055, -vn * 0.015), 0.22);
            }
          }
        }
    }
  }

  private merge(a: Body, b: Body, spawn: Body[]) {
    a.dead = b.dead = true;
    const nt = a.tier + 1,
      m = a.m + b.m;
    const x = (a.x * a.m + b.x * b.m) / m,
      z = (a.z * a.m + b.z * b.m) / m;
    const r = radiusOf(nt);
    const n = mk(
      this.nextId++,
      "ball",
      x,
      z,
      r,
      massOf(r),
      Math.pow(r / R1, 0.8),
    );
    n.color = a.color;
    n.tier = nt;
    n.cool = MERGE_COOL;
    for (const k of Object.keys(OBJECTS) as ObjKind[]) {
      const expiry = Math.max(a.assisted[k] || 0, b.assisted[k] || 0);
      if (expiry) n.assisted[k] = expiry;
    }
    n.vx = ((a.vx * a.m + b.vx * b.m) / m) * 0.85;
    n.vz = ((a.vz * a.m + b.vz * b.m) / m) * 0.85;
    spawn.push(n);
    this.stats.merges++;
    this.water.bump(x, z, 0.16 + 0.05 * nt, 0.36);
    this.ev("merge", x, z, {
      tier: nt,
      color: n.color,
      id: n.id,
      a: a.id,
      b: b.id,
    });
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
        this.water.bump(h.x, h.z, -0.14, 0.4);
        if (b.color === h.c) {
          const base = scoreOf(b.tier);
          this.combo =
            this.clock - this.lastCap <= COMBO_WINDOW ? this.combo + 1 : 1;
          this.lastCap = this.clock;
          const bonus = comboBonus(base, this.combo);
          this.score += base + bonus;
          this.coins += b.tier;
          this.stats.earned += b.tier;
          this.stats.captured++;
          for (const k of Object.keys(b.assisted) as ObjKind[])
            if ((b.assisted[k] || 0) >= this.tick)
              this.stats.assists[k] = (this.stats.assists[k] || 0) + 1;
          this.stats.maxTier = Math.max(this.stats.maxTier, b.tier);
          this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
          b.sinkOk = true;
          this.ev("capture", h.x, h.z, {
            ok: true,
            color: b.color,
            tier: b.tier,
            pts: base + bonus,
            bonus,
            combo: this.combo,
            id: b.id,
            coins: b.tier,
          });
        } else {
          this.stats.lost++;
          this.stats.wrong++;
          this.ev("capture", h.x, h.z, {
            ok: false,
            color: b.color,
            tier: b.tier,
            pts: 0,
            combo: this.combo,
            id: b.id,
          });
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
      if (
        b.kind === "ball" &&
        !b.sink &&
        (Math.abs(b.x) > HX + 0.4 || Math.abs(b.z - GRID.cz) > HZ + 0.4)
      ) {
        b.dead = true;
        this.stats.lost++;
        this.ev("drift", b.x, b.z, { id: b.id });
      }
    }
    this.bodies = this.bodies.filter(
      (b) => !b.dead || (b.kind === "ball" && false),
    );
    if (this.combo > 0 && this.clock - this.lastCap > COMBO_WINDOW) {
      this.combo = 0;
      this.ev("combo0", 0, 0);
    }
  }

  private busy() {
    if (this.falling.length || this.fields.length) return true;
    for (const b of this.bodies) {
      if (b.dead) continue;
      if (b.kind === "bomb" || b.kind === "fish" || b.kind === "frog")
        return true;
      if (b.kind === "ball" && (b.sink || b.cool > 0)) return true;
    }
    return false;
  }

  private checkEnd() {
    if (this.phase === "end") return;
    const alive = this.aliveBalls();
    const busy = this.busy();
    if (this.phase === "settle") {
      const moving = alive.some(
        (b) => Math.hypot(b.vx, b.vz) > 0.3 && this.inZone(b.x, b.z),
      );
      if (this.settleT >= SETTLE_MAX || (!busy && !moving)) this.end();
      return;
    }
    if (!this.started) return;
    if (alive.length === 0 && !busy) {
      this.endT += DT;
      if (this.endT > 0.9) this.end();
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
      case "score":
        return this.score >= c.v;
      case "tier":
        return s.maxTier >= c.v;
      case "combo":
        return s.maxCombo >= c.v;
      case "noloss":
        return (
          s.lost === 0 &&
          (this.phase !== "end" || this.aliveBalls().length === 0)
        );
      case "budget":
        return this.coins >= c.v;
      case "merges":
        return s.merges >= c.v;
      case "swaps":
        return s.swaps >= c.v;
      case "time":
        return this.lv.time - this.time >= c.v;
      case "clear":
        return this.aliveBalls().length === 0;
      case "object":
        return (s.used[c.kind] || 0) >= c.v;
      case "assist":
        return (s.assists[c.kind] || 0) >= c.v;
    }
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
      stats: {
        ...this.stats,
        used: { ...this.stats.used },
        assists: { ...this.stats.assists },
      },
      coins: this.coins,
      timeLeft: this.timeLeft,
    };
    this.ev("end", 0, 0, { pass });
  }

  /** Advance by wall-clock seconds using fixed ticks (frame-rate independent). Returns ticks run. */
  private acc = 0;
  advance(dt: number, pre?: () => void) {
    this.acc += Math.min(dt, 0.1);
    let n = 0;
    while (this.acc >= DT && n < 6) {
      pre?.();
      this.step();
      this.acc -= DT;
      n++;
    }
    return n;
  }
}
