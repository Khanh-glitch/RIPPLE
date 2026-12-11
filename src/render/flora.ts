// Procedural 3D assets for the Breeze chapter, rendered in the same WebGL pass, camera, sun and water as every other toy.
//
// Why procedural: the pack that ships with RIPPLE is baked from a DCC tool that is not in the repository, and there is
// no licence-clean botanical library small enough for a single-file build. Every asset below is generated from
// parametric botany / boat-lofting functions (about 30 KB of code instead of megabytes of meshes) and carries
// vertex colour + a material id + a flex weight, so one specialised shader can do wax, translucency, wetness and
// waterline interaction. Geometry is built lazily the first time a level uses it: Home and Stillwater never pay for it.
import { GRID, OX, OZ } from "../engine/water";

type V3 = [number, number, number];
const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const norm3 = (a: V3): V3 => {
  const l = len3(a);
  return l < 1e-9 ? [0, 1, 0] : [a[0] / l, a[1] / l, a[2] / l];
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash3 = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
function vnoise(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const c = (a: number, b: number, d: number) => hash3(ix + a, iy + b, iz + d);
  return mix(
    mix(mix(c(0, 0, 0), c(1, 0, 0), fx), mix(c(0, 1, 0), c(1, 1, 0), fx), fy),
    mix(mix(c(0, 0, 1), c(1, 0, 1), fx), mix(c(0, 1, 1), c(1, 1, 1), fx), fy),
    fz,
  );
}
const fbm3 = (x: number, y: number, z: number) => vnoise(x, y, z) * 0.55 + vnoise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3, z * 4.3) * 0.15;

// Material ids shared with the fragment shader.
export const MAT = { matte: 0, wax: 1, leaf: 2, petal: 3, wood: 4, cloth: 5, plastic: 6, rope: 7, rock: 8, stalk: 9 } as const;
const FLOATS = 13; // pos3 nrm3 col3 mat flex uv2

interface Vtx { p: V3; c: V3; m: number; f?: number; u?: number; v?: number; n?: V3 }
class MeshBuilder {
  v: number[] = [];
  ix: number[] = [];
  push(p: V3, n: V3, c: V3, m: number, f = 0, u = 0, v = 0) {
    const k = this.v.length / FLOATS;
    this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], m, f, u, v);
    return k;
  }
  /** rows x cols vertex grid (cols may wrap). Normals come from the surface unless the sample supplies them;
   *  triangle winding is made to agree with the normal so gl_FrontFacing is trustworthy on thin materials. */
  grid(rows: number, cols: number, fn: (i: number, j: number) => Vtx, wrap = false, flip = false) {
    const P: Vtx[] = [];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) P.push(fn(i, j));
    const at = (i: number, j: number) => P[Math.min(rows - 1, Math.max(0, i)) * cols + (wrap ? (j + cols) % cols : Math.min(cols - 1, Math.max(0, j)))];
    const base = this.v.length / FLOATS;
    const N: V3[] = [];
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const s = P[i * cols + j];
        let n = s.n;
        if (!n) {
          const di = sub3(at(i + 1, j).p, at(i - 1, j).p);
          const dj = sub3(at(i, j + 1).p, at(i, j - 1).p);
          n = norm3(cross3(dj, di));
          if (flip) n = mul3(n, -1);
        }
        N.push(n);
        this.push(s.p, n, s.c, s.m, s.f ?? 0, s.u ?? 0, s.v ?? 0);
      }
    const jm = wrap ? cols : cols - 1;
    for (let i = 0; i < rows - 1; i++)
      for (let j = 0; j < jm; j++) {
        const a = i * cols + j, b = i * cols + ((j + 1) % cols), c = (i + 1) * cols + ((j + 1) % cols), d = (i + 1) * cols + j;
        for (const [p, q, r] of [[a, b, c], [a, c, d]]) {
          const g = cross3(sub3(P[q].p, P[p].p), sub3(P[r].p, P[p].p));
          const nn = add3(add3(N[p], N[q]), N[r]);
          if (g[0] * nn[0] + g[1] * nn[1] + g[2] * nn[2] >= 0) this.ix.push(base + p, base + q, base + r);
          else this.ix.push(base + p, base + r, base + q);
        }
      }
  }
  /** a tube along a polyline with per-point radius */
  tube(pts: V3[], radii: number[], sides: number, color: (t: number) => V3, mat: number, flexFrom = 0, flexTo = 1, caps = true) {
    const rows = pts.length + (caps ? 2 : 0);
    const P = (i: number) => pts[Math.min(pts.length - 1, Math.max(0, i))];
    const frames = pts.map((_, i) => {
      const T = norm3(sub3(P(i + 1), P(i - 1)));
      const ref: V3 = Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const U = norm3(cross3(T, ref));
      return { T, U, V: cross3(T, U) };
    });
    this.grid(rows, sides, (ri, j) => {
      const i = caps ? Math.min(pts.length - 1, Math.max(0, ri - 1)) : ri;
      const capRow = caps && (ri === 0 || ri === rows - 1);
      const f = frames[i], a = (j / sides) * Math.PI * 2;
      const dir = add3(mul3(f.U, Math.cos(a)), mul3(f.V, Math.sin(a)));
      const t = i / (pts.length - 1);
      const r = capRow ? 0 : radii[i];
      return {
        p: add3(P(i), mul3(dir, r)),
        n: capRow ? mul3(f.T, ri === 0 ? -1 : 1) : dir,
        c: color(t), m: mat, f: mix(flexFrom, flexTo, t),
      };
    }, true);
  }
  build() {
    return { v: new Float32Array(this.v), i: new Uint16Array(this.ix) };
  }
}

// ------------------------------------------------------------------------------------------------ botany
function buildPad(): ReturnType<MeshBuilder["build"]> {
  const mb = new MeshBuilder();
  const R = 8, A = 40, notch = 0.2;
  const hgt = (r: number, a: number) => 0.012 + 0.05 * Math.pow(r, 3.2) + 0.012 * r * r * Math.sin(a * 7 + 1.3) + 0.008 * r * Math.sin(a * 13);
  const pos = (r: number, a: number): V3 => [r * Math.cos(a), hgt(r, a), r * Math.sin(a)];
  const ang = (j: number) => notch + ((Math.PI * 2 - 2 * notch) * j) / (A - 1);
  const eps = 1e-3;
  const nrm = (r: number, a: number): V3 => {
    const rr = Math.max(r, 0.02);
    const pr = sub3(pos(rr + eps, a), pos(Math.max(0, rr - eps), a));
    const pa = sub3(pos(rr, a + eps), pos(rr, a - eps));
    return norm3(cross3(pa, pr));
  };
  mb.grid(R, A, (i, j) => {
    const r = i / (R - 1), a = ang(j);
    const col = mix3(mix3([0.07, 0.26, 0.09], [0.14, 0.42, 0.12], sstep(0, 0.5, r)), [0.42, 0.58, 0.16], sstep(0.62, 1, r));
    const n = nrm(r, a);
    return { p: pos(r, a), n: n[1] < 0 ? mul3(n, -1) : n, c: col, m: MAT.wax, f: 0, u: r, v: (a - notch) / (Math.PI * 2 - 2 * notch) };
  });
  // the underside: purple-red and matte, only visible when a wave tips the pad
  mb.grid(R, A, (i, j) => {
    const r = i / (R - 1), a = ang(j), p = pos(r, a);
    return { p: [p[0], p[1] - 0.014, p[2]], n: [0, -1, 0], c: [0.36, 0.16, 0.24], m: MAT.matte, u: r, v: 0 };
  });
  return mb.build();
}

