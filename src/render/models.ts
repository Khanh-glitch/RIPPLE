import * as THREE from "three";
import { MarchingCubes } from "three/addons/objects/MarchingCubes.js";
import type { ObjKind } from "../game/defs";

type V3 = [number, number, number];
type Field = (x: number, y: number, z: number) => number;
const prototypes = new Map<ObjKind, THREE.Group>();
const sphere = new THREE.SphereGeometry(1, 48, 36);
const material = (color: string, roughness = 0.32, clearcoat = 0.35, extra: THREE.MeshPhysicalMaterialParameters = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat, clearcoatRoughness: 0.2, ...extra });

function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, p: V3 = [0, 0, 0], s: V3 = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p); m.scale.set(...s); parent.add(m);
  return m;
}
const oval = (g: THREE.Object3D, mat: THREE.Material, p: V3, s: V3) => part(g, sphere, mat, p, s);
const ellipsoid = (x: number, y: number, z: number, a: number, b: number, c: number) =>
  (Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2) - 1) * Math.min(a, b, c);
const union = (a: number, b: number, k: number) => Math.min(a, b) - Math.max(k - Math.abs(a - b), 0) ** 2 / (4 * k);
const fract = (x: number) => x - Math.floor(x);
const hash = (x: number, y: number, z: number) => fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let a = fract(x), b = fract(y), c = fract(z);
  a *= a * (3 - 2 * a); b *= b * (3 - 2 * b); c *= c * (3 - 2 * c);
  const mix = THREE.MathUtils.lerp;
  return mix(mix(mix(hash(i, j, k), hash(i + 1, j, k), a), mix(hash(i, j + 1, k), hash(i + 1, j + 1, k), a), b),
    mix(mix(hash(i, j, k + 1), hash(i + 1, j, k + 1), a), mix(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), a), b), c);
}

// Bake constructive solid geometry once; all views share the resulting buffers.
function sculpt(field: Field, min: V3, max: V3, n = 48, carve?: (mc: MarchingCubes) => void) {
  const scratch = new THREE.MeshBasicMaterial();
  const mc = new MarchingCubes(n, scratch, false, false, carve ? 175000 : n * n * 12);
  const extent = max.map((v, i) => v - min[i]);
  mc.isolation = 0;
  for (let z = 0, k = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, k++) {
    mc.field[k] = -field(min[0] + x / n * extent[0], min[1] + y / n * extent[1], min[2] + z / n * extent[2]);
  }
  carve?.(mc); mc.update();
  const geo = new THREE.BufferGeometry();
  for (const key of ["position", "normal"]) {
    geo.setAttribute(key, new THREE.Float32BufferAttribute(mc.geometry.getAttribute(key).array.slice(0, mc.count * 3), 3));
  }
  geo.scale(extent[0] / 2, extent[1] / 2, extent[2] / 2);
  geo.translate(...min.map((v, i) => v + extent[i] / 2) as V3);
  geo.normalizeNormals(); mc.geometry.dispose(); scratch.dispose();
  return geo;
}

function colorGeometry(geo: THREE.BufferGeometry, paint: (x: number, y: number, z: number, i: number) => THREE.Color) {
  const p = geo.getAttribute("position"), values = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) paint(p.getX(i), p.getY(i), p.getZ(i), i).toArray(values, i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(values, 3));
}

