// Procedural 3D PBR mesh builders for RIPPLE Chapter 02 (and reusable across future chapters).
// Every mesh outputs interleaved Float32Array vertices of stride 10 floats:
// [px, py, pz, nx, ny, nz, r, g, b, gloss] + Uint16Array indices (compatible directly with vertMesh/fragMesh).

export interface ProcMeshData {
  verts: Float32Array;
  idx: Uint16Array;
  mat: 0 | 1 | 2 | 3; // 0: glossy toy, 1: botanical SSS, 2: stone/wood grain, 3: woven sail/silk
}

class MeshBuilder {
  v: number[] = [];
  i: number[] = [];
  get count() {
    return this.v.length / 10;
  }
  add(x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number, gloss: number) {
    const id = this.count;
    this.v.push(x, y, z, nx, ny, nz, r, g, b, gloss);
    return id;
  }
  tri(a: number, b: number, c: number) {
    this.i.push(a, b, c);
  }
  quad(a: number, b: number, c: number, d: number) {
    this.i.push(a, b, c, a, c, d);
  }
  /** Recompute vertex normals over the vertex slice [vStart, count) and index slice [iStart, i.length). */
  recomputeNormals(vStart = 0, iStart = 0) {
    const { v, i } = this;
    for (let k = vStart; k < this.count; k++) {
      v[k * 10 + 3] = 0;
      v[k * 10 + 4] = 0;
      v[k * 10 + 5] = 0;
    }
    for (let k = iStart; k < i.length; k += 3) {
      const a = i[k] * 10,
        b = i[k + 1] * 10,
        c = i[k + 2] * 10;
      const e1x = v[b] - v[a],
        e1y = v[b + 1] - v[a + 1],
        e1z = v[b + 2] - v[a + 2];
      const e2x = v[c] - v[a],
        e2y = v[c + 1] - v[a + 1],
        e2z = v[c + 2] - v[a + 2];
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      v[a + 3] += nx; v[a + 4] += ny; v[a + 5] += nz;
      v[b + 3] += nx; v[b + 4] += ny; v[b + 5] += nz;
      v[c + 3] += nx; v[c + 4] += ny; v[c + 5] += nz;
    }
    for (let k = vStart; k < this.count; k++) {
      const o = k * 10 + 3;
      const l = Math.hypot(v[o], v[o + 1], v[o + 2]) || 1;
      v[o] /= l; v[o + 1] /= l; v[o + 2] /= l;
    }
  }
  addSphere(
    cx: number, cy: number, cz: number,
    rx: number, ry: number, rz: number,
    segU: number, segV: number,
    colorFn: (ux: number, uy: number, uz: number) => [number, number, number, number],
    dispFn?: (ux: number, uy: number, uz: number) => number,
  ) {
    const vs = this.count, is = this.i.length;
    const ring = segU + 1;
    for (let j = 0; j <= segV; j++) {
      const phi = (j / segV) * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let i = 0; i <= segU; i++) {
        const th = (i / segU) * Math.PI * 2;
        const ux = Math.cos(th) * sp, uy = cp, uz = Math.sin(th) * sp;
        const d = dispFn ? dispFn(ux, uy, uz) : 1;
        const [r, g, b, gl] = colorFn(ux, uy, uz);
        this.add(cx + ux * rx * d, cy + uy * ry * d, cz + uz * rz * d, ux, uy, uz, r, g, b, gl);
      }
    }
    for (let j = 0; j < segV; j++) {
      for (let i = 0; i < segU; i++) {
        const a = vs + j * ring + i;
        this.quad(a, a + ring, a + ring + 1, a + 1);
      }
    }
    this.recomputeNormals(vs, is);
  }
  addTube(
    pts: [number, number, number, number][], // x, y, z, radius
    sides: number,
    colFn: (t: number, ang: number) => [number, number, number, number],
    capEnds = true,
  ) {
    const vs = this.count, is = this.i.length;
    const ring = sides + 1;
    for (let k = 0; k < pts.length; k++) {
      const t = k / Math.max(1, pts.length - 1);
      const [px, py, pz, rad] = pts[k];
      const p0 = pts[Math.max(0, k - 1)], p1 = pts[Math.min(pts.length - 1, k + 1)];
      let tx = p1[0] - p0[0], ty = p1[1] - p0[1], tz = p1[2] - p0[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      const upx = Math.abs(ty) > 0.9 ? 1 : 0, upy = Math.abs(ty) > 0.9 ? 0 : 1, upz = 0;
      let bx = ty * upz - tz * upy, by = tz * upx - tx * upz, bz = tx * upy - ty * upx;
      const bl = Math.hypot(bx, by, bz) || 1;
      bx /= bl; by /= bl; bz /= bl;
      const nx0 = by * tz - bz * ty, ny0 = bz * tx - bx * tz, nz0 = bx * ty - by * tx;
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const dx = bx * ca + nx0 * sa, dy = by * ca + ny0 * sa, dz = bz * ca + nz0 * sa;
        const [r, g, b, gl] = colFn(t, a);
        this.add(px + dx * rad, py + dy * rad, pz + dz * rad, dx, dy, dz, r, g, b, gl);
      }
    }
    for (let k = 0; k < pts.length - 1; k++) {
      for (let s = 0; s < sides; s++) {
        const a = vs + k * ring + s;
        this.quad(a, a + ring, a + ring + 1, a + 1);
      }
    }
    if (capEnds && pts.length >= 2) {
      const [x0, y0, z0] = pts[0];
      const [r0, g0, b0, gl0] = colFn(0, 0);
      const c0 = this.add(x0, y0, z0, 0, -1, 0, r0 * 0.88, g0 * 0.88, b0 * 0.88, gl0);
      for (let s = 0; s < sides; s++) this.tri(c0, vs + s + 1, vs + s);
      const last = pts.length - 1;
      const [x1, y1, z1] = pts[last];
      const [r1, g1, b1, gl1] = colFn(1, 0);
      const c1 = this.add(x1, y1, z1, 0, 1, 0, r1 * 0.94, g1 * 0.94, b1 * 0.94, gl1);
      const base = vs + last * ring;
      for (let s = 0; s < sides; s++) this.tri(c1, base + s, base + s + 1);
    }
    this.recomputeNormals(vs, is);
  }
  addBox(
    cx: number, cy: number, cz: number,
    hx: number, hy: number, hz: number,
    r: number, g: number, b: number, gloss: number,
  ) {
    const faces: [number[], number[][]][] = [
      [[0, 1, 0], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]],
      [[0, -1, 0], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]]],
      [[1, 0, 0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]],
      [[-1, 0, 0], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]],
      [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
      [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
    ];
    for (const [n, cs] of faces) {
      const sh = n[1] > 0 ? 1.04 : n[1] < 0 ? 0.72 : 0.92;
      const base = this.count;
      for (const [sx, sy, sz] of cs) this.add(cx + sx * hx, cy + sy * hy, cz + sz * hz, n[0], n[1], n[2], r * sh, g * sh, b * sh, gloss);
      this.quad(base, base + 1, base + 2, base + 3);
    }
  }
  build(mat: 0 | 1 | 2 | 3): ProcMeshData {
    return { verts: new Float32Array(this.v), idx: new Uint16Array(this.i), mat };
  }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
