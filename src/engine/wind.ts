// Wind field v1 — a spatial, time-varying air flow shared by the simulation, the water renderer, audio and the HUD.
// It is deliberately independent of any chapter: a level only supplies data (WindDef + TerrainDef).
//
// Physical model (scaled for play):
//  * a base flow whose speed/direction follow keyed envelopes;
//  * travelling gust fronts (sharp leading edge, long tail) that sweep across the lake and may be confined to a lane;
//  * streams: regions with their own direction (cross-winds, channelled flow), blended with a soft edge;
//  * frozen-turbulence: value noise advected by the mean flow, so ruffles are carried downwind;
//  * wind shadow: obstacles (rocks, islets, reed beds and light floating toys) remove momentum behind them and
//    leave a turbulent wake at their flanks;
//  * fetch: distance travelled over open water since the last obstruction; wave growth saturates as 1 - exp(-F/F0).
// The result is sampled on a coarse grid. The same grid is uploaded to the GPU as a texture, so the surface the
// player sees is shaded by exactly the air the simulation uses.
import { zoneSd, type GustDef, type LevelDef, type TerrainDef, type WindDef } from "./defs";
import { GRID, HX, OX } from "./water";

export const WIND_Z0 = GRID.cz - 15;
export const WIND_W = 2 * HX;
export const WIND_H = 30;
export const WN = 64;
export const WZ = 82;
const CX = WIND_W / WN;
const CZ = WIND_H / WZ;
/** Tuning surface for wave forcing (exported so headless calibration can sweep it). */
export const WIND_TUNE = { gain: 0.000019, power: 1 };
const GUST_L0 = 14;
const FETCH_F0 = 4.2;

/** Shelter strength and wake length (in obstacle radii) per landscape kind. */
export const SHELTER = {
  rock: { s: 0.95, len: 6.0 },
  isle: { s: 0.97, len: 7.0 },
  reeds: { s: 0.74, len: 4.4 },
  driftwood: { s: 0.82, len: 5.2 },
  toy: { s: 0.42, len: 3.6 },
} as const;

export interface Obstacle {
  x: number;
  z: number;
  r: number;
  s: number;
  len: number;
  /** Optional oriented baffle / log half-width perpendicular to normal (nx, nz). */
  hw?: number;
  nx?: number;
  nz?: number;
  /** 0..1 aerodynamic flow deflection off angled baffles (windbreak vane). */
  deflect?: number;
  /** Solid blunt body produces lateral Venturi acceleration around flanks. */
  solid?: boolean;
}
interface ActiveGust {
  d: number;
  amp: number;
  width: number;
  c: number;
  age: number;
  lane?: [number, number];
}
export interface WindInfo {
  speed: number;
  dir: number;
  gust: number; // 0..1 gust level at the lake centre
  label: "calm" | "light" | "breeze" | "strong" | "gale";
  forecast: number[]; // normalised speed for the next seconds
  nextGust: number | null;
}

const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1e-6)));
  return t * t * (3 - 2 * t);
};
const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
function noise(x: number, y: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y);
  let fx = x - ix,
    fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy),
    b = hash(ix + 1, iy),
    c = hash(ix, iy + 1),
    d = hash(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function keyed(keys: [number, number][], t: number, loop?: number) {
  if (!keys.length) return 0;
  if (loop && loop > 0) t = t % loop;
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1],
        [t1, v1] = keys[i];
      return v0 + (v1 - v0) * sm(t0, t1, t);
    }
  }
  return keys[keys.length - 1][1];
}

/** What the water solver needs to know about the air (kept free of any import cycle). */
export interface WindForcing {
  wn: number;
  wz: number;
  x0: number;
  z0: number;
  cx: number;
  cz: number;
  amp: Float32Array;
  cs: Float32Array;
  sn: Float32Array;
  gale: Float32Array;
}

export class Wind implements WindForcing {
  readonly wn = WN;
  readonly wz = WZ;
  readonly x0 = OX;
  readonly z0 = WIND_Z0;
  readonly cx = CX;
  readonly cz = CZ;
  def: WindDef;
  terrain: TerrainDef[];
  /** ux, uz, fetch growth (0..1), turbulence/gust level */
  data = new Float32Array(WN * WZ * 4);
  amp = new Float32Array(WN * WZ);
  cs = new Float32Array(WN * WZ);
  sn = new Float32Array(WN * WZ);
  gale = new Float32Array(WN * WZ);
  fetch = new Float32Array(WN * WZ).fill(0.93);
  baseU = 0;
  dirNow: number;
  fade = 1;
  gusts: ActiveGust[] = [];
  spawned: { amp: number; d: number; width: number }[] = [];
  revision = 0;
  private obs: Obstacle[] = [];
  private dyn: Obstacle[] = [];
  private rng: () => number;
  private nextScheduled = 0;
  private autoWait = 0;
  private lastTime = 0;
  private n = 0;
  private fetchDir = 99;
  private fetchAge = 99;
  private tmp = { x: 0, z: 0 };
  private gustSum = 0;
  private sched: GustDef[];

