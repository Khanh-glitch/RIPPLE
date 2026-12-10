// Heightfield water: damped 2D wave equation on a fixed grid (the same family of simulation as
// Evan Wallace's WebGL Water, MIT) run on the CPU so gameplay physics and the rendered surface read
// from the *same* field. Border cells use a sponge layer so the sea is continuous (no tank walls).

export const GRID = { nx: 160, nz: 320, dx: 14 / 96, cx: 0, cz: 1 };
export const HX = (GRID.nx * GRID.dx) / 2;
export const HZ = (GRID.nz * GRID.dx) / 2;
export const OX = GRID.cx - HX;
export const OZ = GRID.cz - HZ;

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