const sm = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1e-6)));
  return t * t * (3 - 2 * t);
};
function hash3(x: number, y: number, z: number, s: number) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.19) * 43758.5453;
  return h - Math.floor(h);
}
function vnoise3(x: number, y: number, z: number, s: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const c = (dx: number, dy: number, dz: number) => hash3(ix + dx, iy + dy, iz + dz, s);
  return mix(
    mix(mix(c(0, 0, 0), c(1, 0, 0), ux), mix(c(0, 1, 0), c(1, 1, 0), ux), uy),
    mix(mix(c(0, 0, 1), c(1, 0, 1), ux), mix(c(0, 1, 1), c(1, 1, 1), ux), uy),
    uz,
  );
}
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

// ---------- 1. Stratified River Boulders (anchored deeply underwater with flanking cobbles) ----------
function makeRock(variant: number): ProcMeshData {
  const mb = new MeshBuilder();
  const s = 11.3 + variant * 17.7;
  const r = rng(1009 + variant * 7919);
  const tiltX = (r() - 0.5) * 0.28, tiltZ = (r() - 0.5) * 0.28;
  // Random cutting bevel planes for authentic cleaved granite/slate facets
  const planes: [number, number, number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + r() * 0.65;
    const el = 0.25 + r() * 0.82;
    const nx = Math.cos(a) * Math.cos(el), ny = Math.sin(el), nz = Math.sin(a) * Math.cos(el);
    planes.push([nx, ny, nz, 0.72 + r() * 0.18]);
  }
  const rockDisp = (ux: number, uy: number, uz: number) => {
    const n1 = vnoise3(ux * 1.9 + s, uy * 2.5, uz * 1.9, s);
    const n2 = vnoise3(ux * 4.1, uy * 5.2 + s, uz * 4.1, s + 3);
    // sedimentary river-worn ledge terraces
    const strata = Math.sin((uy + n1 * 0.22) * 11.5) * 0.032;
    let d = 0.94 + (n1 - 0.5) * 0.26 + (n2 - 0.5) * 0.08 + strata;
    // flare outward under water so the boulder clearly sits rooted in the riverbed
    if (uy < 0) d *= 1 + (-uy) * 0.24;
    // soft cleaved mineral planes
    for (const [px, py, pz, pd] of planes) {
      const proj = ux * px + uy * py + uz * pz;
      if (proj > pd) d -= (proj - pd) * 0.52;
    }
    return Math.max(0.56, d);
  };
  const baseTone = variant === 0 ? [0.64, 0.67, 0.64] : variant === 1 ? [0.69, 0.66, 0.60] : [0.56, 0.62, 0.64];
  const colorAt = (ux: number, uy: number, uz: number): [number, number, number, number] => {
    const n1 = vnoise3(ux * 2.8 + tiltX, uy * 3.4, uz * 2.8 + tiltZ, s + 7);
    const n2 = vnoise3(ux * 6.5, uy * 7.0, uz * 6.5, s + 19);
    const strataDark = 0.88 + 0.12 * Math.sin((uy + n1 * 0.2) * 14.0);
    // upward dry sunlit mineral crest
    let cr = baseTone[0] * (0.76 + 0.34 * sm(-0.15, 0.75, uy) + (n1 - 0.5) * 0.16) * strataDark;
    let cg = baseTone[1] * (0.78 + 0.30 * sm(-0.15, 0.75, uy) + (n1 - 0.5) * 0.14) * strataDark;
    let cb = baseTone[2] * (0.80 + 0.24 * sm(-0.15, 0.75, uy) + (n2 - 0.5) * 0.14) * strataDark;
    let gl = 0.18 + n2 * 0.12;
    // velvety river moss hugging sunlit upper shoulders
    const mossNoise = vnoise3(ux * 3.2 - 0.4, uy * 2.0, uz * 3.2 - 0.3, s + 41);
    const moss = sm(0.46, 0.74, uy + (mossNoise - 0.48) * 0.55) * sm(0.38, 0.66, mossNoise);
    if (moss > 0) {
      const mr = mix(0.27, 0.48, n2), mg = mix(0.49, 0.67, n1), mbc = mix(0.19, 0.28, n2);
      cr = mix(cr, mr, moss * 0.88);
      cg = mix(cg, mg, moss * 0.88);
      cb = mix(cb, mbc, moss * 0.88);
      gl = mix(gl, 0.08, moss);
    }
    // pale dry lichen flecks on peak
    const lich = sm(0.73, 0.89, n2) * sm(0.55, 0.85, uy) * (1 - moss);
    cr = mix(cr, 0.84, lich * 0.45);
    cg = mix(cg, 0.85, lich * 0.45);
    cb = mix(cb, 0.76, lich * 0.45);
    // algae-darkened submerged root band
    const sub = sm(0.14, -0.35, uy);
    cr = mix(cr, 0.19, sub * 0.62);
    cg = mix(cg, 0.33, sub * 0.52);
    cb = mix(cb, 0.32, sub * 0.45);
    gl = mix(gl, 0.84, sm(0.28, -0.02, uy) * (1 - sub * 0.4));
    return [cr, cg, cb, gl];
  };
  // Main boulder (extends deep below y=0 for real partial submersion!)
  mb.addSphere(0, 0.02, 0, 0.96, 0.68, 0.91, 22, 14, colorAt, rockDisp);
  // Secondary shoulder buttress rock wedged naturally beside the primary slab
  const ba = r() * Math.PI * 2;
  mb.addSphere(
    Math.cos(ba) * 0.46, -0.05, Math.sin(ba) * 0.42,
    0.52, 0.42, 0.47, 14, 10, colorAt,
    (ux, uy, uz) => 0.92 + (vnoise3(ux * 2.7, uy * 3.1, uz * 2.7, s + 91) - 0.5) * 0.24,
  );
  // 4 tucked smooth waterline / half-submerged river cobbles grounding the silhouette
  for (let k = 0; k < 4; k++) {
    const ca = ba + 1.25 + k * 1.18 + (r() - 0.5) * 0.35;
    const dist = 0.68 + r() * 0.22;
    const cr = 0.20 + r() * 0.14;
    const tone = 0.52 + r() * 0.26;
    mb.addSphere(
      Math.cos(ca) * dist, -0.10 + r() * 0.14, Math.sin(ca) * dist,
      cr * (1.1 + r() * 0.25), cr * 0.66, cr * (0.9 + r() * 0.2), 10, 7,
      (_ux, uy) => {
        const w = sm(0.3, -0.4, uy);
        return [mix(tone * 0.98, 0.22, w), mix(tone * 1.0, 0.36, w), mix(tone * 0.95, 0.35, w), mix(0.45, 0.86, w)];
      },
    );
  }
  return mb.build(2);
}