function duck(g: THREE.Group) {
  const yellow = material("#ffb900", 0.28, 0.36, { ior: 1.43 });
  const body = sculpt((x, y, z) => {
    const tail = Math.max(0, -z - 0.15);
    const base = ellipsoid(x, y - 0.48 - 0.61 * tail ** 3.2, z - 0.012, 0.65, 0.48, 1.075);
    const neck = ellipsoid(x, y - 0.83, z - 0.45, 0.34, 0.42, 0.35);
    const head = ellipsoid(x, y - 1.245, z - 0.46, 0.478, 0.494, 0.465);
    return union(union(base, neck, 0.13), head, 0.1);
  }, [-0.81, -0.12, -1.25], [0.81, 1.89, 1.17], 62);
  const skin = yellow.clone(); skin.vertexColors = true;
  const warm = new THREE.Color("#d79445"), white = new THREE.Color("#ffffff");
  colorGeometry(body, (_x, y, z) => {
    const bottom = Math.max(0, 1 - y / 0.72);
    const neck = Math.exp(-((y - 0.87) ** 2 / 0.016 + (z - 0.45) ** 2 / 0.26));
    return white.clone().lerp(warm, bottom * 0.64 + neck * 0.13);
  });
  part(g, body, skin);
  const wing = new THREE.SphereGeometry(1, 42, 32);
  const wp = wing.getAttribute("position");
  for (let i = 0; i < wp.count; i++) {
    const x = wp.getX(i), y = wp.getY(i), z = wp.getZ(i), back = (1 - z) / 2;
    wp.setXYZ(i, x * (1 - 0.5 * back), y * (1 - 0.45 * back) + 0.9 * back ** 2.7, z);
  }
  wing.computeVertexNormals();
  const eye = material("#080a09", 0.12, 0.9);
  for (const side of [-1, 1]) {
    const w = part(g, wing, yellow, [side * 0.56, 0.55, -0.1], [0.13, 0.26, 0.61]);
    w.rotation.z = side * 0.12;
    const e = oval(g, eye, [side * 0.313, 1.362, 0.791], [0.071, 0.091, 0.04]);
    e.rotation.y = side * 0.72;
    oval(g, material("#f7fff1", 0.1, 0), [side * 0.33 - 0.012, 1.393, 0.821], [0.017, 0.021, 0.012]);
  }
  const bill = material("#f16900", 0.29, 0.39);
  for (const upper of [false, true]) {
    const geo = new THREE.SphereGeometry(1, 48, 32), p = geo.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i), t = (z + 1) / 2;
      const arch = 0.10 * Math.exp(-Math.pow((t - 0.35) / 0.23, 2)) + 0.052 * t ** 4;
      p.setXYZ(i, p.getX(i) * (upper ? 0.248 : 0.224) * (1.2 - 0.33 * t),
        (upper ? 1.10 : 1.055) + arch * (upper ? 1 : 0.35) + p.getY(i) * (upper ? 0.068 : 0.053),
        0.7 + t * (upper ? 0.551 : 0.49));
    }
    geo.computeVertexNormals(); part(g, geo, bill);
  }
}

function pebble(g: THREE.Group) {
  const geo = new THREE.SphereGeometry(1, 120, 80), p = geo.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const s = 0.95 + 0.09 * noise(x * 2 + 2, y * 1.8, z * 2.3) + 0.026 * noise(x * 5, y * 5, z * 5);
    p.setXYZ(i, x * s * 1.08 + z * 0.065, (y * 0.515 + x * 0.085) * s + 0.51, z * s * 0.76);
  }
  geo.computeVertexNormals();
  colorGeometry(geo, (x, y, z) => {
    const n = noise(x * 3.4, y * 3.4, z * 3.4), grain = noise(x * 155, y * 155, z * 155);
    const a = y * 3.4 - x * 0.87 + z * 0.71 + n * 0.29;
    const vein = Math.exp(-Math.abs(Math.sin(a * 3.1)) * 40) * 0.58 + Math.exp(-Math.abs(Math.sin(a * 5.3 + 2)) * 80) * 0.3;
    const v = 0.13 + n * 0.105 + grain * 0.11 + vein * 0.86;
    return new THREE.Color().setRGB(v * 0.99, v * 1.005, v, THREE.SRGBColorSpace);
  });
  const rock = part(g, geo, material("#ffffff", 0.68, 0.1, { vertexColors: true }));
  rock.rotation.z = 0.06;
}