  constructor(lv: Pick<LevelDef, "wind" | "terrain" | "zone">, seed = 1) {
    this.def = lv.wind ?? { dir: 0, keys: [[0, 0]] };
    this.terrain = lv.terrain ?? [];
    this.dirNow = this.def.dir;
    this.rng = mulberry(seed * 2654435761);
    this.sched = (this.def.gusts ?? []).slice().sort((a, b) => a.at - b.at);
    this.autoWait = this.def.auto ? this.def.auto.from ?? 0 : 1e9;
    this.obs = this.terrain
      .filter((t) => t.kind !== "driftwood")
      .map((t) => ({ x: t.x, z: t.z, r: t.r, s: SHELTER[t.kind].s, len: SHELTER[t.kind].len, solid: t.kind !== "reeds" }));
    this.rebuild(0, 0);
  }

  // ---------- evolving state ----------
  /** Advance the air. `time` is the level clock, `clock` free-running time for turbulence. */
  update(time: number, clock: number, fade: number, dyn: Obstacle[] = []) {
    const dtg = Math.max(0, Math.min(0.1, time - this.lastTime));
    this.lastTime = time;
    this.fade = fade;
    this.dyn = dyn;
    const def = this.def;
    this.baseU = keyed(def.keys, time, def.loop);
    this.dirNow = def.dirKeys ? keyed(def.dirKeys, time, def.loop) : def.dir;
    // spawn scheduled gusts
    while (this.nextScheduled < this.sched.length && this.sched[this.nextScheduled].at <= time) {
      this.spawn(this.sched[this.nextScheduled++]);
    }
    if (def.auto && time >= (def.auto.from ?? 0) && time <= (def.auto.until ?? 1e9)) {
      this.autoWait -= dtg;
      if (this.autoWait <= 0) {
        const a = def.auto,
          r = this.rng;
        this.spawn({ at: time, amp: a.amp[0] + r() * (a.amp[1] - a.amp[0]), width: a.width, speed: a.speed, dir: this.dirNow + (r() - 0.5) * 0.5 });
        this.autoWait = a.every[0] + r() * (a.every[1] - a.every[0]);
      }
    }
    for (const g of this.gusts) g.age += dtg;
    this.gusts = this.gusts.filter((g) => -GUST_L0 + g.c * g.age - g.width * 2 < GUST_L0 + 2);
    if ((this.n++ & 1) === 0) this.rebuild(time, clock);
  }
  private spawn(g: GustDef) {
    const d = g.dir ?? this.dirNow;
    const a: ActiveGust = { d, amp: g.amp, width: g.width ?? 2.2, c: g.speed ?? 3.4, age: 0, lane: g.lane };
    this.gusts.push(a);
    this.spawned.push({ amp: g.amp, d, width: a.width });
  }
  private gustEnv(g: ActiveGust, x: number, z: number) {
    const cs = Math.cos(g.d),
      sn = Math.sin(g.d);
    const P = x * cs + z * sn,
      Q = -x * sn + z * cs;
    const f = -GUST_L0 + g.c * g.age;
    const e = (P - f) / (P > f ? g.width * 0.55 : g.width * 1.6);
    if (e > 3 || e < -3) return 0;
    let env = Math.exp(-e * e);
    if (g.lane) env *= 1 - sm(g.lane[1] * 0.55, g.lane[1] + 0.5, Math.abs(Q - g.lane[0]));
    return env;
  }