// ---------- 2. Miniature Mossy Garden Pond Islet ----------
function makeIsle(variant: number): ProcMeshData {
  const mb = new MeshBuilder();
  const s = 33.1 + variant * 23.4;
  const r = rng(4409 + variant * 3191);
  // Submerged + emergent terraced slate base collar
  mb.addSphere(
    0, -0.08, 0, 1.02, 0.56, 0.96, 24, 14,
    (ux, uy, uz) => {
      const n = vnoise3(ux * 3.5, uy * 4.0, uz * 3.5, s);
      const grass = sm(0.24, 0.56, uy + (n - 0.5) * 0.25);
      const bank = sm(0.05, 0.28, uy) * (1 - grass);
      const sub = sm(0.12, -0.35, uy);
      let cr = mix(0.56, 0.76, bank), cg = mix(0.60, 0.72, bank), cb = mix(0.57, 0.57, bank);
      cr = mix(cr, mix(0.28, 0.54, n), grass);
      cg = mix(cg, mix(0.56, 0.76, n), grass);
      cb = mix(cb, mix(0.20, 0.30, n), grass);
      cr = mix(cr, 0.20, sub * 0.6);
      cg = mix(cg, 0.36, sub * 0.45);
      cb = mix(cb, 0.34, sub * 0.4);
      return [cr, cg, cb, mix(0.32, 0.10, grass) + sub * 0.4];
    },
    (ux, uy, uz) => {
      const ang = Math.atan2(uz, ux);
      const lobe = 1 + 0.08 * Math.sin(ang * 3 + s) + 0.05 * Math.cos(ang * 5 - s);
      const n = vnoise3(ux * 2.4, uy * 2.8, uz * 2.4, s);
      const flare = uy < 0 ? 1 + (-uy) * 0.22 : 1;
      const crown = uy > 0.4 ? 0.86 : 1;
      return lobe * flare * crown * (0.93 + (n - 0.5) * 0.18);
    },
  );
  // Interlocking rim river boulders framing the islet shoreline
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + r() * 0.45;
    const dist = 0.66 + r() * 0.18;
    const rad = 0.24 + r() * 0.16;
    const g = 0.5 + r() * 0.22;
    mb.addSphere(
      Math.cos(a) * dist, -0.03 + r() * 0.1, Math.sin(a) * dist,
      rad * 1.18, rad * 0.68, rad * 0.92, 10, 7,
      (_ux, uy) => [mix(g * 0.42, g * 1.05, sm(-0.5, 0.7, uy)), mix(g * 0.58, g * 1.06, sm(-0.5, 0.7, uy)), mix(g * 0.58, g * 1.0, sm(-0.5, 0.7, uy)), mix(0.86, 0.28, sm(-0.1, 0.5, uy))],
    );
  }
  // Sculpted pillowy miniature bryophyte moss mounds rising on the dry plateau
  for (let k = 0; k < 3; k++) {
    const a = k * 2.15 + variant * 1.2;
    const dist = k === 0 ? 0.12 : 0.34;
    const rad = k === 0 ? 0.54 : 0.35;
    mb.addSphere(
      Math.cos(a) * dist, 0.30, Math.sin(a) * dist,
      rad, rad * 0.48, rad * 0.9, 12, 8,
      (ux, uy, uz) => {
        const n = vnoise3(ux * 5 + k, uy * 5, uz * 5, s + 12);
        const sun = sm(-0.3, 0.9, uy - ux * 0.35);
        return [mix(0.22, 0.52, sun * 0.7 + n * 0.3), mix(0.47, 0.77, sun * 0.7 + n * 0.3), mix(0.18, 0.30, sun * 0.5 + n * 0.3), 0.12];
      },
    );
  }
  // Charming off-center weathered miniature driftwood stone accent
  mb.addSphere(
    -0.28, 0.44, -0.18, 0.24, 0.18, 0.2, 10, 7,
    (_ux, uy) => [mix(0.45, 0.78, sm(-0.2, 0.8, uy)), mix(0.48, 0.79, sm(-0.2, 0.8, uy)), mix(0.46, 0.75, sm(-0.2, 0.8, uy)), 0.22],
  );
  return mb.build(2);
}

// Separate lush multi-tuft dwarf waterside shrub that sits atop islets & sways delicately in wind!
function makeShrub(): ProcMeshData {
  const mb = new MeshBuilder();
  const puffs: [number, number, number, number, number, number][] = [
    [0, 0.18, 0, 0.27, 0.22, 0.25],
    [-0.19, 0.14, 0.08, 0.20, 0.17, 0.19],
    [0.18, 0.15, 0.06, 0.21, 0.18, 0.20],
    [0.05, 0.14, -0.17, 0.19, 0.16, 0.19],
    [-0.08, 0.28, -0.04, 0.18, 0.15, 0.18],
    [0.10, 0.25, 0.09, 0.15, 0.13, 0.15],
  ];
  puffs.forEach(([x, y, z, rx, ry, rz], k) => {
    mb.addSphere(
      x, y, z, rx, ry, rz, 10, 7,
      (ux, uy, uz) => {
        const n = vnoise3(ux * 4.5 + k * 2.1, uy * 4.5, uz * 4.5, 77);
        const top = sm(-0.5, 0.85, uy - ux * 0.25);
        return [mix(0.14, 0.44, top * 0.75 + n * 0.25), mix(0.38, 0.74, top * 0.75 + n * 0.25), mix(0.16, 0.30, top * 0.5 + n * 0.25), 0.18];
      },
      (ux, uy, uz) => 0.9 + (vnoise3(ux * 3.8 + k * 5, uy * 3.8, uz * 3.8, 19) - 0.5) * 0.24,
    );
  });
  // 3 tiny sunlit cream-pink water-garden blossom buds peeking out of the foliage crown
  for (const [bx, by, bz] of [[-0.14, 0.29, 0.12], [0.16, 0.31, -0.02], [-0.02, 0.39, -0.05]]) {
    mb.addSphere(bx, by, bz, 0.048, 0.04, 0.048, 7, 5, () => [0.99, 0.86, 0.91, 0.35]);
  }
  return mb.build(1);
}