function buildLotus() {
  const mb = new MeshBuilder();
  const layers = [
    { n: 9, tilt: 1.18, len: 1.0, w: 0.36, off: 0.0, col: [1.0, 0.64, 0.76] as V3 },
    { n: 8, tilt: 0.86, len: 0.9, w: 0.34, off: 0.2, col: [1.0, 0.72, 0.82] as V3 },
    { n: 7, tilt: 0.5, len: 0.76, w: 0.3, off: 0.4, col: [1.0, 0.8, 0.88] as V3 },
    { n: 5, tilt: 0.2, len: 0.55, w: 0.26, off: 0.6, col: [1.0, 0.9, 0.93] as V3 },
  ];
  for (const L of layers) {
    for (let k = 0; k < L.n; k++) {
      const az = ((k + L.off) / L.n) * Math.PI * 2;
      const ca = Math.cos(az), sa = Math.sin(az);
      const S = 9, C = 7;
      // centreline in the (radial, up) plane: starts at the receptacle, bends as it grows
      const cl: V3[] = [];
      let rad = 0.04, up = 0.04;
      for (let s = 0; s < S; s++) {
        const t = s / (S - 1);
        cl.push([rad, up, 0]);
        const el = L.tilt - 0.75 * t * t - 0.25 * t;
        rad += Math.cos(el) * (L.len / (S - 1));
        up += Math.sin(el) * (L.len / (S - 1));
      }
      mb.grid(S, C, (i, j) => {
        const t = i / (S - 1), s = (j / (C - 1)) * 2 - 1;
        const w = L.w * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * t)), 0.7) * (1 - 0.2 * t);
        const c0 = cl[i];
        const cup = 0.1 * s * s * L.len * (1 - 0.4 * t);
        const lx = c0[0], ly = c0[1] + cup, lz = s * w;
        const col = mix3(mix3([1, 0.98, 0.86], L.col, sstep(0.05, 0.6, t)), [1, 0.5, 0.66], sstep(0.55, 1, t) * 0.7);
        return { p: [lx * ca - lz * sa, ly, lx * sa + lz * ca], c: [col[0], col[1], col[2]], m: MAT.petal, f: 0, u: t, v: s * 0.5 + 0.5 };
      });
    }
  }
  // seed pod + ring of stamens
  mb.grid(4, 12, (i, j) => {
    const a = (j / 12) * Math.PI * 2, r = [0.0, 0.11, 0.13, 0.0][i];
    return { p: [r * Math.cos(a), [0.13, 0.135, 0.09, 0.07][i], r * Math.sin(a)], c: [0.95, 0.82, 0.24], m: MAT.matte, n: i === 0 ? [0, 1, 0] : [Math.cos(a) * 0.7, 0.7, Math.sin(a) * 0.7] };
  }, true);
  for (let k = 0; k < 26; k++) {
    const a = (k / 26) * Math.PI * 2 + hash3(k, 1, 2) * 0.3, r = 0.14 + 0.06 * hash3(k, 4, 3);
    const p0: V3 = [r * Math.cos(a), 0.1, r * Math.sin(a)], p1: V3 = [(r + 0.03) * Math.cos(a), 0.27 + 0.05 * hash3(k, 9, 1), (r + 0.03) * Math.sin(a)];
    mb.tube([p0, mix3(p0, p1, 0.5), p1], [0.012, 0.011, 0.01], 4, (t) => (t > 0.7 ? [0.98, 0.78, 0.15] : [1, 0.92, 0.5]), MAT.matte);
  }
  return mb.build();
}

function reedCurve(t: number, lean: number): V3 {
  return [lean * t * t, t, 0];
}
function buildReedLeaf() {
  const mb = new MeshBuilder();
  const S = 12;
  mb.grid(S, 3, (i, j) => {
    const t = i / (S - 1), s = j - 1;
    const w = 0.065 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.07 + 0.93 * t)), 0.5) * (1 - 0.5 * t);
    const c = reedCurve(t, 0.34);
    const tw = t * 0.7;
    const sx = Math.sin(tw) * s * w, sz = Math.cos(tw) * s * w;
    const fold = 0.38 * Math.abs(s) * w;
    const col = mix3(mix3([0.66, 0.74, 0.42], [0.3, 0.52, 0.17], sstep(0, 0.28, t)), [0.62, 0.56, 0.24], sstep(0.72, 1, t));
    const rib = s === 0 ? 0.82 : 1;
    return { p: [c[0] + sx - fold, c[1], c[2] + sz], c: [col[0] * rib, col[1] * rib, col[2] * rib], m: MAT.leaf, f: t, u: j / 2, v: t };
  });
  return mb.build();
}
function buildCattail() {
  const mb = new MeshBuilder();
  const N = 22;
  const pts: V3[] = [], rad: number[] = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    pts.push(reedCurve(t, 0.16));
    const head = sstep(0.58, 0.63, t) * (1 - sstep(0.84, 0.9, t));
    rad.push(0.014 * (1 - 0.4 * t) + 0.04 * head * (0.9 + 0.1 * Math.sin(t * 90)) + (t > 0.9 ? 0.0035 : 0));
  }
  mb.tube(pts, rad, 7, (t) => (t > 0.585 && t < 0.89 ? [0.3, 0.16, 0.09] : t > 0.89 ? [0.55, 0.5, 0.25] : mix3([0.5, 0.58, 0.3], [0.34, 0.5, 0.2], t)), MAT.stalk, 0, 1);
  return mb.build();
}
function buildLeaf() {
  const mb = new MeshBuilder();
  const S = 9, C = 5;
  mb.grid(S, C, (i, j) => {
    const t = i / (S - 1), s = (j / (C - 1)) * 2 - 1;
    const w = 0.34 * Math.pow(Math.sin(Math.PI * (0.04 + 0.96 * t)), 0.85);
    const x = s * w, z = (t - 0.5) * 1.0;
    const y = 0.07 * Math.abs(s) * w * 6 + 0.1 * Math.sin(t * Math.PI) * 0.5 - 0.12 * t * t + 0.04 * s * s;
    const col = mix3([0.5, 0.64, 0.2], [0.78, 0.7, 0.2], sstep(0.4, 1, t));
    const vein = Math.abs(s) < 0.07 ? 0.78 : 1;
    return { p: [x, y, z], c: [col[0] * vein, col[1] * vein, col[2] * vein], m: MAT.leaf, f: 0, u: s * 0.5 + 0.5, v: t };
  });
  return mb.build();
}
function buildPetal() {
  const mb = new MeshBuilder();
  const S = 7, C = 5;
  mb.grid(S, C, (i, j) => {
    const t = i / (S - 1), s = (j / (C - 1)) * 2 - 1;
    const w = 0.38 * Math.pow(Math.sin(Math.PI * (0.1 + 0.9 * t)), 0.8);
    return { p: [s * w, 0.18 * s * s * w * 3 + 0.05 * Math.sin(t * 3), (t - 0.5)], c: mix3([1, 0.97, 0.95], [1, 0.76, 0.84], t), m: MAT.petal, u: t, v: s };
  });
  return mb.build();
}