function sponge(g: THREE.Group) {
  const n = 88, min: V3 = [-1.02, -0.13, -0.7], max: V3 = [1.02, 1.14, 0.7];
  const ext = max.map((v, i) => v - min[i]);
  const box: Field = (x, y, z) => {
    const a = Math.abs(x) - 0.77, b = Math.abs(y - 0.5) - 0.395, c = Math.abs(z) - 0.455;
    return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - 0.105;
  };
  let seed = 715;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
  const geo = sculpt((x, y, z) => box(x, y, z) + 0.012 * Math.sin(x * 38 + y * 24) * Math.sin(z * 47 + y * 31), min, max, n, (mc) => {
    // Carve actual cavities, only visiting voxels near each pore.
    for (let i = 0; i < 2400; i++) {
      const axis = i % 3, sign = random() < 0.5 ? -1 : 1;
      const center: V3 = [(random() - 0.5) * 1.76, random(), (random() - 0.5) * 1.12];
      const r = 0.018 + random() ** 2 * 0.049;
      center[axis] = [0, 0.5, 0][axis] + sign * ([0.875, 0.5, 0.56][axis] + (random() - 0.65) * r);
      const lo = center.map((v, j) => Math.max(0, Math.floor((v - r * 1.3 - min[j]) / ext[j] * n)));
      const hi = center.map((v, j) => Math.min(n - 1, Math.ceil((v + r * 1.3 - min[j]) / ext[j] * n)));
      for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) {
        const d = Math.hypot((x / n * ext[0] + min[0] - center[0]) * 0.94, (y / n * ext[1] + min[1] - center[1]) * 1.09, z / n * ext[2] + min[2] - center[2]) - r;
        const k = x + y * n + z * n * n;
        mc.field[k] = Math.min(mc.field[k], d);
      }
    }
  });
  const honey = new THREE.Color("#e8a23b"), deep = new THREE.Color("#724116");
  colorGeometry(geo, (x, y, z) => honey.clone().lerp(deep, Math.min(0.95, Math.max(0, -box(x, y, z)) * 13 + noise(x * 52, y * 52, z * 52) * 0.23)));
  part(g, geo, material("#ffffff", 0.97, 0, { vertexColors: true }));
}

function balloon(g: THREE.Group) {
  const latex = material("#81d4c1", 0.19, 0.9, { ior: 1.36, transmission: 0.38, thickness: 0.9, attenuationColor: new THREE.Color("#80cdb9"), attenuationDistance: 1.3, sheen: 0.12, sheenColor: new THREE.Color("#d7fff0") });
  const profile: THREE.Vector2[] = [];
  const curve = new THREE.SplineCurve([[0.01, 0.02], [0.31, 0.06], [0.54, 0.27], [0.62, 0.59], [0.57, 0.95], [0.39, 1.25], [0.17, 1.48], [0.048, 1.59]].map(([x, y]) => new THREE.Vector2(x, y)));
  profile.push(...curve.getPoints(50));
  part(g, new THREE.LatheGeometry(profile, 72), latex);
  const knot = material("#1b9b8d", 0.32, 0.5);
  for (let i = 0; i < 3; i++) {
    const r = part(g, new THREE.TorusGeometry(0.055, 0.019, 10, 32), knot, [0, 1.58 + i * 0.017, 0]); r.rotation.x = Math.PI / 2 + 0.15 * i;
  }
  const neck = new THREE.LatheGeometry([new THREE.Vector2(0.035, 1.62), new THREE.Vector2(0.115, 1.744), new THREE.Vector2(0.11, 1.759), new THREE.Vector2(0.08, 1.738), new THREE.Vector2(0.02, 1.64)], 36);
  const p = neck.getAttribute("position");
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)); p.setY(i, p.getY(i) + 0.012 * Math.sin(a * 4)); }
  neck.computeVertexNormals(); part(g, neck, knot);
}

function bowling(g: THREE.Group) {
  const holes = [[0.38, 0.61, 0.69], [0.71, 0.64, 0.31], [0.72, 0.22, 0.66]].map(p => new THREE.Vector3(...p).normalize());
  const field: Field = (x, y0, z) => {
    const y = y0 - 0.82;
    let d = Math.hypot(x, y, z) - 0.82;
    for (let i = 0; i < 3; i++) {
      const a = holes[i], t = Math.max(0.52, Math.min(1.02, x * a.x + y * a.y + z * a.z));
      const bore = Math.hypot(x - a.x * t, y - a.y * t, z - a.z * t) - (i === 2 ? 0.116 : 0.092);
      d = Math.max(d, -bore);
    }
    return d;
  };
  const geo = sculpt(field, [-0.96, -0.14, -0.96], [0.96, 1.78, 0.96], 68);
  const navy = new THREE.Color("#101a43"), blue = new THREE.Color("#283f97"), pearl = new THREE.Color("#6478b8");
  colorGeometry(geo, (x, y0, z) => {
    const y = y0 - 0.82, r = Math.hypot(x, y, z), n = noise(x * 3 + 1, y * 3, z * 3);
    const detail = noise(x * 15, y * 15, z * 15), swirl = Math.sin(x * 9 + z * 6 + n * 17 + detail * 2.5);
    const vein = (1 - Math.abs(swirl)) ** 4;
    const c = navy.clone().lerp(blue, n * 0.86 + detail * 0.14).lerp(pearl, vein * 0.23).multiplyScalar(0.84 + noise(x * 85, y * 85, z * 85) * 0.34);
    if (r < 0.815) c.multiplyScalar(Math.max(0.015, 1 - (0.82 - r) * 45));
    return c;
  });
  part(g, geo, material("#ffffff", 0.15, 1, { vertexColors: true, metalness: 0.15 }));
}