// ---------- 3. Weathered Floating Cedar Driftwood Log ----------
function makeDriftwood(): ProcMeshData {
  const mb = new MeshBuilder();
  const segs = 16;
  const pts: [number, number, number, number][] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = (t - 0.5) * 2.08;
    const z = Math.sin(t * Math.PI * 1.45 - 0.35) * 0.095;
    const y = -0.02 + Math.sin(t * Math.PI) * 0.045;
    const taper = 1.15 - t * 0.34;
    const tipRound = sm(0, 0.09, t) * sm(1, 0.90, t);
    const knot = 1 + 0.16 * Math.exp(-(((t - 0.32) / 0.09) ** 2));
    pts.push([x, y, z, (0.08 + 0.19 * Math.sqrt(tipRound)) * taper * knot]);
  }
  const woodCol = (t: number, ang: number): [number, number, number, number] => {
    const up = Math.sin(ang); // approximate vertical axis in tube cross section
    const flute = Math.sin(ang * 9 + t * 4.5) * 0.5 + Math.cos(ang * 15 - t * 6.0) * 0.25;
    const dry = sm(-0.05, 0.72, up);
    const bleached = sm(0.45, 0.95, up);
    // pale warm sun-bleached cedar crest -> honey-walnut sides -> soaked dark umber belly
    let cr = mix(0.24, mix(0.56, 0.79, bleached), dry) + flute * 0.055;
    let cg = mix(0.20, mix(0.45, 0.72, bleached), dry) + flute * 0.048;
    let cb = mix(0.15, mix(0.34, 0.60, bleached), dry) + flute * 0.038;
    // soft damp river moss streak perched near the root bulge
    const moss = Math.exp(-(((t - 0.28) / 0.16) ** 2)) * sm(0.22, 0.78, up) * sm(-0.2, 0.6, Math.cos(ang * 4 + t * 9));
    cr = mix(cr, 0.29, moss * 0.75);
    cg = mix(cg, 0.52, moss * 0.75);
    cb = mix(cb, 0.21, moss * 0.75);
    return [Math.max(0.08, cr), Math.max(0.08, cg), Math.max(0.06, cb), mix(0.84, 0.16, dry)];
  };
  mb.addTube(pts, 14, woodCol, true);
  // Broken ascending weathered branch stub giving natural silhouette character
  mb.addTube(
    [
      [-0.36, 0.04, 0.02, 0.12],
      [-0.22, 0.15, -0.15, 0.085],
      [-0.10, 0.24, -0.27, 0.048],
    ],
    9,
    woodCol,
    true,
  );
  // Subtle opposing submerged root prong
  mb.addTube(
    [
      [-0.78, -0.02, -0.02, 0.13],
      [-0.95, -0.14, 0.16, 0.08],
      [-1.08, -0.26, 0.26, 0.04],
    ],
    8,
    woodCol,
    true,
  );
  return mb.build(2);
}

// ---------- 4. Botanical 3D Cupped Water-Lily Pad (with raised dichotomous veins, droplets & submerged petiole stem) ----------
function makeLilyPad(variant: number): ProcMeshData {
  const mb = new MeshBuilder();
  const vs = mb.count, is = mb.i.length;
  const segA = 34, segR = 5;
  const notch = variant === 0 ? 0.26 : 0.31;
  const span = Math.PI * 2 - notch * 2;
  const veins = variant === 0 ? 13 : 11;
  const ring = segA + 1;
  for (let j = 0; j <= segR; j++) {
    const fr = j / segR;
    const rad = Math.pow(fr, 0.88);
    for (let i = 0; i <= segA; i++) {
      const fa = i / segA;
      const a = notch + fa * span;
      // softly rounded sinus notch lobes + gentle organic outer waviness + one tiny natural dimple
      const edgeLobe = sm(0, 0.08, fa) * sm(1, 0.92, fa);
      const wave = 1 + 0.026 * Math.sin(a * 5 + variant * 2.3) + 0.014 * Math.cos(a * 9 - variant);
      const nick = 1 - 0.048 * Math.exp(-(((fa - (variant === 0 ? 0.62 : 0.34)) / 0.032) ** 2)) * sm(0.65, 1, fr);
      const r = rad * wave * nick * (0.9 + 0.1 * edgeLobe);
      // raised dichotomous radial veins that split cleanly beyond fr = 0.55
      const v1 = Math.pow(0.5 + 0.5 * Math.cos(fa * veins * Math.PI * 2), 9) * (1 - fr * 0.25) * sm(0.08, 0.25, fr);
      const v2 = Math.pow(0.5 + 0.5 * Math.cos(fa * veins * 2 * Math.PI * 2 + 0.4), 10) * sm(0.48, 0.85, fr) * 0.6;
      const vein = Math.min(1, v1 + v2);
      // naturally concave botanical cup dipping near stem hub and curling subtly upward along rim
      const cup = 0.012 + Math.pow(fr, 3.2) * 0.068 + 0.01 * Math.sin(a * 4 + variant) * fr * fr;
      const y = cup + vein * 0.014 * (1 - fr * 0.45);
      // variegated waxy cuticle coloring: warm jade center -> rich emerald body -> faint bronze-burgundy sun-kissed rim
      const mottle = 0.5 + 0.5 * Math.sin(a * 3.2 + fr * 5.0 + variant * 4.1);
      const rim = sm(0.72, 1.0, fr);
      const hub = 1 - sm(0.0, 0.24, fr);
      let cr = mix(variant === 0 ? 0.22 : 0.26, 0.14, fr * 0.7) + mottle * 0.05;
      let cg = mix(variant === 0 ? 0.61 : 0.58, 0.43, fr * 0.75) + mottle * 0.05;
      let cb = mix(0.28, 0.22, fr * 0.7);
      // warm sunlit wine-olive tinted curled rim edge
      cr = mix(cr, variant === 0 ? 0.43 : 0.38, rim * (0.45 + 0.35 * mottle));
      cg = mix(cg, variant === 0 ? 0.39 : 0.46, rim * 0.45);
      cb = mix(cb, 0.21, rim * 0.5);
      // lighter chartreuse hub + crisp dichotomous raised venation
      cr = mix(cr, 0.54, vein * 0.48 + hub * 0.25);
      cg = mix(cg, 0.80, vein * 0.48 + hub * 0.25);
      cb = mix(cb, 0.42, vein * 0.35 + hub * 0.15);
      const gloss = mix(0.68, 0.42, vein) * (1 - rim * 0.15);
      mb.add(Math.cos(a) * r, y, Math.sin(a) * r, 0, 1, 0, cr, cg, cb, gloss);
    }
  }
  for (let j = 0; j < segR; j++) {
    for (let i = 0; i < segA; i++) {
      const a = vs + j * ring + i;
      mb.quad(a, a + 1, a + ring + 1, a + ring);
    }
  }
  mb.recomputeNormals(vs, is);
  // Glistening beaded micro water droplets resting in the concave waxy dish
  const drops: [number, number, number][] =
    variant === 0
      ? [[-0.36, 0.025, 0.24], [0.22, 0.024, -0.34], [-0.14, 0.022, -0.44]]
      : [[0.32, 0.025, 0.28], [-0.28, 0.024, -0.22]];
  for (const [dx, dy, dz] of drops) {
    mb.addSphere(dx, dy + 0.015, dz, 0.058, 0.036, 0.052, 8, 5, () => [0.84, 0.99, 1.0, 0.98]);
  }
  // Curved submerged underwater petiole stalk anchoring the floating pad toward the gravel floor
  mb.addTube(
    [
      [0, 0.0, 0, 0.048],
      [0.06, -0.22, 0.04, 0.042],
      [-0.04, -0.48, 0.11, 0.038],
      [-0.12, -0.72, 0.14, 0.035],
    ],
    6,
    (t) => [mix(0.16, 0.10, t), mix(0.36, 0.24, t), mix(0.18, 0.15, t), 0.3],
    false,
  );
  return mb.build(1);
}

