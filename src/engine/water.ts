// Heightfield water: damped 2D wave equation on a fixed grid (the same family of simulation as
// Evan Wallace's WebGL Water, MIT) run on the CPU so gameplay physics and the rendered surface read
// from the *same* field. Border cells use a sponge layer so the sea is continuous (no tank walls).

export const GRID = { nx: 160, nz: 320, dx: 14 / 96, cx: 0, cz: 1 };
export const HX = (GRID.nx * GRID.dx) / 2;
export const HZ = (GRID.nz * GRID.dx) / 2;
export const OX = GRID.cx - HX;
export const OZ = GRID.cz - HZ;

/** What the wind solver exposes to the water (declared here so water.ts never imports wind.ts). */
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
// Periodic stochastic pattern with a directional capillary-gravity spectrum (energy ~ k^-1.45, cos^2 spreading).
// It is the *pressure fluctuation* the wind applies to the surface; the free waves it pumps then propagate,
// refract, reflect and decay in the same heightfield as every ripple the player makes.
const PN = 64,
  PL = 6.4;
let PATS: Float32Array[] | null = null;
/** Invariant spectrum synthesis belongs in loading, never in a physics tick. */
export function prepareWindPatterns() {
  if (!PATS) PATS = [makePattern(7919), makePattern(104729)];
  return PATS;
}
function makePattern(seed: number) {
  let s = seed >>> 0;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const comps: number[][] = [];
  for (let ns = 3; ns <= 15; ns++)
    for (let nq = -7; nq <= 7; nq++) {
      const ang = Math.atan2(nq, ns);
      if (Math.abs(ang) > 0.8) continue;
      const k = Math.hypot(ns, nq);
      const spread = Math.pow(Math.cos((ang / 0.8) * (Math.PI / 2)), 2);
      comps.push([ns, nq, spread * Math.pow(k, -1.45) * (0.6 + 0.8 * rnd()), rnd() * 6.2832]);
    }
  const P = new Float32Array(PN * PN);
  let e = 0;
  for (let v = 0; v < PN; v++)
    for (let u = 0; u < PN; u++) {
      let a = 0;
      for (const c of comps) a += c[2] * Math.cos((6.2831853 * (c[0] * u + c[1] * v)) / PN + c[3]);
      P[v * PN + u] = a;
      e += a * a;
    }
  const n = 1 / Math.sqrt(e / P.length);
  for (let i = 0; i < P.length; i++) P[i] *= n;
  return P;
}
function pat(P: Float32Array, u: number, v: number) {
  u -= Math.floor(u / PN) * PN;
  v -= Math.floor(v / PN) * PN;
  const i = u | 0,
    j = v | 0,
    a = u - i,
    b = v - j,
    i1 = (i + 1) & (PN - 1),
    j1 = (j + 1) & (PN - 1);
  return (P[j * PN + i] * (1 - a) + P[j * PN + i1] * a) * (1 - b) + (P[j1 * PN + i] * (1 - a) + P[j1 * PN + i1] * a) * b;
}

const K = 0.75; // 4*(c*dt/dx)^2 ; wave speed ~3.7 u/s
const BASE_DAMP = 0.9972;
const SPONGE_CELLS = 11;

export class Water {
  nx = GRID.nx;
  nz = GRID.nz;
  dx = GRID.dx;
  h: Float32Array;
  v: Float32Array;
  gx: Float32Array;
  gz: Float32Array;
  foam: Float32Array;
  mask: Float32Array;
  damp: Float32Array;
  maskDirty = false;
  revision = 0;
  /** Terrain: rocks reflect waves (fixed cells), reed beds absorb them. Empty on every Chapter 01 level. */
  solid: Int32Array | null = null;
  soft: Int32Array | null = null;

  constructor(src?: Water) {
    const n = this.nx * this.nz;
    if (src) {
      this.h = src.h.slice();
      this.v = src.v.slice();
      this.gx = src.gx.slice();
      this.gz = src.gz.slice();
      this.foam = src.foam.slice();
      this.mask = src.mask.slice();
      this.damp = src.damp;
      this.maskDirty = src.maskDirty;
      this.revision = src.revision;
      this.solid = src.solid;
      this.soft = src.soft;
      return;
    }
    this.h = new Float32Array(n);
    this.v = new Float32Array(n);
    this.gx = new Float32Array(n);
    this.gz = new Float32Array(n);
    this.foam = new Float32Array(n);
    this.mask = new Float32Array(n);
    this.damp = new Float32Array(n);
    for (let j = 0; j < this.nz; j++)
      for (let i = 0; i < this.nx; i++) {
        const e = Math.min(i, j, this.nx - 1 - i, this.nz - 1 - j);
        const t = Math.max(0, 1 - e / SPONGE_CELLS);
        this.damp[j * this.nx + i] = BASE_DAMP * (1 - 0.32 * t * t);
      }
  }

  clone() {
    return new Water(this);
  }