function link(g: THREE.Group, m: THREE.Material, a: V3, b: V3, r: number) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), delta = end.clone().sub(start);
  const o = oval(g, m, start.add(end).multiplyScalar(0.5).toArray() as V3, [r, delta.length() / 2 + r * 0.4, r]);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()); return o;
}
// Rest geometry stays unchanged; the native pack preserves these articulated joints.
function joint<T extends THREE.Object3D>(object: T, role: string, pivot: V3, parent?: string): T {
  object.userData.motion = { role, pivot, parent }; return object;
}
function frog(g: THREE.Group) {
  const green = material("#3f7c1e", 0.24, 0.8), olive = material("#2c5116", 0.25, 0.8);
  const cream = material("#d1c883", 0.36, 0.35), white = material("#e6dc9d", 0.22, 0.55), black = material("#111b08", 0.16, 0.8);
  oval(g, cream, [0, 0.45, 0.04], [0.52, 0.318, 0.77]);
  oval(g, green, [0, 0.58, -0.02], [0.58, 0.39, 0.78]);
  oval(g, olive, [0, 0.547, 0.46], [0.515, 0.114, 0.47]);
  oval(g, green, [0, 0.665, 0.44], [0.532, 0.238, 0.512]);
  for (const s of [-1, 1]) {
    oval(g, green, [s * 0.336, 0.864, 0.41], [0.203, 0.236, 0.2]);
    oval(g, white, [s * 0.371, 0.895, 0.54], [0.157, 0.161, 0.129]);
    oval(g, black, [s * 0.411, 0.9, 0.622], [0.108, 0.123, 0.076]);
    oval(g, material("#ffffed", 0.1), [s * 0.423 - 0.01, 0.951, 0.677], [0.029, 0.031, 0.021]);
    const side = s < 0 ? "left" : "right", hip: V3 = [s * 0.39, 0.38, -0.28], knee: V3 = [s * 0.62, 0.25, -0.43], shoulder: V3 = [s * 0.44, 0.491, 0.32];
    joint(oval(g, olive, [s * 0.54, 0.286, -0.36], [0.237, 0.24, 0.43]), `thigh-${side}`, hip);
    joint(link(g, green, [s * 0.62, 0.25, -0.43], [s * 0.731, 0.109, 0.08], 0.117), `shin-${side}`, knee, `thigh-${side}`);
    joint(link(g, green, [s * 0.44, 0.491, 0.32], [s * 0.635, 0.08, 0.48], 0.089), `front-${side}`, shoulder);
    for (const [fx, fz] of [[0.64, 0.48], [0.74, 0.08]]) {
      for (let i = 0; i < 3; i++) {
        const x = s * (fx + (i - 0.5) * 0.095), z = fz + 0.2 + (i % 2) * 0.075;
        joint(link(g, green, [s * fx, 0.072, fz], [x, 0.04, z], 0.035), `${fx < 0.7 ? "front" : "shin"}-${side}`, fx < 0.7 ? shoulder : knee, fx < 0.7 ? undefined : `thigh-${side}`);
        joint(oval(g, green, [x, 0.041, z], [0.061, 0.037, 0.073]), `${fx < 0.7 ? "front" : "shin"}-${side}`, fx < 0.7 ? shoulder : knee, fx < 0.7 ? undefined : `thigh-${side}`);
      }
    }
    for (let i = 0; i < 6; i++) {
      const z = -0.5 + i * 0.156, x = s * (0.235 + (i % 2) * 0.085);
      const y = 0.58 + 0.39 * Math.sqrt(Math.max(0, 1 - (x / 0.58) ** 2 - ((z + 0.02) / 0.78) ** 2));
      oval(g, olive, [x, y, z], [0.067, 0.02, 0.082]);
    }
    oval(g, black, [s * 0.15, 0.74, 0.895], [0.021, 0.012, 0.016]);
  }
  const steel = material("#b5b4a5", 0.28, 0.25, { metalness: 0.8 });
  link(g, steel, [0.51, 0.56, -0.33], [0.98, 0.56, -0.33], 0.057);
  const key = new THREE.Shape();
  key.moveTo(-0.062, -0.04); key.bezierCurveTo(-0.25, -0.38, 0.17, -0.39, 0.13, -0.08);
  key.lineTo(0.12, 0.08); key.bezierCurveTo(0.18, 0.38, -0.25, 0.39, -0.062, 0.04); key.closePath();
  for (const y of [-0.18, 0.18]) { const p = new THREE.Path(); p.absellipse(0.007, y, 0.057, 0.067, 0, Math.PI * 2, true, 0); key.holes.push(p); }
  const k = part(g, new THREE.ExtrudeGeometry(key, { depth: 0.047, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.014, bevelThickness: 0.012 }), steel, [0.99, 0.56, -0.34]); k.rotation.z = -0.18;
}