// ---------- 5. Sculpted Multi-Whorl 3D Lotus Blossom (22 layered cupped spoon petals + receptacle + stamens) ----------
function makeLotus(pink: boolean): ProcMeshData {
  const mb = new MeshBuilder();
  const addPetal = (angle: number, elev: number, len: number, wid: number, cup: number, colBase: number[], colTip: number[], y0: number) => {
    const vs = mb.count, is = mb.i.length;
    const nu = 4, nv = 5;
    const ca = Math.cos(angle), sa = Math.sin(angle);
    for (let j = 0; j <= nv; j++) {
      const v = j / nv; // 0 = base, 1 = pointed arched tip
      const widthEnv = Math.sin(Math.pow(v, 0.72) * Math.PI);
      const pitch = elev + v * (0.48 - elev * 0.22);
      const along = v * len * Math.cos(pitch * 0.55);
      const lift = y0 + v * len * Math.sin(pitch) - Math.pow(v, 2.4) * len * 0.16;
      for (let i = 0; i <= nu; i++) {
        const u = (i / nu) * 2 - 1; // -1..1 across petal width
        const lat = u * wid * widthEnv;
        const bowl = u * u * cup * widthEnv;
        const lx = along;
        const lz = lat;
        const wx = lx * ca - lz * sa;
        const wz = lx * sa + lz * ca;
        const wy = lift + bowl;
        const tipMix = sm(0.28, 1.0, v);
        const edgeGlow = Math.abs(u) * 0.12;
        const r = Math.min(1, mix(colBase[0], colTip[0], tipMix) + edgeGlow * 0.35);
        const g = Math.min(1, mix(colBase[1], colTip[1], tipMix) + edgeGlow * 0.25);
        const b = Math.min(1, mix(colBase[2], colTip[2], tipMix) + edgeGlow * 0.28);
        mb.add(wx, wy, wz, 0, 1, 0, r, g, b, 0.42);
      }
    }
    const ring = nu + 1;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = vs + j * ring + i;
        mb.quad(a, a + ring, a + ring + 1, a + 1);
      }
    }
    mb.recomputeNormals(vs, is);
  };
  // 4 bronze-olive basal calyx sepals
  for (let i = 0; i < 4; i++) addPetal(i * (Math.PI / 2) + 0.2, 0.12, 0.44, 0.13, 0.04, [0.22, 0.42, 0.24], [0.46, 0.38, 0.34], 0.01);
  // Outer whorl: 8 broad recurved petals
  const ob = pink ? [0.97, 0.80, 0.86] : [0.95, 0.94, 0.86];
  const ot = pink ? [0.92, 0.48, 0.64] : [0.99, 0.92, 0.93];
  for (let i = 0; i < 8; i++) addPetal((i / 8) * Math.PI * 2, 0.32, 0.45, 0.145, 0.055, ob, ot, 0.03);
  // Middle whorl: 8 gracefully cupped luminous petals
  const mbc = pink ? [0.99, 0.88, 0.91] : [0.99, 0.96, 0.84];
  const mt = pink ? [0.97, 0.62, 0.76] : [1.0, 0.96, 0.94];
  for (let i = 0; i < 8; i++) addPetal(((i + 0.5) / 8) * Math.PI * 2, 0.68, 0.39, 0.13, 0.06, mbc, mt, 0.045);
  // Inner whorl: 6 delicate upright cradling crown petals
  const ib = pink ? [1.0, 0.94, 0.84] : [1.0, 0.95, 0.72];
  const it = pink ? [0.99, 0.76, 0.85] : [1.0, 0.99, 0.95];
  for (let i = 0; i < 6; i++) addPetal((i / 6) * Math.PI * 2 + 0.18, 1.05, 0.29, 0.105, 0.052, ib, it, 0.06);
  // Central golden seed pod receptacle
  mb.addSphere(0, 0.15, 0, 0.105, 0.085, 0.105, 10, 6, (_x, uy) => [mix(0.84, 0.98, sm(-0.2, 0.8, uy)), mix(0.64, 0.84, sm(-0.2, 0.8, uy)), 0.18, 0.25]);
  // Crown of 12 tiny radiant amber-gold stamen buds
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    mb.addSphere(Math.cos(a) * 0.13, 0.195, Math.sin(a) * 0.13, 0.025, 0.034, 0.025, 6, 4, () => [1.0, 0.85, 0.28, 0.45]);
  }
  return mb.build(1);
}

// ---------- 6. New Toy #1: Classic Miniature Wooden Sailboat (`sail_hull`, `sail_rig`, `sail_pennant`) ----------
function makeSailHull(): ProcMeshData {
  const mb = new MeshBuilder();
  const vs = mb.count, is = mb.i.length;
  const nz = 16, nu = 12;
  // Sleek varnished lapstrake double-ended hull (+z = pointed bow, -z = narrow graceful transom stern)
  const halfBeam = (t: number) => {
    const bow = Math.pow(Math.max(0, 1 - t), 0.62);
    const stern = 0.42 + 0.58 * Math.sin(Math.min(1, t * 2.15) * Math.PI * 0.5);
    return 0.64 * bow * stern;
  };
  const sheerY = (t: number) => 0.34 + 0.18 * Math.pow(t, 2.2) + 0.06 * Math.pow(1 - t, 2);
  const keelY = (t: number) => -0.28 + 0.24 * Math.pow(t, 3.0) + 0.11 * Math.pow(1 - t, 2.2);
  const ring = nu + 1;
  for (let j = 0; j <= nz; j++) {
    const t = j / nz; // 0 = stern (-1.08), 1 = bow (+1.28)
    const z = mix(-1.08, 1.28, t);
    const w = halfBeam(t);
    const sy = sheerY(t), ky = keelY(t);
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1; // -1 port gunwale -> 0 keel -> +1 starboard gunwale
      const au = Math.abs(u);
      const x = Math.sign(u) * w * Math.sin(au * Math.PI * 0.5) * (0.94 + 0.06 * au);
      const y = mix(ky, sy, Math.pow(au, 1.48));
      // Warm maritime terracotta boot stripe near waterline, rich honey-varnished walnut topsides, cream gunwale bead
      let cr = 0.58, cg = 0.32, cb = 0.16, gl = 0.78;
      if (y > sy - 0.065) { cr = 0.96; cg = 0.93; cb = 0.85; gl = 0.68; }
      else if (y < 0.06 && y > -0.10) { cr = 0.90; cg = 0.29; cb = 0.24; gl = 0.82; }
      else if (y <= -0.10) { cr = 0.34; cg = 0.18, cb = 0.12; gl = 0.75; }
      else {
        const plank = 0.94 + 0.06 * Math.sin(au * 22);
        cr *= plank; cg *= plank; cb *= plank;
      }
      mb.add(x, y, z, 0, 1, 0, cr, cg, cb, gl);
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nu; i++) {
      const a = vs + j * ring + i;
      mb.quad(a, a + ring, a + ring + 1, a + 1);
    }
  }
  mb.recomputeNormals(vs, is);
  // Warm cream teak-planked deck cap recessed neatly inside the sheerline
  const ds = mb.count, dis = mb.i.length;
  for (let j = 0; j <= nz; j++) {
    const t = j / nz;
    const z = mix(-1.05, 1.24, t);
    const w = halfBeam(t) * 0.93;
    const sy = sheerY(t) - 0.025;
    for (let i = 0; i <= 4; i++) {
      const u = (i / 4) * 2 - 1;
      const camber = (1 - u * u) * 0.055;
      const caulk = i === 1 || i === 3 ? 0.88 : 1;
      mb.add(u * w, sy + camber, z, 0, 1, 0, 0.91 * caulk, 0.79 * caulk, 0.58 * caulk, 0.58);
    }
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < 4; i++) {
    const a = ds + j * 5 + i;
    mb.quad(a, a + 1, a + 6, a + 5);
  }
  mb.recomputeNormals(ds, dis);
  // Miniature transom cap & cozy inset dark-walnut cockpit coaming rim
  mb.addBox(0, 0.17, -1.04, halfBeam(0) * 0.82, 0.19, 0.05, 0.55, 0.30, 0.15, 0.75);
  mb.addBox(0, 0.39, -0.44, 0.30, 0.055, 0.34, 0.42, 0.22, 0.11, 0.72);
  mb.addBox(0, 0.41, -0.44, 0.22, 0.035, 0.25, 0.24, 0.14, 0.08, 0.5);
  // Deep submerged hydrodynamic weighted keel fin + bulbous brass ballast pod (visible underwater!)
  mb.addBox(0, -0.52, -0.05, 0.055, 0.28, 0.42, 0.28, 0.15, 0.11, 0.7);
  mb.addSphere(0, -0.78, -0.05, 0.10, 0.09, 0.34, 8, 6, () => [0.76, 0.58, 0.24, 0.88]);
  // Rear wooden rudder & petite brass tiller
  mb.addBox(0, -0.32, -0.96, 0.04, 0.22, 0.14, 0.52, 0.26, 0.14, 0.7);
  mb.addTube([[0, 0.44, -0.96, 0.032], [0, 0.49, -0.58, 0.024]], 6, () => [0.89, 0.72, 0.34, 0.88]);
  // Brass mast collar & sleek tapered pale-birch mast rising proudly above deck
  mb.addSphere(0, 0.40, 0.14, 0.11, 0.06, 0.11, 10, 6, () => [0.88, 0.70, 0.30, 0.9]);
  mb.addTube(
    [[0, 0.38, 0.14, 0.065], [0, 1.35, 0.14, 0.048], [0, 2.26, 0.14, 0.032]],
    8,
    (t) => [mix(0.86, 0.93, t), mix(0.71, 0.82, t), mix(0.47, 0.58, t), 0.52],
  );
  // Subtle cream forestay line tensioned to the bow tip
  mb.addTube([[0, 2.18, 0.14, 0.015], [0, 0.52, 1.21, 0.014]], 4, () => [0.95, 0.94, 0.88, 0.4], false);
  return mb.build(0);
}