  /** Unsheltered air velocity (base + streams + gusts). */
  free(x: number, z: number, out = this.tmp) {
    const cd = Math.cos(this.dirNow),
      sd = Math.sin(this.dirNow),
      fade = this.fade;
    const base = this.baseU * fade;
    let ux = cd * base,
      uz = sd * base;
    const st = this.def.streams;
    if (st)
      for (const s of st) {
        const soft = s.soft ?? 1.2;
        const w = 1 - sm(-soft, soft, zoneSd([s.shape], x, z));
        if (w <= 0) continue;
        const sp = base * s.gain + s.add * fade;
        ux += (Math.cos(s.dir) * sp - ux) * w;
        uz += (Math.sin(s.dir) * sp - uz) * w;
      }
    for (const g of this.gusts) {
      const e = this.gustEnv(g, x, z);
      if (e > 0) {
        ux += Math.cos(g.d) * g.amp * e * fade;
        uz += Math.sin(g.d) * g.amp * e * fade;
      }
    }
    out.x = ux;
    out.z = uz;
    return out;
  }

  private mod = { wk: 0, boost: 1, dx: 0, dz: 0 };
  private shelterAt(x: number, z: number, ex: number, ez: number) {
    let keep = 1,
      wk = 0,
      boost = 1,
      defX = 0,
      defZ = 0;
    const each = (o: Obstacle) => {
      const rx = x - o.x,
        rz = z - o.z;
      const a = rx * ex + rz * ez;
      const qSigned = -rx * ez + rz * ex;
      if (o.hw && o.hw > 0) {
        // Oriented baffle / floating timber: projected cross-wind span depends strictly on angle to air flow.
        const nx = o.nx ?? 1,
          nz = o.nz ?? 0;
        const tx = -nz,
          tz = nx;
        const facing = Math.abs(ex * nx + ez * nz);
        const span = Math.max(o.r * 0.85, o.hw * facing + o.r * 0.55);
        // Slight shift of wake centerline downstream along the oblique chord
        const shift = (tx * ex + tz * ez) * Math.min(o.hw * 0.4, Math.max(0, a) * 0.14);
        const q = Math.abs(qSigned - shift);
        if (a > -o.r * 0.45) {
          const w = span * (1 + 0.065 * Math.max(0, a) / Math.max(0.5, span));
          const lat = 1 - sm(w * 0.72, w * 1.18, q);
          const along = Math.exp(-Math.max(0, a - o.r * 0.4) / Math.max(1.2, o.len * (0.45 + 0.45 * facing)));
          const s = o.s * (0.35 + 0.65 * facing) * lat * along * sm(-o.r * 0.35, o.r * 0.5, a);
          keep *= 1 - s;
          const edge = Math.exp(-(((q - w * 0.98) / (w * 0.42)) ** 2));
          wk = Math.max(wk, o.s * facing * edge * along * sm(0, o.r + 0.3, a));
        }
        // Aerodynamic deflection jet sliding off the windward face of an angled windbreak vane
        if (o.deflect && facing > 0.22 && facing < 0.94) {
          const al = rx * tx + rz * tz;
          const an = rx * nx + rz * nz;
          const dotW = ex * nx + ez * nz;
          const sign = dotW >= 0 ? 1 : -1; // face toward downstream side
          const tSign = ex * tx + ez * tz >= 0 ? 1 : -1;
          const windwardDist = -an * sign;
          const jetAhead = al * tSign;
          if (windwardDist > -0.7 && windwardDist < 1.8 && jetAhead > -o.hw && jetAhead < o.hw + 4.4) {
            const envW = Math.exp(-(((windwardDist - 0.15) / 0.95) ** 2));
            const envL = sm(-o.hw, 0.2, jetAhead) * (1 - sm(o.hw + 0.6, o.hw + 4.4, jetAhead));
            const strength = o.deflect * Math.sin(Math.acos(facing) * 2) * envW * envL;
            defX += tx * tSign * strength;
            defZ += tz * tSign * strength;
            boost = Math.min(1.42, boost + strength * 0.28);
          }
        }
        return;
      }
      if (a <= -o.r * 0.85) return;
      const q = Math.abs(qSigned);
      // Lateral Venturi compression + shoulder wrap around solid boulders / islets (peaks inside twin-rock throats)
      if (o.solid && a > -o.r * 0.85 && a < o.r * 2.1 && q > o.r * 0.72 && q < o.r * 2.65) {
        const va = Math.exp(-(((a - o.r * 0.15) / (o.r * 1.15)) ** 2));
        const vq = Math.exp(-(((q - o.r * 1.38) / (o.r * 0.72)) ** 2));
        const vAmp = 0.26 * o.s * va * vq;
        boost = Math.min(1.48, boost + vAmp);
        const qDir = qSigned >= 0 ? 1 : -1;
        const wrap = (a < 0.2 * o.r ? 0.26 : -0.18) * va * vq * qDir;
        defX += -ez * wrap;
        defZ += ex * wrap;
      }
      if (a <= -o.r * 0.2) return;
      const w = o.r * (1 + (0.08 * Math.max(0, a)) / o.r);
      const lat = 1 - sm(w * 0.68, w * 1.16, q);
      const along = Math.exp(-Math.max(0, a - o.r * 0.55) / (o.r * (o.len * 0.58)));
      const s = o.s * lat * along * sm(-o.r * 0.2, o.r * 0.55, a);
      keep *= 1 - s;
      // turbulent shear layers at the flanks of the leeward wake
      const edge = Math.exp(-(((q - w * 0.98) / (w * 0.46)) ** 2));
      wk = Math.max(wk, o.s * edge * Math.exp(-Math.max(0, a) / (o.r * o.len * 0.72)) * sm(0, o.r, a));
    };
    for (const o of this.obs) each(o);
    for (const o of this.dyn) each(o);
    this.mod.wk = wk;
    this.mod.boost = boost;
    this.mod.dx = defX;
    this.mod.dz = defZ;
    return 1 - keep;
  }

