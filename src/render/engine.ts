// Three.js renderer for the world: GPU-textured heightfield water + PBR rubber toys + splash particles.
import * as THREE from "three";
import { World, type Body, type Ev } from "../game/world";
import { COLORS, zoneSd, type ObjKind } from "../game/defs";
import { GRID } from "../game/water";
import { partFrag, partVert, waterFrag, waterVert } from "./shaders";

const SUN = new THREE.Vector3(0.15, 0.91, -0.4).normalize();
import bedURL from "../art/stillwater.webp";
const toHalf = THREE.DataUtils.toHalfFloat;
const ease = (t: number) => t * t * (3 - 2 * t);

// ---------- decal textures (symbol + tier pips: colour-blind friendly) ----------
const decals = new Map<string, THREE.CanvasTexture>();
function drawSym(c: CanvasRenderingContext2D, s: string, x: number, y: number, r: number) {
  c.beginPath();
  if (s === "tri") { c.moveTo(x, y - r); c.lineTo(x + r * 0.95, y + r * 0.7); c.lineTo(x - r * 0.95, y + r * 0.7); c.closePath(); }
  else if (s === "star") { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r * 1.05; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); }
  else if (s === "sq") { const q = r * 0.8; c.roundRect(x - q, y - q, q * 2, q * 2, q * 0.35); }
  else { c.moveTo(x, y - r * 1.05); c.lineTo(x + r * 0.8, y); c.lineTo(x, y + r * 1.05); c.lineTo(x - r * 0.8, y); c.closePath(); }
}
export function decalTex(color: number, tier: number, mode: "ball" | "hole") {
  const key = `${color}.${tier}.${mode}`;
  let t = decals.get(key);
  if (t) return t;
  const cv = document.createElement("canvas"); cv.width = cv.height = 256;
  const c = cv.getContext("2d")!;
  const sym = COLORS[color].sym;
  c.lineJoin = "round";
  c.beginPath(); c.arc(128, 128, 104, 0, Math.PI * 2);
  c.strokeStyle = mode === "ball" ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.0)"; c.lineWidth = 6; c.stroke();
  drawSym(c, sym, 128, 112, 58);
  if (mode === "ball") { c.fillStyle = "rgba(255,255,255,0.95)"; c.shadowColor = "rgba(0,0,0,0.25)"; c.shadowBlur = 8; c.fill(); }
  else { c.fillStyle = COLORS[color].hex; c.strokeStyle = "#fff"; c.lineWidth = 9; c.shadowColor = "rgba(0,0,0,0.5)"; c.shadowBlur = 10; c.stroke(); c.fill(); }
  c.shadowBlur = 0;
  const n = Math.min(tier, 9);
  for (let i = 0; i < n; i++) {
    const a = Math.PI / 2 + (i - (n - 1) / 2) * 0.26;
    c.beginPath(); c.arc(128 + Math.cos(a) * 92 * 0 + (i - (n - 1) / 2) * 20, 205, 7.5, 0, Math.PI * 2);
    c.fillStyle = mode === "ball" ? "rgba(255,255,255,0.9)" : "#fff"; c.fill();
  }
  t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  decals.set(key, t);
  return t;
}

const sphereG = new THREE.SphereGeometry(1, 40, 28);
const decalG = new THREE.PlaneGeometry(1, 1);
const coneG = new THREE.ConeGeometry(1, 1, 16);
const mat = (color: string | number, rough = 0.4, clear = 0.6, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: 0, clearcoat: clear, clearcoatRoughness: 0.25, ...extra });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) => {
  const o = new THREE.Mesh(g, m); o.position.set(...p); o.scale.set(...s); return o;
};

interface View {
  id: number; kind: string; group: THREE.Group; mats: THREE.Material[];
  tail?: THREE.Object3D; decal?: THREE.Mesh; col?: THREE.Color; body?: THREE.Mesh;
  colorIdx: number; tier: number; squash: number; flash: number; born: number; yaw: number;
}