/** Pivots around the mast axis at (0, 0, 0) in local rig space; camber bulges along +X. */
function makeSailRig(): ProcMeshData {
  const mb = new MeshBuilder();
  const nu = 7, nv = 9;
  const vs = mb.count, is = mb.i.length;
  // Crisp billowing Bermuda-style mainsail with vintage coral & ivory nautical bands
  for (let j = 0; j <= nv; j++) {
    const v = j / nv; // 0 = boom foot, 1 = masthead peak
    const chord = mix(1.18, 0.08, Math.pow(v, 0.92));
    const y = mix(0.60, 2.18, v);
    const bellyV = Math.sin(v * Math.PI * 0.88 + 0.12);
    for (let i = 0; i <= nu; i++) {
      const u = i / nu; // 0 = mast luff, 1 = trailing leech
      const z = -u * chord;
      // realistic airfoil draft peaking ~38% aft of the mast luff
      const draft = Math.sin(Math.pow(u, 0.72) * Math.PI);
      const x = draft * bellyV * 0.42;
      const stripe = (v > 0.18 && v < 0.36) || (v > 0.56 && v < 0.72);
      const shade = 0.92 + 0.08 * draft;
      const cr = (stripe ? 0.95 : 0.99) * shade;
      const cg = (stripe ? 0.34 : 0.96) * shade;
      const cb = (stripe ? 0.29 : 0.89) * shade;
      mb.add(x, y, z, 1, 0.15, 0, cr, cg, cb, 0.22);
    }
  }
  const ring = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = vs + j * ring + i;
    mb.quad(a, a + 1, a + ring + 1, a + ring);
  }
  mb.recomputeNormals(vs, is);
  // Crisp warm cream triangular foresail jib forward of the mast
  const js = mb.count, jis = mb.i.length;
  for (let j = 0; j <= 6; j++) {
    const v = j / 6;
    const chord = mix(0.84, 0.04, v);
    const y = mix(0.62, 1.98, v);
    const bv = Math.sin(v * Math.PI * 0.9 + 0.1);
    for (let i = 0; i <= 4; i++) {
      const u = i / 4;
      const z = mix(0.10, 0.10 + chord, u);
      const draft = Math.sin(u * Math.PI);
      const x = (1 - u) * draft * bv * 0.30 + draft * bv * 0.12;
      const band = v > 0.22 && v < 0.37;
      mb.add(x, y, z, 1, 0.18, 0, band ? 0.18 : 0.99, band ? 0.68 : 0.97, band ? 0.69 : 0.91, 0.22);
    }
  }
  for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) {
    const a = js + j * 5 + i;
    mb.quad(a, a + 5, a + 6, a + 1);
  }
  mb.recomputeNormals(js, jis);
  // Varnished horizontal wooden boom spar beneath the mainsail foot
  mb.addTube([[0, 0.56, 0.02, 0.044], [0, 0.58, -1.24, 0.032]], 7, () => [0.78, 0.57, 0.33, 0.62]);
  return mb.build(3);
}

function makeSailPennant(): ProcMeshData {
  const mb = new MeshBuilder();
  const vs = mb.count, is = mb.i.length;
  for (let i = 0; i <= 5; i++) {
    const u = i / 5;
    const z = u * 0.62; // points along +z (rotated to match live wind direction)
    const x = Math.sin(u * Math.PI * 1.8) * 0.045;
    const h = (1 - u) * 0.13 + 0.01;
    mb.add(x, -h, z, 1, 0.3, 0, 1.0, 0.38, 0.26, 0.3);
    mb.add(x, h, z, 1, 0.3, 0, 1.0, 0.64, 0.26, 0.3);
  }
  for (let i = 0; i < 5; i++) mb.quad(vs + i * 2, vs + i * 2 + 1, vs + i * 2 + 3, vs + i * 2 + 2);
  mb.recomputeNormals(vs, is);
  mb.addSphere(0, 0, 0, 0.055, 0.055, 0.055, 7, 5, () => [0.95, 0.78, 0.32, 0.92]);
  return mb.build(3);
}