// ------------------------------------------------------------------------------------------------ geology
function rockField(seed: number, isle: boolean) {
  const sd = seed * 13.7;
  return (d: V3) => {
    const n = fbm3(d[0] * 1.45 + sd, d[1] * 1.45 + sd * 0.7, d[2] * 1.45 - sd);
    const facet = Math.floor(fbm3(d[0] * 2.6 - sd, d[1] * 2.6, d[2] * 2.6 + sd) * 4.5) / 4.5;
    const rr = 0.78 + 0.5 * n + 0.045 * facet + (isle ? 0.06 * Math.sin(Math.atan2(d[2], d[0]) * 3 + sd) : 0);
    const ys = d[1] > 0 ? (isle ? 0.5 : 0.7) : 1.0;
    return [d[0] * rr, d[1] * rr * ys, d[2] * rr] as V3;
  };
}
function buildRock(seed: number, isle: boolean) {
  const mb = new MeshBuilder();
  const F = rockField(seed, isle);
  const G = 15;
  const faces: [V3, V3, V3][] = [
    [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[-1, 0, 0], [0, 0, -1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]],
    [[0, 0, 1], [-1, 0, 0], [0, 1, 0]], [[0, 0, -1], [1, 0, 0], [0, 1, 0]],
  ];
  for (const [o, u, v] of faces) {
    mb.grid(G, G, (i, j) => {
      const a = (i / (G - 1)) * 2 - 1, b = (j / (G - 1)) * 2 - 1;
      const q = (a: number, b: number) => norm3(add3(o, add3(mul3(u, a), mul3(v, b))));
      const e = 0.02;
      const p = F(q(a, b));
      const du = sub3(F(q(a + e, b)), F(q(a - e, b))), dv = sub3(F(q(a, b + e)), F(q(a, b - e)));
      let n = norm3(cross3(du, dv));
      const dir = norm3(p);
      if (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] < 0) n = mul3(n, -1);
      const h = fbm3(p[0] * 3 + seed, p[1] * 3, p[2] * 3);
      let col: V3 = mix3([0.4, 0.4, 0.38], [0.58, 0.54, 0.47], h);
      if (isle) col = mix3(col, [0.3, 0.42, 0.16], sstep(0.35, 0.7, n[1]) * sstep(-0.05, 0.12, p[1]));
      return { p, n, c: col, m: MAT.rock, f: isle ? 1 : 0, u: 0, v: 0 };
    });
  }
  return mb.build();
}
function buildLog() {
  const mb = new MeshBuilder();
  const N = 16;
  const pts: V3[] = [], rad: number[] = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), z = (t - 0.5) * 2.0;
    pts.push([0.1 * Math.sin(t * 2.6) - 0.04, 0, z]);
    rad.push(0.2 * (1 - 0.28 * t) * (1 + 0.07 * Math.sin(t * 19) + 0.05 * Math.sin(t * 41 + 1)) + 0.05 * Math.exp(-Math.pow((t - 0.42) * 14, 2)));
  }
  mb.tube(pts, rad, 12, (t) => mix3([0.36, 0.26, 0.17], [0.3, 0.21, 0.14], 0.5 + 0.5 * Math.sin(t * 60)), MAT.wood);
  // a broken limb sticking up out of the water
  mb.tube([[0.02, 0.1, -0.1], [0.12, 0.32, -0.16], [0.24, 0.5, -0.12], [0.3, 0.6, -0.14]], [0.07, 0.055, 0.04, 0.025], 7, () => [0.42, 0.3, 0.2], MAT.wood);
  mb.tube([[-0.02, 0.14, 0.5], [-0.14, 0.3, 0.55], [-0.2, 0.38, 0.5]], [0.04, 0.03, 0.018], 6, () => [0.4, 0.29, 0.19], MAT.wood);
  return mb.build();
}