function buildObject(kind: string): { group: THREE.Group; mats: THREE.Material[]; tail?: THREE.Object3D } {
  const g = new THREE.Group(), mats: THREE.Material[] = [];
  const M = (c: string | number, r = 0.4, cl = 0.6, ex = {}) => { const m = mat(c, r, cl, ex); mats.push(m); return m; };
  let tail: THREE.Object3D | undefined;
  if (kind === "duck") {
    const y = M("#ffd21f", 0.35, 0.8), o = M("#ff8a1a", 0.4, 0.5), k = M("#111", 0.2, 0.5);
    g.add(mesh(sphereG, y, [0, 0.55, 0], [0.62, 0.5, 0.82]));
    g.add(mesh(sphereG, y, [0, 1.0, 0.5], [0.4, 0.4, 0.4]));
    const beak = mesh(coneG, o, [0, 0.97, 0.92], [0.16, 0.34, 0.16]); beak.rotation.x = Math.PI / 2; g.add(beak);
    g.add(mesh(sphereG, k, [0.17, 1.1, 0.78], [0.06, 0.06, 0.06])); g.add(mesh(sphereG, k, [-0.17, 1.1, 0.78], [0.06, 0.06, 0.06]));
    tail = mesh(coneG, y, [0, 0.72, -0.78], [0.2, 0.4, 0.2]); tail.rotation.x = -2.2; g.add(tail);
    g.scale.setScalar(0.95);
  } else if (kind === "sponge") {
    const y = M("#f5d547", 0.9, 0.0), gr = M("#3fae62", 0.95, 0.0);
    g.add(mesh(new THREE.BoxGeometry(1.5, 0.5, 1.1), y, [0, 0.25, 0]));
    g.add(mesh(new THREE.BoxGeometry(1.5, 0.16, 1.1), gr, [0, 0.58, 0]));
    const d = M("#b8962a", 1, 0);
    for (let i = 0; i < 7; i++) g.add(mesh(sphereG, d, [-0.55 + ((i * 37) % 11) * 0.11, 0.5, -0.35 + ((i * 53) % 7) * 0.12], [0.07, 0.05, 0.07]));
    g.scale.setScalar(0.62);
  } else if (kind === "bomb") {
    g.add(mesh(sphereG, M("#4aaeff", 0.08, 1, { transparent: true, opacity: 0.92 }), [0, 0.5, 0], [0.75, 0.82, 0.75]));
    const k = mesh(coneG, M("#2b86d6", 0.3, 0.4), [0, 1.28, 0], [0.2, 0.28, 0.2]); k.rotation.x = Math.PI; g.add(k);
    g.add(mesh(sphereG, M("#ffffff", 0.1, 1, { transparent: true, opacity: 0.55 }), [-0.28, 0.82, 0.3], [0.14, 0.2, 0.1]));
  } else if (kind === "fish") {
    const o = M("#ff7a2e", 0.3, 0.9), d = M("#d9531a", 0.4, 0.5), w = M("#fff", 0.2, 0.2), k = M("#111", 0.2, 0.2);
    g.add(mesh(sphereG, o, [0, 0.35, 0.1], [0.42, 0.4, 0.95]));
    g.add(mesh(coneG, d, [0, 0.62, 0.05], [0.04, 0.4, 0.45]));
    tail = new THREE.Group(); tail.position.set(0, 0.35, -0.75);
    const t = mesh(coneG, d, [0, 0, -0.35], [0.06, 0.7, 0.55]); t.rotation.x = -Math.PI / 2; tail.add(t); g.add(tail);
    for (const s of [-1, 1]) { g.add(mesh(sphereG, w, [s * 0.28, 0.5, 0.65], [0.1, 0.1, 0.1])); g.add(mesh(sphereG, k, [s * 0.33, 0.5, 0.7], [0.05, 0.05, 0.05])); }
    g.scale.setScalar(0.82);
  } else if (kind === "frog") {
    const gr = M("#58d460", 0.35, 0.9), dg = M("#2e9d3d", 0.4, 0.5), w = M("#fff", 0.2, 0.2), k = M("#111", 0.2, 0.2);
    g.add(mesh(sphereG, gr, [0, 0.4, 0], [0.55, 0.38, 0.62]));
    for (const s of [-1, 1]) {
      g.add(mesh(sphereG, gr, [s * 0.24, 0.72, 0.35], [0.17, 0.17, 0.17])); g.add(mesh(sphereG, w, [s * 0.24, 0.8, 0.45], [0.1, 0.1, 0.1])); g.add(mesh(sphereG, k, [s * 0.24, 0.82, 0.53], [0.05, 0.05, 0.05]));
      g.add(mesh(sphereG, dg, [s * 0.45, 0.2, -0.3], [0.2, 0.14, 0.34]));
    }
    g.scale.setScalar(0.85);
  } else if (kind === "pebble") {
    g.add(mesh(new THREE.DodecahedronGeometry(0.28, 1), M("#7d8288", 0.8, 0.1), [0, 0, 0], [1, 0.75, 0.9]));
  } else if (kind === "bowling") {
    g.add(mesh(sphereG, M("#14233f", 0.12, 1), [0, 0, 0], [0.55, 0.55, 0.55]));
    const d = M("#000", 0.5, 0);
    for (const p of [[0.1, 0.5, 0.12], [-0.12, 0.5, 0.05], [0.0, 0.5, -0.14]]) g.add(mesh(sphereG, d, [p[0] * 0.55, p[1] * 0.99, p[2] * 0.55], [0.06, 0.04, 0.06]));
  }
  return { group: g, mats, tail };
}

interface Ring { m: THREE.Mesh; t: number; T: number; r0: number; r1: number; a: number }
interface Sinker { g: THREE.Group; t: number; x: number; z: number; mats: THREE.Material[] }
interface HoleView { g: THREE.Group; pulse: number; R: number; mats: THREE.Material[] }