// ---------- 7. New Toy #2: Twin-Pontoon Orientable Windbreak (`vane_frame`, `vane_screen`) ----------
// Spanning along local X (width ~2.36 at unit scale), facing wind normal along local ±Z!
function makeVaneFrame(): ProcMeshData {
  const mb = new MeshBuilder();
  for (const side of [-1, 1]) {
    const px = side * 0.94;
    // Sleek buoyant lacquered cedar pontoon float with crisp cream maritime trim stripes
    mb.addTube(
      [
        [px, 0.03, -0.62, 0.04],
        [px, 0.02, -0.44, 0.19],
        [px, 0.01, 0.0, 0.22],
        [px, 0.02, 0.44, 0.19],
        [px, 0.03, 0.62, 0.04],
      ],
      12,
      (t, ang) => {
        const band = (t > 0.19 && t < 0.31) || (t > 0.69 && t < 0.81);
        const top = Math.sin(ang) > 0 ? 1.04 : 0.86;
        if (band) return [0.97 * top, 0.95 * top, 0.88 * top, 0.78];
        return [0.76 * top, 0.45 * top, 0.22 * top, 0.74];
      },
      true,
    );
    // Brass bow/stern tip caps
    mb.addSphere(px, 0.03, 0.61, 0.065, 0.065, 0.065, 7, 5, () => [0.90, 0.73, 0.30, 0.92]);
    mb.addSphere(px, 0.03, -0.61, 0.065, 0.065, 0.065, 7, 5, () => [0.90, 0.73, 0.30, 0.92]);
    // Submerged stabilizing wooden skeg keel beneath each pontoon
    mb.addBox(px, -0.24, 0, 0.038, 0.14, 0.38, 0.26, 0.18, 0.12, 0.65);
    // Vertical bronze upright stanchion post topped with shiny brass finial sphere
    mb.addTube([[px, 0.15, 0, 0.055], [px, 1.12, 0, 0.042]], 8, () => [0.68, 0.50, 0.24, 0.86]);
    mb.addSphere(px, 1.17, 0, 0.088, 0.088, 0.088, 9, 6, () => [0.96, 0.78, 0.30, 0.94]);
    // Angled side brace struts
    mb.addTube([[px, 0.14, 0.36, 0.025], [px, 0.72, 0, 0.022]], 5, () => [0.78, 0.61, 0.32, 0.82]);
    mb.addTube([[px, 0.14, -0.36, 0.025], [px, 0.72, 0, 0.022]], 5, () => [0.78, 0.61, 0.32, 0.82]);
  }
  // Twin slatted crossbeams connecting both pontoons
  mb.addBox(0, 0.15, -0.18, 0.96, 0.045, 0.075, 0.62, 0.36, 0.18, 0.65);
  mb.addBox(0, 0.15, 0.18, 0.96, 0.045, 0.075, 0.62, 0.36, 0.18, 0.65);
  // Center brass mast cleat
  mb.addTube([[0, 0.16, 0, 0.045], [0, 1.08, 0, 0.036]], 7, () => [0.74, 0.56, 0.28, 0.86]);
  return mb.build(0);
}

function makeVaneScreen(): ProcMeshData {
  const mb = new MeshBuilder();
  const nu = 14, nv = 7;
  const vs = mb.count, is = mb.i.length;
  // Slightly curved coastal louvered seafoam-teal & sunlit ivory baffle wing spanning [-1.14, +1.14]
  for (let j = 0; j <= nv; j++) {
    const v = j / nv;
    const y = mix(0.24, 1.04, v);
    const louver = Math.sin(v * Math.PI * 6) * 0.028;
    const archY = Math.sin(v * Math.PI) * 0.08;
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1;
      const x = u * 1.15;
      // gentle catenary curve forward/aft so wind load visually puffs the baffle
      const belly = (1 - u * u) * (0.14 + archY);
      const z = belly + louver;
      const stripe = Math.abs(u) < 0.34 || Math.abs(u) > 0.78;
      const edgeTrim = v < 0.12 || v > 0.88;
      const rib = Math.exp(-(((Math.abs(u) - 0.5) / 0.03) ** 2)) * 0.12;
      let cr = stripe ? 0.18 : 0.98;
      let cg = stripe ? 0.69 : 0.96;
      let cb = stripe ? 0.67 : 0.89;
      if (edgeTrim) { cr = 0.95; cg = 0.68; cb = 0.22; }
      mb.add(x, y, z, 0, 0.18, 1, cr * (1 - rib), cg * (1 - rib), cb * (1 - rib), 0.26);
    }
  }
  const ring = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = vs + j * ring + i;
    mb.quad(a, a + 1, a + ring + 1, a + ring);
  }
  mb.recomputeNormals(vs, is);
  // Top & bottom varnished mahogany batten rails clamping the canvas cleanly
  mb.addBox(0, 1.05, 0.06, 1.18, 0.048, 0.06, 0.54, 0.30, 0.15, 0.72);
  mb.addBox(0, 0.23, 0.06, 1.18, 0.042, 0.055, 0.54, 0.30, 0.15, 0.72);
  return mb.build(3);
}

// ---------- 8. New Toy #3: Vintage Harbor Drift Anchor Float & Submerged Sea-Anchor Drogue Chute ----------
function makeDrogueFloat(): ProcMeshData {
  const mb = new MeshBuilder();
  // Ribbed glossy cream-and-vermilion maritime mooring buoy topped with beveled raw cork collar & brass eye
  mb.addSphere(
    0, 0.08, 0, 0.86, 0.82, 0.86, 18, 14,
    (ux, uy, uz) => {
      const a = Math.atan2(uz, ux);
      const rib = 0.94 + 0.06 * Math.cos(a * 12);
      if (uy > 0.60) {
        // speckled natural raw cork cap
        const sp = 0.88 + 0.14 * hash3(Math.round(ux * 14), Math.round(uy * 14), Math.round(uz * 14), 5);
        return [0.76 * sp, 0.58 * sp, 0.38 * sp, 0.18];
      }
      if (uy > -0.18) {
        // vibrant marine tangerine-vermilion visibility belt
        return [0.97 * rib, 0.40 * rib, 0.18 * rib, 0.85];
      }
      // glazed pearl-ivory lower buoyancy belly with crisp dark teal waterline ring
      if (uy > -0.32) return [0.12, 0.46, 0.52, 0.86];
      return [0.96, 0.94, 0.87, 0.84];
    },
    (ux, uy, uz) => {
      const a = Math.atan2(uz, ux);
      const groove = uy > -0.16 && uy < 0.56 ? 0.03 * Math.cos(a * 12) : 0;
      const flat = uy > 0.68 ? 1 - (uy - 0.68) * 0.45 : 1;
      const flare = uy > 0.56 && uy <= 0.66 ? 1.05 : 1;
      return (1 + groove) * flat * flare;
    },
  );
  // Molded equatorial bumper ring
  const ringPts: [number, number, number, number][] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ringPts.push([Math.cos(a) * 0.86, 0.24, Math.sin(a) * 0.86, 0.085]);
  }
  mb.addTube(ringPts, 6, () => [0.97, 0.94, 0.86, 0.72], false);
  // Raised brass anchor-eye ring crowning the cork cap
  const eyePts: [number, number, number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    eyePts.push([Math.cos(a) * 0.26, 0.92 + Math.sin(a) * 0.24, 0, 0.075]);
  }
  mb.addTube(eyePts, 6, () => [0.93, 0.75, 0.30, 0.94], false);
  // Small bronze keel counterweight stud hanging underwater
  mb.addTube([[0, -0.66, 0, 0.14], [0, -1.04, 0, 0.22]], 8, () => [0.64, 0.50, 0.24, 0.82]);
  return mb.build(0);
}