  private rebuild(_time: number, clock: number) {
    const { data } = this;
    const hasObs = this.obs.length + this.dyn.length > 0;
    const turb = this.def.turb ?? 0.25;
    const v = { x: 0, z: 0 };
    // fetch map depends on direction and static obstacles only
    this.fetchAge++;
    if (this.obs.length && (Math.abs(this.dirNow - this.fetchDir) > 0.04 || this.fetchAge > 90)) this.updateFetch();
    let sum = 0,
      cnt = 0;
    for (let j = 0; j < WZ; j++) {
      const z = WIND_Z0 + (j + 0.5) * CZ;
      for (let i = 0; i < WN; i++) {
        const x = OX + (i + 0.5) * CX;
        const idx = j * WN + i;
        this.free(x, z, v);
        const sp = Math.hypot(v.x, v.z);
        const tn = noise(x * 0.42 - v.x * clock * 0.5 + 11.3, z * 0.42 - v.z * clock * 0.5 + clock * 0.07);
        const tf = 1 + turb * (tn - 0.5) * 1.45;
        let ux = v.x * tf,
          uz = v.z * tf;
        let sh = 0,
          wk = 0;
        if (hasObs && sp > 0.05) {
          sh = this.shelterAt(x, z, v.x / sp, v.z / sp);
          wk = this.mod.wk;
          const b = this.mod.boost;
          ux = (ux + this.mod.dx * sp) * b * (1 - sh);
          uz = (uz + this.mod.dz * sp) * b * (1 - sh);
        }
        const U = Math.hypot(ux, uz);
        // gust level: how far above the base flow we are (highlights approaching squall lines)
        const gl = Math.min(1.5, Math.max(0, (sp - this.baseU * this.fade) / 3.2));
        const o = idx * 4;
        // collapse dynamic effective fetch directly behind windbreaks / driftwood / boulders
        const fg = this.fetch[idx] * (1 - sh * 0.88);
        data[o] = ux;
        data[o + 1] = uz;
        data[o + 2] = fg;
        data[o + 3] = Math.min(1.85, turb * 0.45 + wk * 0.92 + gl * 1.15);
        // wave forcing: grows with the square of speed beyond the capillary threshold, scaled by fetch
        const over = Math.max(0, U - 0.7);
        this.amp[idx] = WIND_TUNE.gain * Math.pow(over, WIND_TUNE.power) * fg;
        this.gale[idx] = U > 5.2 ? Math.min(1, (U - 5.2) / 2.5) * fg : 0;
        if (U > 0.05) {
          this.cs[idx] = ux / U;
          this.sn[idx] = uz / U;
        } else {
          this.cs[idx] = Math.cos(this.dirNow);
          this.sn[idx] = Math.sin(this.dirNow);
        }
        if (Math.abs(x) < 5 && Math.abs(z) < 6) {
          sum += gl;
          cnt++;
        }
      }
    }
    this.gustSum = cnt ? sum / cnt : 0;
    this.revision++;
  }