  step() {
    this.revision++;
    const { nx, nz, h, v, damp, mask, foam } = this;
    const md = this.maskDirty;
    for (let j = 1; j < nz - 1; j++) {
      const row = j * nx;
      for (let i = 1; i < nx - 1; i++) {
        const k = row + i;
        const avg = (h[k - 1] + h[k + 1] + h[k - nx] + h[k + nx]) * 0.25;
        let vv = (v[k] + (avg - h[k]) * K) * damp[k];
        if (md) vv *= 1 - mask[k];
        v[k] = vv;
        let f = foam[k] * 0.991;
        const a = (vv < 0 ? -vv : vv) - 0.014;
        if (a * 9 > f) f = a * 9 > 1 ? 1 : a * 9;
        foam[k] = f;
      }
    }
    for (let j = 1; j < nz - 1; j++) {
      const row = j * nx;
      for (let i = 1; i < nx - 1; i++) {
        const k = row + i;
        let hh = h[k] + v[k];
        if (md) hh *= 1 - mask[k] * 0.35;
        h[k] = hh > 1.6 ? 1.6 : hh < -1.6 ? -1.6 : hh;
      }
    }
    if (this.solid) for (let n = 0; n < this.solid.length; n++) { const k = this.solid[n]; h[k] = 0; v[k] = 0; }
    if (this.soft) for (let n = 0; n < this.soft.length; n++) { const k = this.soft[n]; h[k] *= 0.965; v[k] *= 0.9; }
    const inv = 1 / (2 * this.dx);
    const { gx, gz } = this;
    for (let j = 1; j < nz - 1; j++) {
      const row = j * nx;
      for (let i = 1; i < nx - 1; i++) {
        const k = row + i;
        gx[k] = (h[k + 1] - h[k - 1]) * inv;
        gz[k] = (h[k + nx] - h[k - nx]) * inv;
      }
    }
  }

  setTerrain(items: { kind: string; x: number; z: number; r: number }[]) {
    const hard: number[] = [],
      soft: number[] = [];
    const { nx, nz, dx } = this;
    for (const t of items) {
      const fx = (t.x - OX) / dx,
        fz = (t.z - OZ) / dx;
      const rad = Math.ceil(t.r / dx) + 1;
      for (let j = Math.max(1, Math.floor(fz) - rad); j <= Math.min(nz - 2, Math.ceil(fz) + rad); j++)
        for (let i = Math.max(1, Math.floor(fx) - rad); i <= Math.min(nx - 2, Math.ceil(fx) + rad); i++)
          if (Math.hypot((i - fx) * dx, (j - fz) * dx) < t.r * (t.kind === "reeds" ? 1 : 0.92)) (t.kind === "reeds" ? soft : hard).push(j * nx + i);
    }
    this.solid = hard.length ? Int32Array.from(hard) : null;
    this.soft = soft.length ? Int32Array.from(soft) : null;
  }

  /** Wind stress: pumps the heightfield with a travelling, directional pressure pattern. Cells in a wind shadow
   *  receive no forcing, cells downwind of an obstruction receive less (fetch), and gales leave whitewater. */
  windStep(f: WindForcing, t: number, scale = 1) {
    const [P1, P2] = prepareWindPatterns();
    const { nx, nz, dx, v, foam } = this;
    const c1 = 3.3 * t,
      c2 = 3.75 * t + 1.3,
      mx = 0.5 + 0.5 * Math.sin(t * 0.21),
      inv = PN / PL;
    const j0 = Math.max(1, Math.ceil((f.z0 - OZ) / dx)),
      j1 = Math.min(nz - 2, Math.floor((f.z0 + f.wz * f.cz - OZ) / dx));
    for (let j = j0; j <= j1; j++) {
      const z = OZ + j * dx;
      const cj = Math.min(f.wz - 1, Math.max(0, Math.floor((z - f.z0) / f.cz))) * f.wn;
      for (let i = 1; i < nx - 1; i++) {
        const x = OX + i * dx;
        const ci = cj + Math.min(f.wn - 1, Math.max(0, Math.floor((x - f.x0) / f.cx)));
        const a = f.amp[ci] * scale;
        if (a < 1e-9) continue;
        const c = f.cs[ci],
          s = f.sn[ci];
        const su = x * c + z * s,
          qu = (-x * s + z * c) * inv;
        const p1 = pat(P1, (su - c1) * inv, qu),
          p2 = pat(P2, (su - c2) * inv, qu + 17);
        const p = p1 * (1 - mx) + p2 * mx;
        const k = j * nx + i;
        v[k] += a * p;
        const g = f.gale[ci];
        if (g > 0 && p > 2 && foam[k] < g * 0.6) foam[k] = g * 0.6;
      }
    }
  }