function fish(g: THREE.Group) {
  const red = material("#ee7d3b", 0.29, 0.8), orange = material("#c9532a", 0.32, 0.55);
  oval(g, red, [0, 0.48, 0], [0.35, 0.43, 0.73]);
  const tail = new THREE.Group(); tail.name = "animated-tail"; tail.position.set(0, 0.47, -0.57); g.add(tail); joint(tail, "tail", [0, 0.47, -0.57]);
  for (const s of [-1, 1]) {
    const fin = oval(tail, orange, [0, s * 0.14, -0.2], [0.07, 0.14, 0.37]); fin.rotation.x = s * 0.6;
    oval(g, material("#fff1d0"), [s * 0.245, 0.58, 0.406], [0.11, 0.12, 0.12]);
    oval(g, material("#1a2019", 0.1), [s * 0.32, 0.595, 0.46], [0.073, 0.079, 0.073]);
    const f = oval(g, orange, [s * 0.3, 0.39, -0.02], [0.09, 0.14, 0.27]); f.rotation.y = s * 0.65; joint(f, s < 0 ? "fin-left" : "fin-right", [s * 0.3, 0.39, -0.02]);
  }
  oval(g, orange, [0, 0.82, -0.1], [0.047, 0.21, 0.34]);
  for (const z of [-0.29, 0.12]) {
    const ring = part(g, new THREE.TorusGeometry(0.337, 0.053, 12, 48), material("#fff0d4", 0.3, 0.5), [0, 0.48, z], [0.96, 1.21, 0.8]);
    ring.rotation.y = 0.08;
  }
}

const builders: Record<ObjKind, (g: THREE.Group) => void> = { duck, pebble, sponge, bomb: balloon, frog, bowling, fish };
export function createObjectModel(kind: ObjKind) {
  if (!prototypes.has(kind)) {
    const g = new THREE.Group(); g.name = `ripple-${kind}`; builders[kind](g); prototypes.set(kind, g);
  }
  return prototypes.get(kind)!.clone(true);
}

export function buildGameObject(kind: ObjKind) {
  const group = createObjectModel(kind), mats: THREE.Material[] = [];
  const clones = new Map<THREE.Material, THREE.Material>();
  group.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const original = o.material as THREE.Material;
    if (!clones.has(original)) { const copy = original.clone(); clones.set(original, copy); mats.push(copy); }
    o.material = clones.get(original)!;
  });
  group.scale.setScalar(({ duck: 0.72, pebble: 0.3, bowling: 0.67, sponge: 0.59, bomb: 0.74, frog: 0.63, fish: 0.78 })[kind]);
  return { group, mats, tail: group.getObjectByName("animated-tail") };
}