  private updateFetch() {
    this.fetchDir = this.dirNow;
    this.fetchAge = 0;
    const ex = Math.cos(this.dirNow),
      ez = Math.sin(this.dirNow);
    const STEP = 0.7,
      N = 16;
    for (let j = 0; j < WZ; j++) {
      const z = WIND_Z0 + (j + 0.5) * CZ;
      for (let i = 0; i < WN; i++) {
        const x = OX + (i + 0.5) * CX;
        let F = STEP * N;
        for (let k = 0; k < N && F >= STEP * N; k++) {
          const px = x - ex * k * STEP,
            pz = z - ez * k * STEP;
          for (const o of this.obs) {
            const dx = px - o.x,
              dz = pz - o.z;
            if (dx * dx + dz * dz < o.r * o.r * 0.9) {
              F = k * STEP;
              break;
            }
          }
        }
        this.fetch[j * WN + i] = 1 - Math.exp(-(F + 0.35) / FETCH_F0);
      }
    }
  }

  // ---------- sampling ----------
  /** Bilinear air velocity at the water surface. */
  at(x: number, z: number, out = this.tmp) {
    let fx = (x - OX) / CX - 0.5,
      fz = (z - WIND_Z0) / CZ - 0.5;
    fx = Math.min(WN - 1.001, Math.max(0, fx));
    fz = Math.min(WZ - 1.001, Math.max(0, fz));
    const i = fx | 0,
      j = fz | 0,
      a = fx - i,
      b = fz - j;
    const k = (j * WN + i) * 4,
      d = this.data;
    const k2 = k + 4,
      k3 = k + WN * 4,
      k4 = k3 + 4;
    out.x = (d[k] * (1 - a) + d[k2] * a) * (1 - b) + (d[k3] * (1 - a) + d[k4] * a) * b;
    out.z = (d[k + 1] * (1 - a) + d[k2 + 1] * a) * (1 - b) + (d[k3 + 1] * (1 - a) + d[k4 + 1] * a) * b;
    return out;
  }
  /** Air velocity at height y: wind speeds up and escapes the shadow of low obstacles as you climb. */
  air(x: number, y: number, z: number, out = { x: 0, z: 0 }) {
    const s = this.at(x, z, out);
    const sx = s.x,
      sz = s.z;
    const f = this.free(x, z);
    const k = Math.min(1, Math.max(0, y / 2.6));
    const g = 1 + 0.09 * Math.min(y, 6);
    out.x = (sx + (f.x - sx) * k) * g;
    out.z = (sz + (f.z - sz) * k) * g;
    return out;
  }
  /** 0 = fully exposed, 1 = dead calm behind an obstacle. */
  shelter(x: number, z: number) {
    const f = this.free(x, z);
    const fs = Math.hypot(f.x, f.z);
    if (fs < 0.4) return 0;
    const a = this.at(x, z);
    return Math.max(0, 1 - Math.hypot(a.x, a.z) / fs);
  }

  /** Where the strongest gust front currently is (for spatial audio). */
  gustPan() {
    let amp = 0,
      x = 0;
    for (const g of this.gusts) {
      const f = -GUST_L0 + g.c * g.age;
      const a = g.amp * Math.exp(-((f / (g.width * 2.6 + 4)) ** 2));
      if (a > amp) {
        amp = a;
        x = f * Math.cos(g.d);
      }
    }
    return { amp, x };
  }

  info(time: number, n = 14, step = 1): WindInfo {
    const c = this.at(0, 0.5);
    const speed = Math.hypot(c.x, c.z);
    const fc: number[] = [];
    let nextGust: number | null = null;
    for (let i = 0; i < n; i++) {
      const t = time + i * step;
      let u = keyed(this.def.keys, t, this.def.loop) * this.fade;
      for (const g of this.sched) {
        const age = t - g.at;
        if (age < 0) {
          if (nextGust === null && i === 0) nextGust = g.at - time;
          continue;
        }
        const w = g.width ?? 2.2,
          cc = g.speed ?? 3.4;
        const f = -GUST_L0 + cc * age;
        const e = (0 - f) / (0 > f ? w * 0.55 : w * 1.6);
        let env = Math.exp(-e * e);
        if (g.lane) env *= 1 - sm(g.lane[1] * 0.55, g.lane[1] + 0.5, Math.abs(g.lane[0]));
        u += g.amp * env * this.fade;
      }
      fc.push(Math.min(1, u / 8));
    }
    if (nextGust === null) {
      const nx = this.sched.find((g) => g.at - time > 0);
      if (nx) nextGust = nx.at - time;
    }
    const label: WindInfo["label"] = speed < 0.6 ? "calm" : speed < 2.2 ? "light" : speed < 4 ? "breeze" : speed < 6 ? "strong" : "gale";
    return { speed, dir: Math.atan2(c.z, c.x), gust: Math.min(1, this.gustSum), label, forecast: fc, nextGust };
  }
}
