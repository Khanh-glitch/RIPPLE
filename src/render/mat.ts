// Tiny matrix helpers (column-major, WebGL layout).
export type M3 = Float32Array;
/** Orientation = tilt (map +Y onto normal n) applied after a yaw about +Y. */
export function orient(yaw: number, nx: number, ny: number, nz: number, out: M3 = new Float32Array(9)): M3 {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const ry = [c, 0, -s, 0, 1, 0, s, 0, c]; // column-major
  const l = Math.hypot(nx, ny, nz) || 1;
  nx /= l;
  ny /= l;
  nz /= l;
  let ax = nz,
    az = -nx;
  const sn = Math.hypot(ax, az);
  let R = [1, 0, 0, 0, 1, 0, 0, 0, 1]; // column-major
  if (sn > 1e-5) {
    ax /= sn;
    az /= sn;
    const cs = ny,
      k = 1 - cs;
    const r00 = cs + k * ax * ax,
      r01 = -sn * az,
      r02 = k * ax * az,
      r10 = sn * az,
      r11 = cs,
      r12 = -sn * ax,
      r20 = k * ax * az,
      r21 = sn * ax,
      r22 = cs + k * az * az;
    R = [r00, r10, r20, r01, r11, r21, r02, r12, r22];
  }
  for (let col = 0; col < 3; col++)
    for (let row = 0; row < 3; row++) {
      let sum = 0;
      for (let k = 0; k < 3; k++) sum += R[k * 3 + row] * ry[col * 3 + k];
      out[col * 3 + row] = sum;
    }
  return out;
}

export type M4 = Float32Array;
export const ident4 = (): M4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
export function mul4(a: M4, b: M4, out: M4 = new Float32Array(16)): M4 {
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = s;
    }
  return out;
}
/** Rotation by `ang` about axis (0=x,1=y,2=z) around pivot p. */
export function pivotRot(p: number[], axis: 0 | 1 | 2, ang: number): M4 {
  const c = Math.cos(ang),
    s = Math.sin(ang);
  const R = ident4();
  if (axis === 0) {
    R[5] = c; R[6] = s; R[9] = -s; R[10] = c;
  } else if (axis === 1) {
    R[0] = c; R[2] = -s; R[8] = s; R[10] = c;
  } else {
    R[0] = c; R[1] = s; R[4] = -s; R[5] = c;
  }
  // T(p) R T(-p)
  const T = ident4();
  T[12] = p[0]; T[13] = p[1]; T[14] = p[2];
  const Ti = ident4();
  Ti[12] = -p[0]; Ti[13] = -p[1]; Ti[14] = -p[2];
  return mul4(T, mul4(R, Ti));
}