export class Engine {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 1, 0.5, 200);
  world: World | null = null;
  paused = false;
  inputOn = true;
  onEvent: ((ev: Ev) => void) | null = null;
  onPointer: ((x: number, z: number) => void) | null = null;
  onFrame: ((dt: number) => void) | null = null;
  fps = 60;

  private el: HTMLElement;
  private waterMat: THREE.ShaderMaterial;
  private tex: THREE.DataTexture;
  private texData: Uint16Array;
  private views = new Map<number, View>();
  private fallViews = new Map<number, View>();
  private holeViews: HoleView[] = [];
  private rings: Ring[] = [];
  private sinkers: Sinker[] = [];
  private buoys: THREE.InstancedMesh | null = null;
  private buoyPts: { x: number; z: number }[] = [];
  private buoyFlash = 0;
  private holesGroup = new THREE.Group();
  private raf = 0; private last = 0; private clockT = 0;
  private dprMax = 1.6; dpr = 1.2; private lowered = false; private ema = 1 / 60; private adaptT = 0; private auto = true;
  private pts: THREE.Points; private P = { n: 520, i: 0, vx: new Float32Array(520), vy: new Float32Array(520), vz: new Float32Array(520), life: new Float32Array(520), max: new Float32Array(520) };
  private ray = new THREE.Raycaster(); private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private ro: ResizeObserver;
  private viewTarget = new THREE.Vector3();
  private shiftZ = 0;
  setShift(v: number) { this.shiftZ = v; if (this.world) this.fit(this.world); }

  constructor(el: HTMLElement) {
    this.el = el;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block";
    el.appendChild(this.renderer.domElement);

    // environment for PBR reflections (procedural sky dome -> PMREM)
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: "varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "varying vec3 v; void main(){ float y=v.y; vec3 c = mix(vec3(0.62,0.58,0.45), vec3(0.78,0.88,0.98), smoothstep(-0.3,0.2,y)); c = mix(c, vec3(0.25,0.5,0.95), smoothstep(0.2,0.95,y)); float s=pow(max(dot(v,normalize(vec3(.15,.91,-.4))),0.),60.); c += vec3(3.,2.7,2.2)*s; gl_FragColor=vec4(c,1.); }",
    })));
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(envScene, 0.03).texture;
    pm.dispose();

    const sun = new THREE.DirectionalLight(0xfff1dc, 2.6); sun.position.copy(SUN).multiplyScalar(20); this.scene.add(sun);
    this.scene.add(new THREE.HemisphereLight(0xbfe2ff, 0x6a8f9a, 0.6));

    // water
    const n = GRID.nx * GRID.nz;
    this.texData = new Uint16Array(n * 4);
    this.tex = new THREE.DataTexture(this.texData, GRID.nx, GRID.nz, THREE.RGBAFormat, THREE.HalfFloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.generateMipmaps = false; this.tex.needsUpdate = true;
    const V4 = (k: number) => Array.from({ length: k }, () => new THREE.Vector4());
    this.waterMat = new THREE.ShaderMaterial({
      vertexShader: waterVert, fragmentShader: waterFrag,
      uniforms: {
        uHeight: { value: this.tex }, uBed: { value: new THREE.TextureLoader().load(bedURL) }, uTime: { value: 0 }, uSun: { value: SUN },
        uZ: { value: V4(3) }, uZR: { value: Array.from({ length: 3 }, () => new THREE.Vector2()) }, uZN: { value: 1 },
        uHoles: { value: V4(6) }, uHoleCol: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, uHoleN: { value: 0 },
        uBodies: { value: V4(32) }, uBodyN: { value: 0 }, uQ: { value: 1 },
      },
    });
    const wm = new THREE.Mesh(new THREE.PlaneGeometry(120, 150), this.waterMat);
    wm.rotation.x = -Math.PI / 2; wm.position.set(0, 0, -12); wm.frustumCulled = false;
    this.scene.add(wm);
    this.scene.add(this.holesGroup);

    // particles
    const N = this.P.n;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3).fill(-999), 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(N), 1));
    geo.setAttribute("aAlpha", new THREE.BufferAttribute(new Float32Array(N), 1));
    geo.setAttribute("aCol", new THREE.BufferAttribute(new Float32Array(N * 3).fill(1), 3));
    this.pts = new THREE.Points(geo, new THREE.ShaderMaterial({ vertexShader: partVert, fragmentShader: partFrag, transparent: true, depthWrite: false, uniforms: { uScale: { value: 600 } } }));
    this.pts.frustumCulled = false;
    this.scene.add(this.pts);

    // rings
    const rg = new THREE.RingGeometry(0.88, 1, 64); rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0, color: 0xffffff }));
      m.visible = false; m.position.y = 0.04; m.renderOrder = 5; this.scene.add(m);
      this.rings.push({ m, t: 1, T: 1, r0: 0, r1: 1, a: 1 });
    }

    this.renderer.domElement.addEventListener("pointerdown", this.pd);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);
    this.setQuality("auto");
    this.resize();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ---------- public API ----------
  setQuality(q: "auto" | "high" | "low") {
    const dev = window.devicePixelRatio || 1;
    this.auto = q === "auto";
    this.dprMax = q === "low" ? 1 : Math.min(dev, q === "high" ? 2 : 1.6);
    this.dpr = Math.min(this.dprMax, q === "auto" ? Math.min(dev, 1.4) : this.dprMax);
    this.lowered = false;
    this.waterMat.uniforms.uQ.value = q === "low" ? 0 : 1;
    this.resize();
  }
  project(x: number, z: number) {
    const v = new THREE.Vector3(x, 0.3, z).project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height };
  }
  pxPerUnit() { return this.project(1, 0).x - this.project(0, 0).x; }
  setWorld(w: World | null) {
    this.world = w;
    for (const v of this.views.values()) this.killView(v);
    for (const v of this.fallViews.values()) this.killView(v);
    this.views.clear(); this.fallViews.clear();
    for (const s of this.sinkers) this.scene.remove(s.g);
    this.sinkers = [];
    for (const h of this.holeViews) { this.holesGroup.remove(h.g); h.mats.forEach((m) => m.dispose()); }
    this.holeViews = [];
    if (this.buoys) { this.scene.remove(this.buoys); this.buoys.dispose(); this.buoys = null; }
    if (!w) return;
    const u = this.waterMat.uniforms;
    w.lv.zone.forEach((z, i) => { u.uZ.value[i].set(z.x, z.z, z.a, z.b); u.uZR.value[i].set(z.r, z.t === "b" ? 1 : 0); });
    u.uZN.value = w.lv.zone.length;
    w.holes.forEach((h, i) => {
      u.uHoles.value[i].set(h.x, h.z, h.R, 0);
      const c = new THREE.Color(COLORS[h.c].hex); u.uHoleCol.value[i].set(c.r, c.g, c.b);
      // rubber ring + decal
      const g = new THREE.Group(), mats: THREE.Material[] = [];
      const m = mat(COLORS[h.c].hex, 0.35, 0.9); mats.push(m);
      const tube = 0.12 + 0.03 * h.R;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(h.R * 0.97 + tube * 0.2, tube, 18, 56), m); ring.rotation.x = Math.PI / 2; ring.scale.z = 1.1; g.add(ring);
      const dm = new THREE.MeshBasicMaterial({ map: decalTex(h.c, h.t, "hole"), transparent: true, depthWrite: false, opacity: 0.9 }); mats.push(dm);
      const d = new THREE.Mesh(decalG, dm); d.rotation.x = -Math.PI / 2; d.scale.setScalar(h.R * 1.15); d.position.y = 0.03; d.renderOrder = 4; g.add(d);
      g.position.set(h.x, 0.06, h.z);
      this.holesGroup.add(g);
      this.holeViews.push({ g, pulse: 0, R: h.R, mats });
    });
    u.uHoleN.value = w.holes.length;
    this.buildBuoys(w);
    this.fit(w);
  }
  setPaused(p: boolean) { this.paused = p; }
  dispose() { cancelAnimationFrame(this.raf); this.ro.disconnect(); this.renderer.domElement.removeEventListener("pointerdown", this.pd); this.renderer.dispose(); this.renderer.domElement.remove(); }

  // ---------- setup helpers ----------
  private buildBuoys(w: World) {
    const zone = w.lv.zone;
    let cx = 0, cz = 0;
    zone.forEach((z) => { cx += z.x; cz += z.z; }); cx /= zone.length; cz /= zone.length;
    const poly: { x: number; z: number }[] = [];
    for (let i = 0; i < 360; i++) {
      const a = (i / 360) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
      let lo = 0, hi = 14;
      for (let k = 0; k < 22; k++) { const mid = (lo + hi) / 2; if (zoneSd(zone, cx + dx * mid, cz + dz * mid) < 0) lo = mid; else hi = mid; }
      poly.push({ x: cx + dx * lo, z: cz + dz * lo });
    }
    const pts: { x: number; z: number }[] = [poly[0]];
    let acc = 0;
    const SP = 0.82;
    for (let i = 1; i <= poly.length; i++) {
      const a = poly[i - 1], b = poly[i % poly.length];
      acc += Math.hypot(b.x - a.x, b.z - a.z);
      if (acc >= SP) { acc = 0; pts.push(b); }
    }
    this.buoyPts = pts;
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 16, 12), mat(0xffffff, 0.35, 0.7), pts.length);
    const red = new THREE.Color("#ff5a4f"), white = new THREE.Color("#fff6ea");
    pts.forEach((_, i) => im.setColorAt(i, i % 2 ? red : white));
    im.frustumCulled = false;
    this.buoys = im; this.scene.add(im);
  }

  private fit(w: World) {
    const asp = this.camera.aspect;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const z of w.lv.zone) { x0 = Math.min(x0, z.x - z.a); x1 = Math.max(x1, z.x + z.a); const bz = z.t === "c" ? z.a : z.b; z0 = Math.min(z0, z.z - bz); z1 = Math.max(z1, z.z + bz); }
    const visW = Math.max(10.5, x1 - x0 + 3.0, (z1 - z0 + 7.4) * asp);
    const fov = (this.camera.fov * Math.PI) / 180;
    const D = visW / (2 * Math.tan(fov / 2) * asp);
    const tilt = 0.0001;
    this.viewTarget.set((x0 + x1) / 2, 0, (z0 + z1) / 2 + (w.lv.camZ ?? 1.3) + this.shiftZ);
    this.camera.position.set(this.viewTarget.x, D * Math.cos(tilt), this.viewTarget.z + D * Math.sin(tilt));
    this.camera.lookAt(this.viewTarget);
    this.camera.updateMatrixWorld();
  }

  resize() {
    const w = Math.max(1, this.el.clientWidth), h = Math.max(1, this.el.clientHeight);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    (this.pts.material as THREE.ShaderMaterial).uniforms.uScale.value = (h * this.dpr) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    if (this.world) this.fit(this.world);
  }

  private pd = (e: PointerEvent) => {
    if (!this.inputOn || this.paused || !this.world) return;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    const out = new THREE.Vector3();
    if (this.ray.ray.intersectPlane(this.plane, out)) this.onPointer?.(out.x, out.z);
  };

  // ---------- effects ----------
  private ring(x: number, z: number, r0: number, r1: number, color: THREE.ColorRepresentation, T = 0.7, a = 0.7) {
    const r = this.rings.find((q) => q.t >= q.T) ?? this.rings[0];
    r.t = 0; r.T = T; r.r0 = r0; r.r1 = r1; r.a = a;
    r.m.position.set(x, 0.05, z); r.m.visible = true; (r.m.material as THREE.MeshBasicMaterial).color.set(color);
  }
  splash(x: number, z: number, n: number, power: number, color = "#e8f6ff", spread = 0.25) {
    const P = this.P, g = this.pts.geometry;
    const pos = g.attributes.position as THREE.BufferAttribute, sz = g.attributes.aSize as THREE.BufferAttribute, al = g.attributes.aAlpha as THREE.BufferAttribute, cl = g.attributes.aCol as THREE.BufferAttribute;
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = P.i = (P.i + 1) % P.n, a = Math.random() * Math.PI * 2, s = Math.random();
      pos.setXYZ(i, x + Math.cos(a) * spread * s, 0.1, z + Math.sin(a) * spread * s);
      P.vx[i] = Math.cos(a) * power * (0.25 + s * 0.6); P.vz[i] = Math.sin(a) * power * (0.25 + s * 0.6); P.vy[i] = power * (2.0 + Math.random() * 2.4);
      P.life[i] = 0; P.max[i] = 0.55 + Math.random() * 0.5;
      sz.setX(i, 0.07 + Math.random() * 0.1); al.setX(i, 0.9); cl.setXYZ(i, c.r, c.g, c.b);
    }
  }
  private updateParticles(dt: number) {
    const P = this.P, g = this.pts.geometry;
    const pos = g.attributes.position as THREE.BufferAttribute, al = g.attributes.aAlpha as THREE.BufferAttribute;
    for (let i = 0; i < P.n; i++) {
      if (P.life[i] >= P.max[i]) { if (al.getX(i) !== 0) { al.setX(i, 0); pos.setY(i, -999); } continue; }
      P.life[i] += dt; P.vy[i] -= 15 * dt;
      const y = pos.getY(i) + P.vy[i] * dt;
      if (y < 0) { P.life[i] = P.max[i]; continue; }
      pos.setXYZ(i, pos.getX(i) + P.vx[i] * dt, y, pos.getZ(i) + P.vz[i] * dt);
      al.setX(i, 0.9 * (1 - P.life[i] / P.max[i]));
    }
    pos.needsUpdate = true; al.needsUpdate = true; (g.attributes.aSize as THREE.BufferAttribute).needsUpdate = true; (g.attributes.aCol as THREE.BufferAttribute).needsUpdate = true;
  }

  private drain() {
    const w = this.world;
    if (!w || !w.events.length) return;
    const evs = w.events; w.events = [];
    for (const e of evs) {
      const hex = e.color !== undefined ? COLORS[e.color].hex : "#ffffff";
      switch (e.e) {
        case "tap": this.ring(e.x, e.z, 0.15, 1.3, "#ffffff", 0.75, 0.6); this.splash(e.x, e.z, 7, 0.9, "#e8f6ff", 0.15); break;
        case "badtap": this.ring(e.x, e.z, 0.1, 0.6, "#9fb4c4", 0.45, 0.35); this.buoyFlash = 1; break;
        case "land": this.ring(e.x, e.z, 0.2, e.kind === "bowling" ? 2.0 : 1.2, "#ffffff", 0.8, 0.7); this.splash(e.x, e.z, e.kind === "bowling" ? 46 : e.kind === "pebble" ? 16 : 22, e.kind === "bowling" ? 2.4 : 1.4, "#e8f6ff", 0.3);
          if (e.kind === "pebble" || e.kind === "bowling") this.addSinker(e.kind, e.x, e.z); break;
        case "hit": { const a = this.views.get(e.a), b = this.views.get(e.b); if (a) a.squash = 1; if (b) b.squash = 1; if (e.s > 1.6) this.splash(e.x, e.z, 4, 0.6, "#e8f6ff", 0.25); break; }
        case "bonk": { const v = this.views.get(e.id); if (v) v.squash = 1; break; }
        case "ring": this.ring(e.x, e.z, 0.3, 0.9, "#ffffff", 0.4, 0.4); break;
        case "merge": this.ring(e.x, e.z, 0.3, 1.2 + e.tier * 0.35, hex, 0.8, 0.9); this.ring(e.x, e.z, 0.1, 0.8 + e.tier * 0.2, "#ffffff", 0.5, 0.8); this.splash(e.x, e.z, 10 + e.tier * 4, 1.5, hex, 0.3); break;
        case "swap": { const a = this.views.get(e.a), b = this.views.get(e.b); if (a) { a.flash = 1; a.squash = 0.6; } if (b) { b.flash = 1; b.squash = 0.6; }
          this.ring(e.x, e.z, 0.2, 1.1, COLORS[e.ca].hex, 0.55, 0.9); this.ring(e.x, e.z, 0.1, 0.8, COLORS[e.cb].hex, 0.5, 0.9); this.splash(e.x, e.z, 8, 0.9, "#ffffff", 0.2); break; }
        case "capture": {
          const hv = this.holeViews.find((h) => Math.abs(h.g.position.x - e.x) < 0.01 && Math.abs(h.g.position.z - e.z) < 0.01);
          if (hv) hv.pulse = 1;
          this.splash(e.x, e.z, e.ok ? 26 : 14, e.ok ? 1.8 : 1.0, e.ok ? hex : "#6a7f8e", 0.35);
          this.ring(e.x, e.z, 0.4, 2.2 + 0.3 * e.tier, e.ok ? hex : "#53606b", 1.0, 0.9); if (e.ok) this.ring(e.x, e.z, 0.2, 1.4, "#ffffff", 0.6, 0.7);
          break; }
        case "explode": this.ring(e.x, e.z, 0.3, 3.2, "#ffffff", 0.9, 0.9); this.ring(e.x, e.z, 0.2, 2.2, "#7fd0ff", 0.7, 0.8); this.splash(e.x, e.z, 60, 2.6, "#cfeeff", 0.5); break;
        case "hop": this.ring(e.x, e.z, 0.1, 0.9, "#ffffff", 0.5, 0.6); this.splash(e.x, e.z, 8, 1.0, "#e8f6ff", 0.2); break;
        case "vanish": this.splash(e.x, e.z, 8, 0.8, "#e8f6ff", 0.3); break;
      }
      this.onEvent?.(e);
    }
  }

  private addSinker(kind: ObjKind, x: number, z: number) {
    const { group, mats } = buildObject(kind);
    group.position.set(x, 0.2, z); this.scene.add(group);
    this.sinkers.push({ g: group, t: 0, x, z, mats });
  }

  // ---------- views ----------
  private killView(v: View) { this.scene.remove(v.group); v.mats.forEach((m) => m.dispose()); }
  private makeView(b: Body): View {
    const v: View = { id: b.id, kind: b.kind, group: new THREE.Group(), mats: [], colorIdx: b.color, tier: b.tier, squash: 0, flash: 0, born: 0, yaw: 0 };
    if (b.kind === "ball") {
      const m = mat(COLORS[b.color].hex, 0.3, 1.0, { sheen: 0.4, sheenColor: new THREE.Color("#ffffff"), envMapIntensity: 1.15 });
      v.mats.push(m); v.col = new THREE.Color(COLORS[b.color].hex);
      v.body = mesh(sphereG, m); v.body.scale.setScalar(b.r); v.group.add(v.body);
      const dm = new THREE.MeshBasicMaterial({ map: decalTex(b.color, b.tier, "ball"), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      v.mats.push(dm);
      v.decal = new THREE.Mesh(decalG, dm); v.decal.rotation.x = -Math.PI / 2; v.decal.scale.setScalar(b.r * 1.28); v.decal.position.y = b.r * 0.99; v.group.add(v.decal);
      v.born = b.cool > 0 ? 0 : 1;
    } else {
      const o = buildObject(b.kind); v.group.add(o.group); v.mats = o.mats; v.tail = o.tail;
    }
    this.scene.add(v.group);
    return v;
  }

  private syncBodies(dt: number, t: number) {
    const w = this.world!, wat = w.water;
    const u = this.waterMat.uniforms;
    let nb = 0;
    const seen = new Set<number>();
    for (const b of w.bodies) {
      if (b.dead) continue;
      seen.add(b.id);
      let v = this.views.get(b.id);
      if (!v) { v = this.makeView(b); this.views.set(b.id, v); }
      const h = wat.sample(wat.h, b.x, b.z);
      const gx = wat.sample(wat.gx, b.x, b.z), gz = wat.sample(wat.gz, b.x, b.z);
      v.squash = Math.max(0, v.squash - dt * 4.5); v.flash = Math.max(0, v.flash - dt * 4);
      let y: number, sc = 1, shadowA = 1;
      const bob = Math.sin(t * 1.6 + b.id * 1.7) * 0.025 + Math.sin(t * 2.3 + b.id) * 0.012;
      const g = v.group;
      if (b.kind === "ball") {
        v.born = Math.min(1, v.born + dt * 2.6);
        if (v.col && v.colorIdx !== b.color) { v.colorIdx = b.color; }
        const tc = new THREE.Color(COLORS[b.color].hex);
        v.col!.lerp(tc, 1 - Math.exp(-dt * 16));
        const m = v.mats[0] as THREE.MeshPhysicalMaterial; m.color.copy(v.col!); m.emissive.setRGB(1, 1, 1).multiplyScalar(v.flash * 0.45);
        if (v.tier !== b.tier || (v.decal && (v.decal.material as THREE.MeshBasicMaterial).map !== decalTex(b.color, b.tier, "ball"))) {
          v.tier = b.tier; (v.decal!.material as THREE.MeshBasicMaterial).map = decalTex(b.color, b.tier, "ball"); (v.decal!.material as THREE.MeshBasicMaterial).needsUpdate = true;
        }
        const tt = v.born, pop = tt < 1 ? 1 - Math.exp(-tt * 9) * 0.5 * Math.cos(tt * 14) : 1;
        sc = pop;
        y = b.r * 0.22 + h * 0.5 + bob;
        if (b.sink > 0) { const e = ease(Math.min(1, b.sink)); y -= b.r * 2.5 * e; sc *= 1 - 0.3 * e; shadowA = 1 - e; }
      } else {
        y = 0.04 + h * 0.5 + bob;
        if (b.kind === "bomb") { const f = Math.max(0, b.fuse); sc = 1 + 0.07 * Math.sin(b.age * (10 + (2 - f) * 12)); const m = v.mats[0] as THREE.MeshPhysicalMaterial; m.emissive.setRGB(1, 0.2, 0.1).multiplyScalar(f < 0.7 ? 0.5 * (0.5 + 0.5 * Math.sin(b.age * 40)) : 0); }
        if (b.kind === "sponge") { const k = Math.min(1, b.life / 2.5); y -= (1 - k) * 0.5; }
        if (b.kind === "fish") { if (v.tail) v.tail.rotation.y = Math.sin(b.age * 18) * 0.5; const k = Math.min(1, b.life / 0.4); sc = 0.3 + 0.7 * k; y -= (1 - k) * 0.3; }
        if (b.kind === "frog") {
          if (b.air) { const p = Math.min(1, b.st / 0.5); y += Math.sin(p * Math.PI) * 1.2; } else if (b.hops >= 3) { const k = Math.min(1, b.st / 0.4); sc = 0.3 + 0.7 * k; }
        }
        if (b.kind === "duck" || b.kind === "bomb" || b.kind === "sponge") { v.yaw += (b.vx * 0.2) * dt; }
        const sp = Math.hypot(b.vx, b.vz);
        const tgt = b.kind === "fish" || b.kind === "frog" ? Math.atan2(b.hx, b.hz) : sp > 0.25 ? Math.atan2(b.vx, b.vz) : v.yaw;
        let dy = tgt - v.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); v.yaw += dy * (1 - Math.exp(-dt * 8));
        g.rotation.y = v.yaw;
      }
      g.position.set(b.x, y, b.z);
      if (b.kind === "ball") g.rotation.set(-gz * 0.55, 0, gx * 0.55);
      else { g.rotation.x = -gz * 0.5; g.rotation.z = gx * 0.5; }
      const sq = v.squash * Math.sin(v.squash * 3.14);
      g.scale.set(sc * (1 + 0.14 * sq), sc * (1 - 0.22 * sq), sc * (1 + 0.14 * sq));
      if (nb < 32) { u.uBodies.value[nb].set(b.x, b.z, b.r * (b.sink ? 1 - 0.3 * Math.min(1, b.sink) : 1) * (b.kind === "frog" && b.air ? 0.2 : 1), shadowA); nb++; }
    }
    for (const [id, v] of this.views) if (!seen.has(id)) { this.killView(v); this.views.delete(id); }
    u.uBodyN.value = nb;
    // objects in the air
    const fseen = new Set<number>();
    for (const f of w.falling) {
      fseen.add(f.id);
      let v = this.fallViews.get(f.id);
      if (!v) {
        const o = buildObject(f.kind); const gr = new THREE.Group(); gr.add(o.group); this.scene.add(gr);
        v = { id: f.id, kind: f.kind, group: gr, mats: o.mats, colorIdx: 0, tier: 0, squash: 0, flash: 0, born: 0, yaw: 0 }; this.fallViews.set(f.id, v);
      }
      const k = f.t / f.T;
      v.group.position.set(f.x, 0.1 + 7 * (1 - k * k), f.z); v.group.rotation.set(k * 4, k * 3, 0);
      v.group.scale.setScalar(1 + (1 - k) * 0.25);
    }
    for (const [id, v] of this.fallViews) if (!fseen.has(id)) { this.killView(v); this.fallViews.delete(id); }
  }

  private syncMisc(dt: number, t: number) {
    const w = this.world!, wat = w.water;
    for (const r of this.rings) {
      if (r.t >= r.T) { r.m.visible = false; continue; }
      r.t += dt; const k = Math.min(1, r.t / r.T), e = 1 - Math.pow(1 - k, 3);
      r.m.scale.setScalar(r.r0 + (r.r1 - r.r0) * e);
      (r.m.material as THREE.MeshBasicMaterial).opacity = r.a * (1 - k) * (1 - k);
    }
    for (let i = this.sinkers.length - 1; i >= 0; i--) {
      const s = this.sinkers[i]; s.t += dt;
      s.g.position.y = 0.2 - s.t * 2.8 + Math.max(0, 0.15 - s.t) * 2; s.g.rotation.x += dt * 2; 
      if (s.t > 1) { this.scene.remove(s.g); s.mats.forEach((m) => m.dispose()); this.sinkers.splice(i, 1); }
    }
    for (const h of this.holeViews) {
      h.pulse = Math.max(0, h.pulse - dt * 2.2);
      const p = 1 + 0.12 * Math.sin(h.pulse * Math.PI);
      h.g.scale.set(p, 1 + h.pulse * 0.5, p);
      h.g.position.y = 0.06 + wat.sample(wat.h, h.g.position.x, h.g.position.z) * 0.4 + Math.sin(t * 1.3 + h.R * 7) * 0.01;
    }
    if (this.buoys) {
      this.buoyFlash = Math.max(0, this.buoyFlash - dt * 3);
      const m = new THREE.Matrix4(), s = 1 + this.buoyFlash * 0.45;
      this.buoyPts.forEach((p, i) => {
        const hh = wat.sample(wat.h, p.x, p.z);
        m.makeScale(s, s, s); m.setPosition(p.x, 0.06 + hh * 0.5 + Math.sin(t * 1.5 + i * 0.9) * 0.02 + this.buoyFlash * 0.06, p.z);
        this.buoys!.setMatrixAt(i, m);
      });
      this.buoys.instanceMatrix.needsUpdate = true;
    }
  }

  private uploadWater() {
    const w = this.world!.water, d = this.texData, n = w.h.length;
    for (let k = 0, j = 0; k < n; k++, j += 4) {
      d[j] = toHalf(w.h[k]); d[j + 1] = toHalf(w.gx[k]); d[j + 2] = toHalf(w.gz[k]); d[j + 3] = toHalf(w.foam[k]);
    }
    this.tex.needsUpdate = true;
  }

  // ---------- loop ----------
  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, (now - (this.last || now)) / 1000); this.last = now;
    this.clockT += dt;
    if (this.world) {
      if (!this.paused) this.world.advance(dt);
      this.drain();
      this.uploadWater();
      this.syncBodies(dt, this.clockT);
      this.syncMisc(dt, this.clockT);
      this.updateParticles(this.paused ? 0 : dt);
    }
    this.waterMat.uniforms.uTime.value = this.clockT;
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.(dt);
    // adaptive resolution
    this.ema += (dt - this.ema) * 0.05; this.fps = 1 / this.ema;
    this.adaptT += dt;
    if (this.auto && this.adaptT > 1.2) {
      this.adaptT = 0;
      if (this.ema > 0.028 && this.dpr > 0.65) { this.dpr = Math.max(0.65, this.dpr * 0.85); this.lowered = true; this.resize(); }
      else if (this.ema < 0.0175 && !this.lowered && this.dpr < this.dprMax) { this.dpr = Math.min(this.dprMax, this.dpr * 1.1); this.resize(); }
    }
  };
}