// ------------------------------------------------------------------------------------------------ toys
function buildHull() {
  const mb = new MeshBuilder();
  const U = 20, J = 15;
  const beamAt = (u: number) => 0.2 * (0.62 + 0.38 * Math.sin(Math.PI * Math.min(1, u * 0.95))) * Math.pow(Math.max(0, 1 - Math.pow(u, 2.8)), 0.55);
  const top = (u: number) => 0.1 + 0.08 * u * u;
  const bot = (u: number) => -0.1 - 0.05 * Math.sin(Math.PI * u);
  const zAt = (u: number) => -0.55 + u * 1.15;
  const body = (u: number, s: number): V3 => {
    const side = Math.sign(s), ang = Math.abs(s) * Math.PI * 0.5;
    const b = beamAt(u);
    return [side * b * Math.sin(ang), bot(u) + (top(u) - bot(u)) * (1 - Math.cos(ang)), zAt(u)];
  };
  mb.grid(U, J, (i, j) => {
    const u = i / (U - 1), s = (j / (J - 1)) * 2 - 1;
    const p = body(u, s);
    const stripe = p[1] > top(u) - 0.045 && p[1] < top(u) - 0.012;
    const col: V3 = p[1] < -0.015 ? [0.62, 0.12, 0.12] : stripe ? [0.97, 0.95, 0.88] : [0.86, 0.2, 0.17];
    return { p, c: col, m: MAT.plastic, f: 0 };
  }, false, false);
  // deck: a gently crowned plank surface
  mb.grid(U, 5, (i, j) => {
    const u = i / (U - 1), s = (j / 4) * 2 - 1;
    const b = beamAt(u) * 0.985;
    const p: V3 = [s * b, top(u) + 0.012 + 0.018 * (1 - s * s), zAt(u)];
    const plank = Math.floor((p[2] + 1) * 9) % 2 ? 0.94 : 1;
    return { p, n: [0, 1, 0], c: [0.88 * plank, 0.72 * plank, 0.48 * plank], m: MAT.wood };
  });
  // cabin hatch
  mb.grid(2, 6, (i, j) => {
    const a = (j / 6) * Math.PI * 2;
    return { p: [0.08 * Math.cos(a), i ? 0.205 : 0.12, 0.05 + 0.1 * Math.sin(a)], c: [0.95, 0.9, 0.78], m: MAT.plastic };
  }, true);
  // keel fin with a lead bulb (seen through the water)
  mb.grid(4, 3, (i, j) => {
    const t = i / 3, x = (j - 1) * 0.013 * (j === 1 ? 1.2 : 1);
    return { p: [x, -0.12 - 0.3 * t, 0.28 - 0.25 * t], c: [0.55, 0.57, 0.6], m: MAT.plastic, n: [j === 1 ? 0 : j === 0 ? -1 : 1, 0, 0] };
  });
  mb.tube([[0, -0.42, -0.14], [0, -0.42, 0.04], [0, -0.42, 0.2]], [0.045, 0.06, 0.03], 8, () => [0.34, 0.36, 0.4], MAT.plastic);
  // rudder
  mb.grid(3, 3, (i, j) => ({ p: [(j - 1) * 0.008, -0.02 - 0.2 * (i / 2), -0.56], c: [0.4, 0.28, 0.2], m: MAT.wood, n: [(j - 1) * 1, 0, 0] }));
  // mast, fore- and backstay, shrouds
  const mast: V3[] = [[0, 0.12, 0.18], [0, 0.55, 0.18], [0, 1.08, 0.18]];
  mb.tube(mast, [0.017, 0.013, 0.008], 6, () => [0.92, 0.9, 0.82], MAT.plastic);
  mb.tube([[0, 1.05, 0.18], [0, 0.55, 0.4], [0, 0.17, 0.62]], [0.0035, 0.0035, 0.0035], 4, () => [0.95, 0.94, 0.9], MAT.rope);
  mb.tube([[0, 1.05, 0.18], [0, 0.55, -0.2], [0, 0.17, -0.52]], [0.0035, 0.0035, 0.0035], 4, () => [0.95, 0.94, 0.9], MAT.rope);
  for (const s of [-1, 1]) mb.tube([[0, 0.9, 0.18], [s * 0.1, 0.5, 0.18], [s * 0.17, 0.16, 0.16]], [0.003, 0.003, 0.003], 4, () => [0.95, 0.94, 0.9], MAT.rope);
  mb.tube([[0, 0.13, -0.5], [0, 0.17, -0.38]], [0.01, 0.008], 5, () => [0.4, 0.28, 0.2], MAT.wood);
  return mb.build();
}
/** main sail in its own frame: pivots about the mast at the origin; boom runs aft along -z; normal +x */
function buildMainsail() {
  const mb = new MeshBuilder();
  const U = 10, V = 12;
  mb.grid(V, U, (j, i) => {
    const u = i / (U - 1), v = j / (V - 1);
    const z = -0.66 * u * (1 - v * 0.82) - 0.01, y = 0.2 + 0.82 * v;
    const panel = Math.floor(v * 5) % 2 ? 0.96 : 1;
    const seam = Math.abs((v * 5) % 1) < 0.03 ? 0.85 : 1;
    const bulge = Math.sin(Math.PI * u) * (1 - 0.6 * v) * Math.min(1, 0.15 + u * 1.2);
    return { p: [0, y, z], n: [1, 0, 0], c: [0.98 * panel * seam, 0.96 * panel * seam, 0.9 * panel * seam], m: MAT.cloth, f: bulge, u, v };
  });
  mb.tube([[0, 0.2, 0], [0, 0.2, -0.34], [0, 0.2, -0.68]], [0.011, 0.011, 0.009], 6, () => [0.8, 0.62, 0.42], MAT.wood);
  return mb.build();
}
function buildJib() {
  const mb = new MeshBuilder();
  const U = 8, V = 10;
  mb.grid(V, U, (j, i) => {
    const u = i / (U - 1), v = j / (V - 1);
    const z = mix(0.58, 0.2, v) - u * (0.46 - 0.2 * v) * (1 - v * 0.3), y = mix(0.18, 0.97, v) + 0.02 * u;
    const bulge = Math.sin(Math.PI * u) * (1 - 0.7 * v);
    return { p: [0, y, z], n: [1, 0, 0], c: [0.99, 0.82, 0.3], m: MAT.cloth, f: bulge, u, v };
  });
  return mb.build();
}
function buildPennant() {
  const mb = new MeshBuilder();
  mb.grid(6, 2, (i, j) => {
    const t = i / 5;
    return { p: [0, (j - 0.5) * 0.05 * (1 - t), -0.02 - 0.22 * t], n: [1, 0, 0], c: [0.9, 0.18, 0.16], m: MAT.cloth, f: t, u: t, v: j };
  });
  return mb.build();
}
function buildRaft() {
  const mb = new MeshBuilder();
  // two sausage floats (orange with a white band) joined by cross beams
  for (const x of [-0.78, 0.78]) {
    const pts: V3[] = [], r: number[] = [];
    for (let i = 0; i < 12; i++) {
      const t = i / 11, z = -0.42 + 0.84 * t;
      pts.push([x, 0.02, z]);
      r.push(0.15 * Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * t)), 0.5));
    }
    mb.tube(pts, r, 10, (t) => (Math.abs(t - 0.5) < 0.13 ? [0.97, 0.95, 0.9] : [1, 0.5, 0.12]), MAT.plastic);
  }
  for (const z of [-0.26, 0.26]) mb.tube([[-0.78, 0.07, z], [0, 0.1, z], [0.78, 0.07, z]], [0.028, 0.03, 0.028], 6, () => [0.7, 0.52, 0.34], MAT.wood);
  // the screen: a tilted slatted panel on posts (faces +z)
  const H = 0.95, W = 1.15, TILT = 0.2;
  for (const x of [-W * 0.92, 0, W * 0.92]) mb.tube([[x, 0.08, 0.0], [x, 0.08 + H * 0.5, -TILT * 0.5], [x, 0.1 + H, -TILT]], [0.026, 0.024, 0.02], 6, () => [0.8, 0.82, 0.84], MAT.plastic);
  const slats = 6;
  for (let s = 0; s < slats; s++) {
    const y0 = 0.14 + (s / slats) * H, y1 = y0 + (H / slats) * 0.76;
    const zc = (y: number) => -TILT * ((y - 0.1) / H);
    const col: V3 = s % 2 ? [0.12, 0.62, 0.66] : [0.98, 0.82, 0.28];
    mb.grid(2, 2, (i, j) => {
      const y = i ? y1 : y0;
      return { p: [(j ? 1 : -1) * W, y, zc(y)], n: [0, 0.2, 1], c: col, m: MAT.plastic };
    });
    mb.grid(2, 2, (i, j) => {
      const y = i ? y1 : y0;
      return { p: [(j ? 1 : -1) * W, y, zc(y) - 0.035], n: [0, 0, -1], c: [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8], m: MAT.plastic };
    });
    mb.grid(2, 2, (i, j) => ({ p: [(j ? 1 : -1) * W, y1, zc(y1) + (i ? 0 : -0.035)], n: [0, 1, 0], c: col, m: MAT.plastic }));
  }
  mb.tube([[0, 0.1 + H, -TILT], [0, 0.1 + H + 0.22, -TILT]], [0.012, 0.008], 5, () => [0.9, 0.9, 0.9], MAT.plastic);
  return mb.build();
}
function buildBuoy() {
  const mb = new MeshBuilder();
  const S = 12, C = 14;
  mb.grid(S, C, (i, j) => {
    const t = i / (S - 1), a = (j / C) * Math.PI * 2;
    const th = Math.PI * t;
    const r = 0.2 * Math.sin(th), y = 0.22 * -Math.cos(th) + 0.02;
    const band = Math.abs(t - 0.5) < 0.12;
    const col: V3 = band ? [0.97, 0.95, 0.9] : t < 0.5 ? [1, 0.42, 0.12] : [0.95, 0.35, 0.1];
    return { p: [r * Math.cos(a), y, r * Math.sin(a)], n: norm3([Math.sin(th) * Math.cos(a), -Math.cos(th), Math.sin(th) * Math.sin(a)]), c: col, m: MAT.plastic };
  }, true);
  mb.tube([[0, 0.24, 0], [0, 0.45, 0], [0, 0.66, 0]], [0.018, 0.015, 0.01], 6, () => [0.9, 0.9, 0.92], MAT.plastic);
  mb.grid(4, 2, (i, j) => ({ p: [0.0, 0.62 + (j - 0.5) * 0.06 * (1 - i / 3), -0.02 - 0.2 * (i / 3)], n: [1, 0, 0], c: [1, 0.85, 0.2], m: MAT.cloth, f: i / 3 }));
  mb.tube([[0, -0.2, 0], [0, -0.26, 0.0]], [0.025, 0.02], 6, () => [0.4, 0.4, 0.42], MAT.plastic);
  return mb.build();
}
/** drogue (sea anchor) sock, hanging from its mouth at the origin, trailing along +z; flexes with the pull */
function buildSock() {
  const mb = new MeshBuilder();
  const S = 9, C = 14;
  mb.grid(S, C, (i, j) => {
    const t = i / (S - 1), a = (j / C) * Math.PI * 2;
    const r = mix(0.3, 0.1, Math.pow(t, 0.8)) * (1 + 0.06 * Math.sin(t * 9));
    const stripe = Math.floor((j / C) * 8) % 2;
    return { p: [r * Math.cos(a), r * Math.sin(a), 0.1 + t * 0.95], n: norm3([Math.cos(a), Math.sin(a), -0.25]), c: stripe ? [1, 0.46, 0.12] : [0.98, 0.95, 0.88], m: MAT.cloth, f: Math.sin(Math.PI * Math.min(1, t * 1.2)) * 0.6, u: t, v: j / C };
  }, true);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    mb.tube([[0.3 * Math.cos(a), 0.3 * Math.sin(a), 0.1], [0.14 * Math.cos(a), 0.14 * Math.sin(a), -0.15], [0, 0, -0.3]], [0.006, 0.006, 0.006], 4, () => [0.95, 0.94, 0.9], MAT.rope);
  }
  return mb.build();
}
function buildCanopy() {
  const mb = new MeshBuilder();
  const G = 12, R = 9;
  mb.grid(R, G * 4 + 1, (i, j) => {
    const t = i / (R - 1), gore = j / 4;
    const a = (j / (G * 4)) * Math.PI * 2;
    const ph = t * Math.PI * 0.47;
    const scallop = 1 - 0.07 * Math.pow(Math.abs(((gore % 1) - 0.5) * 2), 2) * sstep(0.6, 1, t);
    const r = Math.sin(ph) * scallop, y = Math.cos(ph) * 0.62;
    const odd = Math.floor(gore) % 2;
    const seam = Math.abs(gore % 1) < 0.04 || Math.abs((gore % 1) - 1) < 0.04;
    const base: V3 = odd ? [1, 0.45, 0.4] : [0.99, 0.96, 0.88];
    const k = seam ? 0.78 : 1;
    return { p: [r * Math.cos(a), y, r * Math.sin(a)], n: norm3([Math.sin(ph) * Math.cos(a), Math.cos(ph) * 1.4, Math.sin(ph) * Math.sin(a)]), c: [base[0] * k, base[1] * k, base[2] * k], m: MAT.cloth, f: Math.sin(Math.PI * Math.min(1, t * 1.1)), u: t, v: j / (G * 4) };
  }, true);
  return mb.build();
}
function buildRope() {
  const mb = new MeshBuilder();
  const pts: V3[] = [];
  for (let i = 0; i <= 8; i++) pts.push([0, 0, i / 8]);
  mb.tube(pts, pts.map(() => 0.01), 5, (t) => (Math.floor(t * 40) % 2 ? [0.9, 0.86, 0.74] : [0.78, 0.72, 0.58]), MAT.rope, 0, 1, false);
  return mb.build();
}