  /** Gaussian height bump (positive = crest, negative = crater). */
  bump(x: number, z: number, amp: number, sig: number) {
    this.revision++;
    const { nx, nz, dx } = this;
    const fx = (x - OX) / dx,
      fz = (z - OZ) / dx;
    const rad = Math.ceil((sig * 3) / dx);
    const i0 = Math.max(1, Math.floor(fx) - rad),
      i1 = Math.min(nx - 2, Math.ceil(fx) + rad);
    const j0 = Math.max(1, Math.floor(fz) - rad),
      j1 = Math.min(nz - 2, Math.ceil(fz) + rad);
    const s2 = 1 / (sig * sig);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const ddx = (i - fx) * dx,
          ddz = (j - fz) * dx;
        this.h[j * nx + i] += amp * Math.exp(-(ddx * ddx + ddz * ddz) * s2);
      }
  }

  clearMask() {
    if (this.maskDirty) {
      this.mask.fill(0);
      this.maskDirty = false;
    }
  }
  /** Wave-absorbing patch (sponge). */
  absorb(x: number, z: number, rad: number, amt: number) {
    const { nx, nz, dx } = this;
    const fx = (x - OX) / dx,
      fz = (z - OZ) / dx;
    const r = Math.ceil(rad / dx);
    for (
      let j = Math.max(1, Math.floor(fz) - r);
      j <= Math.min(nz - 2, Math.ceil(fz) + r);
      j++
    )
      for (
        let i = Math.max(1, Math.floor(fx) - r);
        i <= Math.min(nx - 2, Math.ceil(fx) + r);
        i++
      ) {
        const d = Math.hypot((i - fx) * dx, (j - fz) * dx) / rad;
        if (d < 1) {
          const m = amt * (1 - d * d);
          const k = j * nx + i;
          if (m > this.mask[k]) this.mask[k] = m;
          this.maskDirty = true;
        }
      }
  }

  /** Flat-topped smooth disc displacement: models the volume a floating body pushes aside. */
  disc(x: number, z: number, r: number, amp: number) {
    this.revision++;
    const { nx, nz, dx } = this;
    const fx = (x - OX) / dx,
      fz = (z - OZ) / dx;
    const rad = Math.ceil((r * 1.7) / dx);
    for (let j = Math.max(1, Math.floor(fz) - rad); j <= Math.min(nz - 2, Math.ceil(fz) + rad); j++)
      for (let i = Math.max(1, Math.floor(fx) - rad); i <= Math.min(nx - 2, Math.ceil(fx) + rad); i++) {
        const d = Math.hypot((i - fx) * dx, (j - fz) * dx) / r;
        const w = 1 / (1 + Math.pow(d, 4)) ;
        if (w > 0.01) this.h[j * nx + i] += amp * w * w;
      }
  }
  /** Impact crater with a raised rim: depth > 0 digs, rim pushes water outward (momentum-conserving shape). */
  crater(x: number, z: number, r: number, depth: number) {
    this.revision++;
    const { nx, nz, dx } = this;
    const fx = (x - OX) / dx,
      fz = (z - OZ) / dx;
    const R = r * 2.8;
    const rad = Math.ceil(R / dx);
    for (let j = Math.max(1, Math.floor(fz) - rad); j <= Math.min(nz - 2, Math.ceil(fz) + rad); j++)
      for (let i = Math.max(1, Math.floor(fx) - rad); i <= Math.min(nx - 2, Math.ceil(fx) + rad); i++) {
        const d = Math.hypot((i - fx) * dx, (j - fz) * dx) / r;
        // mexican-hat profile: negative core, positive rim, zero net volume
        const q = d * d;
        const hat = (1 - q * 0.5) * Math.exp(-q * 0.5);
        if (Math.abs(hat) > 0.002) this.h[j * nx + i] -= depth * hat;
      }
  }
  /** Inject surface foam (splash whitewater) that then decays. */
  addFoam(x: number, z: number, r: number, amt: number) {
    this.revision++;
    const { nx, nz, dx } = this;
    const fx = (x - OX) / dx,
      fz = (z - OZ) / dx;
    const rad = Math.ceil(r / dx);
    for (let j = Math.max(1, Math.floor(fz) - rad); j <= Math.min(nz - 2, Math.ceil(fz) + rad); j++)
      for (let i = Math.max(1, Math.floor(fx) - rad); i <= Math.min(nx - 2, Math.ceil(fx) + rad); i++) {
        const d = Math.hypot((i - fx) * dx, (j - fz) * dx) / r;
        if (d < 1) {
          const k = j * nx + i;
          this.foam[k] = Math.min(1, this.foam[k] + amt * (1 - d * d));
        }
      }
  }
  /** Mean surface height + local slope at a point. */
  surface(x: number, z: number) {
    return {
      h: this.sample(this.h, x, z),
      gx: this.sample(this.gx, x, z),
      gz: this.sample(this.gz, x, z),
      v: this.sample(this.v, x, z),
    };
  }

  sample(arr: Float32Array, x: number, z: number) {
    const { nx, nz, dx } = this;
    let fx = (x - OX) / dx,
      fz = (z - OZ) / dx;
    if (fx < 0) fx = 0;
    else if (fx > nx - 1.001) fx = nx - 1.001;
    if (fz < 0) fz = 0;
    else if (fz > nz - 1.001) fz = nz - 1.001;
    const i = fx | 0,
      j = fz | 0,
      a = fx - i,
      b = fz - j,
      k = j * nx + i;
    return (
      (arr[k] * (1 - a) + arr[k + 1] * a) * (1 - b) +
      (arr[k + nx] * (1 - a) + arr[k + nx + 1] * a) * b
    );
  }
}