/** Conical open-mouth sea-anchor chute aligned along +Z (apex spill hole at +1.15, open mouth at 0.35, tow point at -0.45). */
function makeDrogueChute(): ProcMeshData {
  const mb = new MeshBuilder();
  const segA = 16, segL = 5;
  const vs = mb.count, is = mb.i.length;
  const ring = segA + 1;
  for (let j = 0; j <= segL; j++) {
    const v = j / segL; // 0 = wide open mouth (+0.36), 1 = narrow vented tail (+1.38)
    const z = mix(0.34, 1.38, v);
    const baseR = mix(0.66, 0.18, Math.pow(v, 0.86));
    const puff = 1 + Math.sin(v * Math.PI) * 0.16;
    for (let i = 0; i <= segA; i++) {
      const a = (i / segA) * Math.PI * 2;
      const gore = Math.floor((i % segA) / 2);
      const lobe = 1 + 0.08 * Math.abs(Math.sin(a * 4));
      const r = baseR * puff * lobe;
      const stripe = gore % 2 === 0;
      const rim = v < 0.14 || v > 0.88;
      const cr = rim ? 0.98 : stripe ? 0.98 : 0.26;
      const cg = rim ? 0.58 : stripe ? 0.94 : 0.84;
      const cb = rim ? 0.22 : stripe ? 0.80 : 0.82;
      mb.add(Math.cos(a) * r, Math.sin(a) * r * 0.65, z, Math.cos(a), Math.sin(a), -0.3, cr, cg, cb, 0.3);
    }
  }
  for (let j = 0; j < segL; j++) for (let i = 0; i < segA; i++) {
    const a = vs + j * ring + i;
    mb.quad(a, a + ring, a + ring + 1, a + 1);
  }
  mb.recomputeNormals(vs, is);
  // 6 taut braided hemp shroud cords linking the flared mouth ring to the swivel point
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    mb.addTube(
      [[0, 0, -0.45, 0.025], [Math.cos(a) * 0.66, Math.sin(a) * 0.42, 0.36, 0.022]],
      4,
      () => [0.94, 0.84, 0.58, 0.4],
      false,
    );
  }
  return mb.build(3);
}

// ---------- 9. 10-Gore Scalloped Domed 3D Silk Parachute Canopy (for Level 15 & Finale!) ----------
const CHUTE_PALS: [number[], number[]][] = [
  [[0.96, 0.34, 0.35], [0.99, 0.96, 0.87]], // vintage coral & cream
  [[0.98, 0.73, 0.18], [0.99, 0.97, 0.89]], // sunlit amber & ivory
  [[0.16, 0.74, 0.64], [0.98, 0.97, 0.90]], // lagoon seafoam & ivory
  [[0.62, 0.42, 0.94], [0.99, 0.95, 0.92]], // twilight iris & blush
];
function makeChute(palIdx: number): ProcMeshData {
  const mb = new MeshBuilder();
  const [cA, cB] = CHUTE_PALS[palIdx % CHUTE_PALS.length];
  const gores = 10, subU = 3, segV = 7;
  const totalU = gores * subU;
  const ring = totalU + 1;
  const vs = mb.count, is = mb.i.length;
  for (let j = 0; j <= segV; j++) {
    const v = j / segV; // 0 = circular central apex vent, 1 = scalloped drooping hem
    const phi = mix(0.20, Math.PI * 0.54, v);
    const baseR = Math.sin(phi);
    const baseY = Math.cos(phi) * 0.82 + 0.96;
    for (let i = 0; i <= totalU; i++) {
      const a = (i / totalU) * Math.PI * 2;
      const goreIdx = Math.floor(i / subU) % gores;
      const gu = (i % subU) / subU; // 0..1 across one scalloped gore lobe
      const pillow = Math.sin(gu * Math.PI);
      const puff = 1 + pillow * 0.115 * Math.sin(v * Math.PI * 0.88 + 0.12);
      const scallop = v > 0.72 ? pillow * 0.105 * sm(0.72, 1, v) : 0;
      const r = baseR * puff;
      const y = baseY + scallop;
      const seam = i % subU === 0 ? 0.78 : 1.0;
      const hem = v > 0.88 ? 0.90 : 1.0;
      const base = goreIdx % 2 === 0 ? cA : cB;
      const warm = 0.88 + 0.12 * Math.cos(phi);
      mb.add(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a) * baseR, Math.cos(phi), Math.sin(a) * baseR, base[0] * seam * hem * warm, base[1] * seam * hem * warm, base[2] * seam * hem * warm, 0.28);
    }
  }
  for (let j = 0; j < segV; j++) for (let i = 0; i < totalU; i++) {
    const a = vs + j * ring + i;
    mb.quad(a, a + ring, a + ring + 1, a + 1);
  }
  mb.recomputeNormals(vs, is);
  // Crisp braided vent collar ring crowning the central apex opening
  const ventPts: [number, number, number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    ventPts.push([Math.cos(a) * Math.sin(0.2), Math.cos(0.2) * 0.82 + 0.96, Math.sin(a) * Math.sin(0.2), 0.026]);
  }
  mb.addTube(ventPts, 5, () => [0.52, 0.34, 0.22, 0.45], false);
  // 10 taut curved catenary shroud suspension cords converging down to the walnut spreader toggle
  for (let g = 0; g < gores; g++) {
    const a = (g / gores) * Math.PI * 2;
    const rx = Math.cos(a) * Math.sin(Math.PI * 0.54);
    const rz = Math.sin(a) * Math.sin(Math.PI * 0.54);
    const ry = Math.cos(Math.PI * 0.54) * 0.82 + 0.96;
    mb.addTube(
      [
        [rx, ry, rz, 0.013],
        [rx * 0.48, mix(ry, 0.05, 0.52), rz * 0.48, 0.011],
        [Math.cos(a) * 0.09, 0.04, Math.sin(a) * 0.09, 0.011],
      ],
      4,
      () => [0.95, 0.92, 0.83, 0.42],
      false,
    );
  }
  // Turned walnut harness toggle ring above the suspended toy
  mb.addSphere(0, 0.02, 0, 0.13, 0.06, 0.13, 9, 5, () => [0.58, 0.34, 0.18, 0.72]);
  return mb.build(3);
}

let CACHE: Record<string, ProcMeshData> | null = null;
export function getProcMeshes(): Record<string, ProcMeshData> {
  if (CACHE) return CACHE;
  CACHE = {
    rock_0: makeRock(0),
    rock_1: makeRock(1),
    rock_2: makeRock(2),
    isle_0: makeIsle(0),
    isle_1: makeIsle(1),
    shrub: makeShrub(),
    driftwood: makeDriftwood(),
    pad_0: makeLilyPad(0),
    pad_1: makeLilyPad(1),
    lotus_pink: makeLotus(true),
    lotus_cream: makeLotus(false),
    sail_hull: makeSailHull(),
    sail_rig: makeSailRig(),
    sail_pennant: makeSailPennant(),
    vane_frame: makeVaneFrame(),
    vane_screen: makeVaneScreen(),
    drogue_float: makeDrogueFloat(),
    drogue_chute: makeDrogueChute(),
    chute_0: makeChute(0),
    chute_1: makeChute(1),
    chute_2: makeChute(2),
    chute_3: makeChute(3),
  };
  return CACHE;
}