const BUILDERS: Record<string, () => ReturnType<MeshBuilder["build"]>> = {
  pad: buildPad, lotus: buildLotus, reed: buildReedLeaf, cattail: buildCattail, leaf: buildLeaf, petal: buildPetal, log: buildLog,
  hull: buildHull, mainsail: buildMainsail, jib: buildJib, pennant: buildPennant, raft: buildRaft, buoy: buildBuoy, sock: buildSock,
  canopy: buildCanopy, rope: buildRope,
};
const buildAny = (key: string) => {
  if (BUILDERS[key]) return BUILDERS[key]();
  const m = /^(rock|isle):(\d+)$/.exec(key);
  if (m) return buildRock(+m[2], m[1] === "isle");
  throw new Error("unknown flora mesh " + key);
};
// draw order: solid, low things first; thin cloth and tall stems last
const ORDER = ["rock", "isle", "pad", "log", "raft", "hull", "buoy", "lotus", "leaf", "petal", "mainsail", "jib", "pennant", "sock", "rope", "reed", "cattail", "canopy"];
const orderOf = (k: string) => {
  const i = ORDER.indexOf(k.split(":")[0]);
  return i < 0 ? 99 : i;
};

// ------------------------------------------------------------------------------------------------ shaders
const FIELD_FN = `
uniform highp sampler2D uField;
vec4 field(vec2 p){
  vec2 f=(p-vec2(${OX.toFixed(6)},${OZ.toFixed(6)}))/${GRID.dx.toFixed(7)};
  f=clamp(f,vec2(0),vec2(${GRID.nx - 1}.0,${GRID.nz - 1}.0)-.001);
  ivec2 i=ivec2(f); vec2 t=fract(f);
  return mix(mix(texelFetch(uField,i,0),texelFetch(uField,i+ivec2(1,0),0),t.x),mix(texelFetch(uField,i+ivec2(0,1),0),texelFetch(uField,i+ivec2(1,1),0),t.x),t.y);
}`;
export const vertFlora = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec3 aCol;
layout(location=3) in vec2 aMF;
layout(location=4) in vec2 aUV;
layout(location=5) in vec4 iA; // x z yaw scale
layout(location=6) in vec4 iB; // bendX bendZ phase flutter
layout(location=7) in vec4 iC; // tint rgb, y0
layout(location=8) in vec4 iD; // roll pitch billow stretch
layout(location=9) in vec4 iE; // surface tilt x z, wet, aux
uniform vec2 uCenter,uHalf;
uniform float uTime;
${FIELD_FN}
out vec3 vN,vW,vC,vT,vL;
out vec4 vM;
out vec2 vUV;
out vec4 vX;
mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1,0,0, 0,c,s, 0,-s,c);}
mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0, -s,c,0, 0,0,1);}
mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0,-s, 0,1,0, s,0,c);}
void main(){
  vec3 p=aPos,n=aNrm; float mat=aMF.x,fx=aMF.y;
  if(iD.w>0.) p.z*=iD.w;
  // cloth: pressure billow along the normal, plus a flutter whose amplitude grows with luffing
  if(mat>4.5&&mat<5.5){
    p+=n*iD.z*fx;
    float fl=sin(uTime*(15.+iB.z*2.)+p.y*9.+p.z*6.+iB.z)*iB.w*(0.35+fx);
    p+=n*fl*0.05;
  }
  // foliage: aeroelastic flutter (fast, small, perpendicular to the blade); bending (slow) is weighted by flex^2 below
  if(mat>1.5&&mat<2.5){
    float f2=sin(uTime*(6.+iB.z*0.8)+iB.z*9.+p.y*5.)*iB.w*0.045*fx;
    p.z+=f2; p.x+=f2*0.5*sin(uTime*3.+iB.z);
  }
  float bl=length(iB.xy);
  mat3 R=ry(iA.z)*rx(iD.y)*rz(iD.x);
  vec3 wp=R*(p*iA.w);
  float f2=fx*fx;
  wp.xz+=iB.xy*f2*iA.w;
  wp.y*=1.-0.3*bl*f2;
  n=R*n;
  vec3 w=vec3(iA.x,iC.w,iA.y)+wp;
  // sit on the moving water surface
  w.y+=iE.x*wp.x+iE.y*wp.z;
  n.xz-=iE.xy*0.8;
  // underwater parts are refracted by the live wave slope (the same field the water is shaded from)
  float h=field(w.xz).r;
  if(w.y<h){
    float d=h-w.y; vec2 e=vec2(.1,0.);
    vec2 g=vec2(field(w.xz+e.xy).r-field(w.xz-e.xy).r,field(w.xz+e.yx).r-field(w.xz-e.yx).r)*5.;
    w.xz-=g*d*.55; w.x+=sin(uTime*2.1+w.z*4.)*.006*d;
  }
  vN=normalize(n); vW=w; vC=aCol; vT=iC.rgb; vL=p; vM=vec4(mat,fx,iB.z,iE.z); vUV=aUV; vX=vec4(iD.z,iB.w,iE.w,0.);
  gl_Position=vec4((w.x-uCenter.x)/uHalf.x,-(w.z-uCenter.y-w.y*.38)/uHalf.y,-w.y*.05,1.);
}`;
export const fragFlora = `#version 300 es
precision highp float;
in vec3 vN,vW,vC,vT,vL;
in vec4 vM;
in vec2 vUV;
in vec4 vX;
out vec4 outColor;
uniform float uTime,uAlpha;
uniform vec3 uPal[4];
${FIELD_FN}
float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
void main(){
  int mat=int(vM.x+.5);
  vec3 n=normalize(vN);
  bool thin=(mat==2||mat==3||mat==5);
  if(thin&&!gl_FrontFacing) n=-n;
  vec3 L=normalize(vec3(-.46,.86,-.38)),V=vec3(0,1,0);
  vec4 fw=field(vW.xz);
  float below=vW.y-fw.r;
  vec3 alb=vC*vT;
  if(mat==5&&vC.r>.95&&vC.g>.42&&vC.g<.5&&vC.b>.35&&vC.b<.45) alb=uPal[int(vX.z+.5)&3]*vT*(.8+.2*vC.r);
  float spec=.12,shin=24.,trans=0.,ao=1.,rim=.25;
  vec3 transCol=vec3(.55,.9,.25);
  if(mat==1){ // waxy lily pad: veins, a cuticle that beads water, microscopic ridges
    float r=vUV.x,v=vUV.y;
    float d=abs(fract(v*19.+.5)-.5);
    float vein=(1.-smoothstep(.012,.05+.03*r,d))*smoothstep(.05,.3,r)*(1.-smoothstep(.85,1.,r)*.7);
    float ring=.5+.5*sin(r*34.+vn(vL.xz*6.)*3.);
    alb*=1.-.3*vein; alb=mix(alb,alb*1.14,ring*.12);
    float blot=smoothstep(.62,.8,vn(vL.xz*5.+3.1)); alb=mix(alb,vec3(.42,.26,.1),blot*.42*smoothstep(.5,1.,r));
    vec2 q=vL.xz*7.5; vec2 cid=floor(q); float pres=step(.7,h21(cid)); vec2 ctr=vec2(.25+.5*h21(cid+3.),.25+.5*h21(cid+7.)); float rad=.1+.12*h21(cid+11.);
    vec2 dd=(fract(q)-ctr); float dl=length(dd);
    float drop=pres*(1.-smoothstep(rad*.85,rad,dl));
    n=normalize(n+vec3(dd.x,0.,dd.y)/max(rad,.05)*.9*drop);
    alb=mix(alb,alb*.55+vec3(.1,.18,.14),pres*smoothstep(rad*.7,rad*1.05,dl)*(1.-smoothstep(rad*1.05,rad*1.3,dl))*.8);
    spec=.55; shin=95.; trans=.22; rim=.55;
    alb+=vec3(pow(max(dot(n,normalize(L+V)),0.),240.)*drop*2.8);
  } else if(mat==2){ // leaf blade: translucent, thin, glossy cuticle on top
    trans=.7; spec=.28; shin=52.; transCol=vec3(.66,.95,.22);
    ao=mix(.55,1.,smoothstep(0.,.5,below));
    alb*=.92+.16*vn(vL.xy*16.+vL.z*5.);
  } else if(mat==3){ // petal: subsurface scattering, thicker (whiter, less transmissive) at the base
    float th=1.-smoothstep(.0,.55,vUV.x);
    trans=.5*(1.-th*.55); transCol=vec3(1.,.6,.72); spec=.16; shin=30.;
    alb=mix(alb,vec3(1.,.97,.9),th*.55);
    float vein=smoothstep(.88,1.,abs(sin(vUV.y*22.+vUV.x*2.)));
    alb*=1.-.07*vein;
  } else if(mat==4){ // driftwood: bark fissures and sun-bleached grain
    float g=vn(vec2(vL.z*9.,atan(vL.x,vL.y)*3.));
    alb*=.72+.5*g; alb=mix(alb,vec3(.6,.55,.46),smoothstep(.55,.9,vn(vL.xz*7.+vL.y*3.))*.35);
    spec=.07; shin=14.;
  } else if(mat==5){ // sailcloth: weave, light passes through, soft sheen
    float wv=.5+.25*sin(vUV.x*220.)+.25*sin(vUV.y*220.);
    alb*=.95+.05*wv; trans=.55; transCol=alb*vec3(1.,.97,.9); spec=.1; shin=18.;
  } else if(mat==6){ spec=.7; shin=90.; rim=.45; }
  else if(mat==7){ spec=.05; shin=10.; alb*=.9+.1*sin(vL.z*160.); }
  else if(mat==8){ // stone: bedding planes, lichen, a dark wet band and algae at the waterline
    float strata=vn(vec2(vL.y*7.+vn(vL.xz*3.)*2.,vL.x*.4+vL.z*.3));
    float grain=vn(vL.xz*34.+vL.y*21.);
    alb*=.8+.35*strata; alb*=.9+.2*grain;
    n=normalize(n+vec3(grain-.5,0.,vn(vL.zx*30.+vL.y*19.)-.5)*.2);
    float lichen=smoothstep(.66,.82,vn(vL.xz*13.+2.4)+.2*grain)*smoothstep(.1,.5,n.y);
    alb=mix(alb,vec3(.62,.66,.42),lichen*.4);
    spec=.06; shin=16.;
  } else if(mat==9){ spec=.12; shin=26.; ao=mix(.55,1.,smoothstep(0.,.5,below)); }
  // wetness: darker, glossier within a hand's breadth above the surface, and for anything that rose out of the lake
  float wet=clamp(smoothstep(.2,0.,below)+vM.w,0.,1.);
  alb=mix(alb,alb*vec3(.62,.7,.68),wet*(mat==8||mat==4?.75:.28));
  spec*=1.+wet*1.2; shin=mix(shin,shin*1.8,wet);
  // lighting: one sun, one sky, one lake
  float ndl=dot(n,L);
  float dif=max(ndl,0.)*.8+(ndl*.5+.5)*.2;
  vec3 sky=vec3(.58,.79,.92)*(.42+.4*n.y);
  vec3 bounce=vec3(.1,.5,.5)*clamp(-n.y*.5+.5,0.,1.)*.4*(.5+.5*exp(-max(below,0.)*2.));
  vec3 col=alb*(vec3(1.,.98,.9)*dif*.98+sky*.55+bounce)*ao;
  // transmission through thin tissue: brightest when the sun is behind it
  float back=max(dot(-n,L),0.);
  col+=transCol*alb*trans*(.18+.9*back)*.9;
  float sp=pow(max(dot(n,normalize(L+V)),0.),shin);
  col+=vec3(1.,.98,.9)*sp*spec*(.4+rim);
  col+=vec3(.7,.88,.95)*pow(1.-max(n.y,0.),2.)*rim*.12;
  float alpha=uAlpha;
  if(mat==2||mat==3) alpha*=clamp(vX.z,0.,1.);
  if(below<0.){
    float d=-below;
    float ex=1.-exp(-d*2.3);
    // Beer-Lambert-ish: red dies first, the rest of the light bends toward the lake's green-blue
    col=mix(col*vec3(.55,.86,.92),vec3(.02,.2,.25),ex*.8);
    float caus=smoothstep(.55,1.,vn(vW.xz*5.5+uTime*.5)*.6+vn(vW.xz*9.-uTime*.7)*.5);
    col+=vec3(.08,.26,.24)*caus*exp(-d*2.2);
    alpha*=mix(.96,.12,1.-exp(-d*1.6));
  }
  float men=exp(-pow(below*34.,2.));
  col=mix(col,vec3(.88,.98,1.),men*.5);
  outColor=vec4(clamp(col,0.,1.),alpha);
}`;

// ------------------------------------------------------------------------------------------------ GPU side
interface GlMesh { vao: WebGLVertexArrayObject; vbo: WebGLBuffer; ibo: WebGLBuffer; inst: WebGLBuffer[]; n: number; cap: number[]; data: Float32Array; count: number }
const IF = 20;
export type Put = Partial<{ bx: number; bz: number; ph: number; fl: number; r: number; g: number; b: number; y: number; roll: number; pitch: number; bill: number; len: number; tx: number; tz: number; wet: number; hue: number; opacity: number }>;

export class FloraPass {
  private g: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private meshes = new Map<string, GlMesh>();
  private loc = new Map<string, WebGLUniformLocation | null>();
  constructor(g: WebGL2RenderingContext, prog: WebGLProgram) {
    this.g = g;
    this.prog = prog;
  }
  private U(n: string) {
    let l = this.loc.get(n);
    if (l === undefined) { l = this.g.getUniformLocation(this.prog, n); this.loc.set(n, l); }
    return l;
  }
  private mesh(key: string): GlMesh {
    let m = this.meshes.get(key);
    if (m) return m;
    const g = this.g, geo = buildAny(key);
    const vao = g.createVertexArray()!;
    g.bindVertexArray(vao);
    const vbo = g.createBuffer()!;
    g.bindBuffer(g.ARRAY_BUFFER, vbo);
    g.bufferData(g.ARRAY_BUFFER, geo.v, g.STATIC_DRAW);
    const S = FLOATS * 4;
    const attr = (l: number, size: number, off: number) => { g.enableVertexAttribArray(l); g.vertexAttribPointer(l, size, g.FLOAT, false, S, off * 4); };
    attr(0, 3, 0); attr(1, 3, 3); attr(2, 3, 6); attr(3, 2, 9); attr(4, 2, 11);
    const ibo = g.createBuffer()!;
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ibo);
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, geo.i, g.STATIC_DRAW);
    const inst: WebGLBuffer[] = [], cap = 64;
    for (let slot = 0; slot < 3; slot++) {
      const buffer = g.createBuffer()!; inst.push(buffer);
      g.bindBuffer(g.ARRAY_BUFFER, buffer);
      g.bufferData(g.ARRAY_BUFFER, cap * IF * 4, g.DYNAMIC_DRAW);
    }
    for (let k = 0; k < 5; k++) {
      g.enableVertexAttribArray(5 + k);
      g.vertexAttribPointer(5 + k, 4, g.FLOAT, false, IF * 4, k * 16);
      g.vertexAttribDivisor(5 + k, 1);
    }
    m = { vao, vbo, ibo, inst, n: geo.i.length, cap: [cap, cap, cap], data: new Float32Array(cap * IF), count: 0 };
    this.meshes.set(key, m);
    return m;
  }
  begin() {
    for (const m of this.meshes.values()) m.count = 0;
  }
  /** One instance. Layout: a = x z yaw scale | b = bendX bendZ phase flutter | c = tint rgb + y0 | d = roll pitch billow stretch | e = tiltX tiltZ wet */
  put(key: string, x: number, z: number, yaw: number, sc: number, o: Put = {}) {
    const m = this.mesh(key);
    if ((m.count + 1) * IF > m.data.length) {
      const nd = new Float32Array(m.data.length * 2);
      nd.set(m.data);
      m.data = nd;
    }
    const d = m.data, k = m.count++ * IF;
    d[k] = x; d[k + 1] = z; d[k + 2] = yaw; d[k + 3] = sc;
    d[k + 4] = o.bx ?? 0; d[k + 5] = o.bz ?? 0; d[k + 6] = o.ph ?? 0; d[k + 7] = o.fl ?? 0;
    d[k + 8] = o.r ?? 1; d[k + 9] = o.g ?? 1; d[k + 10] = o.b ?? 1; d[k + 11] = o.y ?? 0;
    d[k + 12] = o.roll ?? 0; d[k + 13] = o.pitch ?? 0; d[k + 14] = o.bill ?? 0; d[k + 15] = o.len ?? 0;
    d[k + 16] = o.tx ?? 0; d[k + 17] = o.tz ?? 0; d[k + 18] = o.wet ?? 0; d[k + 19] = o.hue ?? o.opacity ?? 1;
  }
  get active() {
    for (const m of this.meshes.values()) if (m.count) return true;
    return false;
  }
  /** Submit everything queued since begin() as one instanced draw per mesh. */
  flush(cam: number[], half: number[], now: number, fieldTex: WebGLTexture, pal: Float32Array, alpha = 1, slot = 0) {
    const g = this.g;
    if (!this.active) return;
    g.useProgram(this.prog);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, fieldTex);
    g.uniform1i(this.U("uField"), 0);
    g.uniform2fv(this.U("uCenter"), cam);
    g.uniform2fv(this.U("uHalf"), half);
    g.uniform1f(this.U("uTime"), now);
    g.uniform1f(this.U("uAlpha"), alpha);
    g.uniform3fv(this.U("uPal[0]"), pal);
    g.enable(g.BLEND);
    g.blendFuncSeparate(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.ONE, g.ONE_MINUS_SRC_ALPHA);
    const keys = [...this.meshes.keys()].sort((a, b) => orderOf(a) - orderOf(b));
    for (const k of keys) {
      const m = this.meshes.get(k)!;
      if (!m.count) continue;
      g.bindVertexArray(m.vao);
      g.bindBuffer(g.ARRAY_BUFFER, m.inst[slot]);
      for (let a = 0; a < 5; a++) g.vertexAttribPointer(5 + a, 4, g.FLOAT, false, IF * 4, a * 16);
      if (m.count > m.cap[slot]) {
        m.cap[slot] = m.data.length / IF;
        g.bufferData(g.ARRAY_BUFFER, m.cap[slot] * IF * 4, g.DYNAMIC_DRAW);
      }
      g.bufferSubData(g.ARRAY_BUFFER, 0, m.data, 0, m.count * IF);
      g.drawElementsInstanced(g.TRIANGLES, m.n, g.UNSIGNED_SHORT, 0, m.count);
    }
    g.bindVertexArray(null);
    g.disable(g.BLEND);
  }
  dispose() {
    const g = this.g;
    for (const m of this.meshes.values()) { g.deleteVertexArray(m.vao); g.deleteBuffer(m.vbo); g.deleteBuffer(m.ibo); for (const buffer of m.inst) g.deleteBuffer(buffer); }
    this.meshes.clear();
  }
}

// ------------------------------------------------------------------------------------------------ toy rigs
export interface ToyPose {
  x: number; z: number; y: number; yaw: number; sc: number;
  tx?: number; tz?: number; // water-surface tilt (slope)
  heel?: number; trim?: number; luff?: number;
  windX?: number; windZ?: number; load?: number; t?: number;
}
export const FLORA_TOYS = new Set(["sail", "windbreak", "drogue"]);

/** Queue every part of a wind toy. The same function builds the in-game body, the thrown toy and the tray thumbnail. */
export function emitToy(fl: FloraPass, kind: string, p: ToyPose, now: number) {
  const tilt = { tx: p.tx ?? 0, tz: p.tz ?? 0 };
  const t = p.t ?? now;
  if (kind === "sail") {
    const s = p.sc, heel = p.heel ?? 0, trim = p.trim ?? 0.5, luff = p.luff ?? 0;
    const bob = Math.sin(t * 2.3) * 0.012 * s;
    fl.put("hull", p.x, p.z, p.yaw, s, { y: p.y + bob + 0.02 * s, roll: heel, ...tilt, wet: 0.25 });
    const cs = Math.cos(p.yaw), sn = Math.sin(p.yaw);
    const mx = p.x + sn * 0.18 * s, mz = p.z + cs * 0.18 * s;
    const side = -Math.sign(trim || 1);
    const bill = side * (0.16 + 0.04 * Math.sin(t * 1.7)) * (1 - luff);
    fl.put("mainsail", mx, mz, p.yaw + trim, s, { y: p.y + 0.02 * s + bob, roll: heel * 0.6, bill, fl: luff * 1.8, ph: 1.3, ...tilt });
    fl.put("jib", p.x, p.z, p.yaw, s, { y: p.y + 0.02 * s + bob, roll: heel, bill: side * 0.14 * (1 - luff), fl: luff * 1.4, ph: 4.1, ...tilt });
    const wy = Math.atan2(-(p.windX ?? 0), -(p.windZ ?? 1));
    fl.put("pennant", mx, mz, wy, s, { y: p.y + 1.1 * s + bob, fl: 0.6 + Math.hypot(p.windX ?? 0, p.windZ ?? 0) * 0.25, ph: 2.2, ...tilt });
  } else if (kind === "windbreak") {
    fl.put("raft", p.x, p.z, p.yaw, p.sc * 0.92, { y: p.y + Math.sin(t * 1.9) * 0.01, ...tilt, wet: 0.2 });
  } else if (kind === "drogue") {
    const s = p.sc, load = p.load ?? 0;
    fl.put("buoy", p.x, p.z, p.yaw, s, { y: p.y + Math.sin(t * 2.1) * 0.012, ...tilt, wet: 0.3 });
    fl.put("sock", p.x, p.z, p.yaw + Math.PI, s, { y: p.y - 0.34 * s, pitch: 0.55 + 0.25 * load, bill: 0.05 + 0.08 * load, fl: 0.5 + load, ph: 0.4, ...tilt, wet: 1 });
  }
}
