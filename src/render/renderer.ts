// WebGL2 pond renderer + effects director. Consumes the simulation state and its event stream.
import { inflateSync } from "fflate";
import { World, GRAV, PHYS, predictArc, predictLanding, sailPolar, type Body, type Ev } from "../engine/world";
import { GRID, HX, HZ } from "../engine/water";
import { COLORS, OBJECTS, TOOL_RULES, radiusOf, holeRadius, type ObjKind } from "../engine/defs";
import { framePond, type FrameInsets } from "./framing";
import modelsRaw from "../assets/models.json?raw";
import { bootWaterUrl as bedURL } from "../boot";
import { vertWater, fragWater, vertMesh, fragMesh, vertPart, fragPart } from "./shaders";
import { orient, ident4, mul4, pivotRot, type M4 } from "./mat";
import { WN, WZ } from "../engine/wind";
import { MAX_FOLIAGE_VERTS, Nature } from "./nature";
import { GpuFrameQueue, MAX_GPU_FRAMES } from "./frame-queue";
import { waterTiles } from "./water-tiles";
import { supportsFloatFiltering } from "./float-filter";
import { getProcMeshes } from "./meshes";
import { FloraPass, vertFlora, fragFlora } from "./flora";
import { emitScenery } from "./scenery";

interface Pack {
  data: string;
  indices: string;
  count: number;
  long: boolean;
  stride: number;
  rig: { id: number; role: string; pivot: number[]; parent: number }[];
  thumb: string;
}
const PACK: Record<string, Pack> = JSON.parse(modelsRaw);
export const THUMBS: Record<string, string> = Object.fromEntries(Object.entries(PACK).map(([k, v]) => [k === "pebble" ? "pebble" : k, v.thumb]));

const hexRGB = (h: string) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const CRGB = COLORS.map((c) => hexRGB(c.hex));
const b64 = (s: string) => {
  const t = atob(s),
    u = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i);
  return inflateSync(u);
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

// Visual radius (model scale) used while a toy is in the air / in the hand.
export const FLY_R: Record<ObjKind, number> = {
  pebble: 0.34, bowling: 0.55, duck: 0.62, sponge: 0.6, bomb: 0.46, fish: 0.42, frog: 0.4,
  vane: 0.72, sail: 0.58, drogue: 0.42,
};
// How much of the model hangs below the waterline (in model units).
const DRAFT: Record<string, number> = {
  pebble: 0.15, bowling: 0.9, duck: 0.28, sponge: 0.3, bomb: 0.85, fish: 0.22, frog: 0.2,
  vane: 0.0, sail: 0.0, drogue: 0.0,
};

interface Mesh {
  vao: WebGLVertexArrayObject;
  n: number;
  long: boolean;
  donor: boolean;
  proc?: boolean;
  mat?: 0 | 1 | 2 | 3;
  rig: Pack["rig"];
}
interface Particle {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  size: number; life: number; t: number; kind: number; col: number[]; g: number; drag: number; ring: boolean;
}
interface Ghost {
  kind: string; x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; wy: number; t: number; life: number; r: number; tint?: number[]; sphere?: boolean;
}
interface Popup { x: number; z: number; text: string; color: string; t: number; life: number; size: number; rise: number }
interface Flash { x: number; z: number; t: number; life: number; color: string; r: number; kind: "ring" | "cross" | "burst" }
interface FieldSlot {
  field: WebGLTexture; wind: WebGLTexture;
  world: World | null; revision: number; windRevision: number;
}
interface Wob { a: number; ph: number; t: number; dx: number; dz: number }

export interface HeldToy {
  kind: ObjKind;
  x: number; z: number; y: number;
  vx?: number; vz?: number;
  yaw: number; tx: number; tz: number; // tilt lean
  valid: boolean;
  land: { x: number; z: number; speed: number } | null;
  scale: number;
}
export interface FrameUI {
  held?: HeldToy | null;
  commandId?: number | null;
  commandPoint?: { x: number; z: number } | null;
  hoverTool?: number | null;
  lang: "vi" | "en";
  insets: FrameInsets;
  mode: "play" | "home" | "menu";
}

export class PondRenderer {
  canvas: HTMLCanvasElement;
  ov: HTMLCanvasElement;
  g: WebGL2RenderingContext;
  ctx: CanvasRenderingContext2D;
  wp!: WebGLProgram; wpCalm!: WebGLProgram; mp!: WebGLProgram; pp!: WebGLProgram; bp!: WebGLProgram;
  loc = new Map<string, WebGLUniformLocation | null>();
  quad!: WebGLVertexArrayObject;
  fieldTex!: WebGLTexture; bedTex!: WebGLTexture; windTex!: WebGLTexture;
  nature = new Nature();
  private fieldSlots: FieldSlot[] = [];
  fieldData = new Float32Array(GRID.nx * GRID.nz * 4);
  meshes = new Map<string, Mesh>();
  procMeshes = new Map<string, Mesh>();
  sphere!: Mesh;
  private buoyBuf!: WebGLBuffer;
  private buoyData = new Float32Array(0);
  private flora: FloraPass | null = null;
  private floraPalette = new Float32Array(CRGB.flat());
  private foliageSlots: { vao: WebGLVertexArrayObject; buffer: WebGLBuffer }[] = [];
  folVAO!: WebGLVertexArrayObject; folBuf!: WebGLBuffer; folData = new Float32Array(MAX_FOLIAGE_VERTS * 10);
  partVAO!: WebGLVertexArrayObject; partBuf!: WebGLBuffer; partData = new Float32Array(2600 * 10);
  private thumbsBaked = false;
  center = [0, 0]; half = [6, 10]; target = { c: [0, 0], h: [6, 10] }; fitKey = "";
  quality: "auto" | "high" | "low" = "auto";
  // Keep the configured pixel density stable. Backpressure controls throughput,
  // not image quality or simulation parameters.
  private frameQueue = new GpuFrameQueue();
  private fieldWorld: World | null = null;
  private fieldRev = -1;
  private generation = 0;
  private restoreTimer = 0;
  private bedImage = new Image();
  private linearField = false;
  framesSubmitted = 0;
  framesDeferred = 0;
  resizeCount = 0;
  recovering = false;
  recoveryError = false;
  get blocked() { return this.lost || this.recovering || this.recoveryError || this.g.isContextLost(); }
  time = 0;
  parts: Particle[] = [];
  ghosts: Ghost[] = [];
  popups: Popup[] = [];
  flashes: Flash[] = [];
  rings: { x: number; z: number; t: number; s: number }[] = [];
  wob = new Map<number, Wob>();
  poses = new Map<number, { kind: string; x: number; z: number; y: number; yaw: number; r: number; color: number; tier: number }>();
  shake = 0; flashT = 0;
  world: World | null = null;
  bubbleAcc = 0;
  holeOpen: number[] = [];
  private rigBuf = new Float32Array(9 * 16);
  private mrot = new Float32Array(9);
  private waterUniforms = {
    zf: new Float32Array(12), zr: new Float32Array(6),
    hf: new Float32Array(24), hc: new Float32Array(18), ho: new Float32Array(6),
    bf: new Float32Array(160), lift: new Float32Array(40), rf: new Float32Array(64), tf: new Float32Array(32),
    tb: new Float32Array(160), tl: new Float32Array(40), th: new Float32Array(24),
    tc: new Float32Array(18), to: new Float32Array(6), tr: new Float32Array(64), tt: new Float32Array(32),
  };
  w = 1; h = 1; dpr = 1;
  lost = false;
  bedReady = false;

  constructor(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ov = overlay;
    const g = canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance" });
    if (!g) throw new Error("WebGL2 is required");
    this.g = g;
    this.ctx = overlay.getContext("2d")!;
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.lost = true;
      this.recovering = true;
      this.bedReady = false;
      this.frameQueue.reset(); // all old GL objects are invalid after loss
      this.generation++;
      this.recoveryNotice(true);
      window.clearTimeout(this.restoreTimer);
      this.restoreTimer = window.setTimeout(() => {
        if (this.lost && !document.hidden) this.failRecovery(new Error("WebGL context restoration timed out"));
      }, 12000);
    });
    canvas.addEventListener("webglcontextrestored", () => {
      window.clearTimeout(this.restoreTimer);
      this.lost = false;
      try { this.initGpu(); }
      catch (error) { this.failRecovery(error); }
    });
    this.initGpu();
  }

  private recoveryNotice(show: boolean, failed = false) {
    let el = document.getElementById("ripple-gpu-recovery");
    if (!show) { el?.remove(); return; }
    if (!el) {
      el = document.createElement("div");
      el.id = "ripple-gpu-recovery";
      el.setAttribute("role", "status");
      Object.assign(el.style, {position:"fixed", inset:"0", zIndex:"95", display:"grid", placeItems:"center", background:"rgba(4,42,49,.64)", color:"#e8fff8", textAlign:"center", padding:"24px", font:"600 15px system-ui"});
      document.body.appendChild(el);
    }
    const vi = document.documentElement.lang === "vi" || navigator.language.toLowerCase().startsWith("vi");
    el.textContent = failed ? (vi ? "Không thể khôi phục mặt hồ." : "The pond could not be restored.") : (vi ? "Đang khôi phục mặt hồ…" : "Restoring the pond…");
    if (failed) {
      const b = document.createElement("button"); b.textContent = vi ? "Thử lại" : "Try again";
      b.style.cssText="padding:12px 22px;background:#fff3c3;color:#073642;border-radius:14px;font-weight:700";
      b.onclick=()=>location.reload(); el.appendChild(b);
    }
  }
  private failRecovery(error: unknown) {
    this.recoveryError = true;
    this.lost = true;
    this.recoveryNotice(true, true);
    window.RIPPLE_BOOT?.fail();
    console.error("RIPPLE renderer", error);
  }
  private initGpu() {
    const g = this.g;
    const generation = ++this.generation;
    this.loc.clear(); this.meshes.clear(); this.procMeshes.clear();
    this.frameQueue.reset();
    this.fieldWorld = null; this.fieldRev = -1;
    this.fieldSlots = [];
    this.flora = null; // context-owned resources are rebuilt lazily after restoration
    this.bedReady = false; this.recoveryError = false;
    // Same RGBA32F field and exact sample coordinates. If float filtering
    // is unavailable, compile the original four-fetch interpolation.
    this.linearField = supportsFloatFiltering(g);
    const fieldShader = (src: string) => this.linearField
      ? src.replace("#version 300 es", "#version 300 es\n#define RIPPLE_FLOAT_LINEAR 1") : src;
    // Compile out the wind/terrain path entirely on Stillwater and the menu.
    // Both variants share every original optical term and the same field texture.
    this.wpCalm = this.compile(vertWater, fieldShader(fragWater));
    this.wp = this.compile(vertWater, fieldShader(fragWater.replace("#version 300 es", "#version 300 es\n#define RIPPLE_BREEZE 1")));
    this.mp = this.compile(vertMesh, fieldShader(fragMesh));
    const instanced = (src: string) => src.replace("#version 300 es", "#version 300 es\n#define RIPPLE_INSTANCED 1");
    this.bp = this.compile(instanced(vertMesh), instanced(fieldShader(fragMesh)));
    this.pp = this.compile(vertPart, fragPart);
    // fullscreen quad
    this.quad = g.createVertexArray()!;
    g.bindVertexArray(this.quad);
    const qb = g.createBuffer()!;
    g.bindBuffer(g.ARRAY_BUFFER, qb);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
    const a = g.getAttribLocation(this.wp, "aPos");
    g.enableVertexAttribArray(a);
    g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
    // textures
    this.fieldTex = g.createTexture()!;
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, this.fieldTex);
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, this.linearField ? g.LINEAR : g.NEAREST], [g.TEXTURE_MAG_FILTER, this.linearField ? g.LINEAR : g.NEAREST], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]] as const) g.texParameteri(g.TEXTURE_2D, k, v);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, GRID.nx, GRID.nz, 0, g.RGBA, g.FLOAT, this.fieldData);
    this.bedTex = g.createTexture()!;
    g.activeTexture(g.TEXTURE1);
    g.bindTexture(g.TEXTURE_2D, this.bedTex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([15, 110, 119, 255]));
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]] as const) g.texParameteri(g.TEXTURE_2D, k, v);
    this.windTex = g.createTexture()!;
    g.activeTexture(g.TEXTURE2);
    g.bindTexture(g.TEXTURE_2D, this.windTex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, WN, WZ, 0, g.RGBA, g.FLOAT, null);
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]] as const) g.texParameteri(g.TEXTURE_2D, k, v);
    this.fieldSlots.push({ field: this.fieldTex, wind: this.windTex, world: null, revision: -1, windRevision: -1 });
    // One texture pair per in-flight frame. Updating a texture still sampled
    // by older draws forces a driver copy or stalls both CPU and GPU.
    for (let i = 1; i < MAX_GPU_FRAMES; i++) {
      const field = g.createTexture()!, wind = g.createTexture()!;
      g.bindTexture(g.TEXTURE_2D, field);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, GRID.nx, GRID.nz, 0, g.RGBA, g.FLOAT, null);
      for (const [k, v] of [[g.TEXTURE_MIN_FILTER, this.linearField ? g.LINEAR : g.NEAREST], [g.TEXTURE_MAG_FILTER, this.linearField ? g.LINEAR : g.NEAREST], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]] as const) g.texParameteri(g.TEXTURE_2D, k, v);
      g.bindTexture(g.TEXTURE_2D, wind);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, WN, WZ, 0, g.RGBA, g.FLOAT, null);
      for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]] as const) g.texParameteri(g.TEXTURE_2D, k, v);
      this.fieldSlots.push({ field, wind, world: null, revision: -1, windRevision: -1 });
    }
    g.activeTexture(g.TEXTURE0);
    const im = this.bedImage;
    const uploadBed = () => {
      if (this.lost || generation !== this.generation) return;
      try {
        g.activeTexture(g.TEXTURE1);
        g.bindTexture(g.TEXTURE_2D, this.bedTex);
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im);
        this.bedReady = true;
        window.RIPPLE_BOOT?.step(3, navigator.language.toLowerCase().startsWith("vi") ? "Đang đánh thức mặt nước" : "Waking the water");
      } catch (error) { this.failRecovery(error); }
    };
    im.onload = uploadBed;
    im.onerror = () => this.failRecovery(new Error("Water texture failed to decode"));
    if (im.complete && im.naturalWidth) uploadBed();
    else if (!im.src) im.src = bedURL;
    this.sphere = this.makeSphere();
    this.buoyBuf = g.createBuffer()!;
    g.bindVertexArray(this.sphere.vao);
    g.bindBuffer(g.ARRAY_BUFFER, this.buoyBuf);
    for (let i = 0; i < 5; i++) {
      const loc = 4 + i;
      g.enableVertexAttribArray(loc);
      g.vertexAttribPointer(loc, 3, g.FLOAT, false, 60, i * 12);
      g.vertexAttribDivisor(loc, 1);
    }
    // particles
    this.partVAO = g.createVertexArray()!;
    g.bindVertexArray(this.partVAO);
    this.partBuf = g.createBuffer()!;
    g.bindBuffer(g.ARRAY_BUFFER, this.partBuf);
    g.bufferData(g.ARRAY_BUFFER, this.partData.byteLength, g.DYNAMIC_DRAW);
    for (const [name, n, off] of [["aPos", 3, 0], ["aSize", 2, 3], ["aCol", 4, 5], ["aKind", 1, 9]] as const) {
      const l = g.getAttribLocation(this.pp, name);
      g.enableVertexAttribArray(l);
      g.vertexAttribPointer(l, n, g.FLOAT, false, 40, off * 4);
    }
    // Match the fenced texture slots: never overwrite vegetation still in flight.
    this.foliageSlots = [];
    for (let i = 0; i < this.fieldSlots.length; i++) {
      this.folVAO = g.createVertexArray()!;
      g.bindVertexArray(this.folVAO);
      this.folBuf = g.createBuffer()!;
      g.bindBuffer(g.ARRAY_BUFFER, this.folBuf);
      g.bufferData(g.ARRAY_BUFFER, this.folData.byteLength, g.DYNAMIC_DRAW);
      for (const [name, n, off] of [["aPos", 3, 0], ["aNormal", 3, 3], ["aDonor", 4, 6]] as const) {
        const l = g.getAttribLocation(this.mp, name);
        if (l < 0) continue;
        g.enableVertexAttribArray(l);
        g.vertexAttribPointer(l, n, g.FLOAT, false, 40, off * 4);
      }
      const rigLoc = g.getAttribLocation(this.mp, "aRig");
      if (rigLoc >= 0) { g.disableVertexAttribArray(rigLoc); g.vertexAttrib1f(rigLoc, 0); }
      this.foliageSlots.push({ vao: this.folVAO, buffer: this.folBuf });
    }
    g.bindVertexArray(null);
    if (!this.thumbsBaked) {
      this.thumbsBaked = true;
      try { this.bakeProcThumbs(); } catch { /* leave empty fallback if offscreen FBO unsupported */ }
    }
  }

  private procMesh(name: string): Mesh | null {
    let m = this.procMeshes.get(name);
    if (m) return m;
    const raw = getProcMeshes()[name];
    if (!raw) return null;
    const g = this.g;
    const vao = g.createVertexArray()!;
    g.bindVertexArray(vao);
    const vbo = g.createBuffer()!;
    g.bindBuffer(g.ARRAY_BUFFER, vbo);
    g.bufferData(g.ARRAY_BUFFER, raw.verts, g.STATIC_DRAW);
    for (const [attr, n, off] of [["aPos", 3, 0], ["aNormal", 3, 3], ["aDonor", 4, 6]] as const) {
      const l = g.getAttribLocation(this.mp, attr);
      if (l < 0) continue;
      g.enableVertexAttribArray(l);
      g.vertexAttribPointer(l, n, g.FLOAT, false, 40, off * 4);
    }
    const rigLoc = g.getAttribLocation(this.mp, "aRig");
    if (rigLoc >= 0) { g.disableVertexAttribArray(rigLoc); g.vertexAttrib1f(rigLoc, 0); }
    const ibo = g.createBuffer()!;
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ibo);
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, raw.idx, g.STATIC_DRAW);
    g.bindVertexArray(null);
    m = { vao, n: raw.idx.length, long: false, donor: true, proc: true, mat: raw.mat, rig: [] };
    this.procMeshes.set(name, m);
    return m;
  }

  /** Render crisp studio-lit transparent 3D thumbnails for the Breeze wind toys using the exact live PBR shader. */
  private bakeProcThumbs() {
    const g = this.g;
    const S = 144;
    const fbo = g.createFramebuffer();
    const tex = g.createTexture();
    const rb = g.createRenderbuffer();
    if (!fbo || !tex || !rb) return;
    g.bindTexture(g.TEXTURE_2D, tex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, S, S, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.bindRenderbuffer(g.RENDERBUFFER, rb);
    g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT16, S, S);
    g.bindFramebuffer(g.FRAMEBUFFER, fbo);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0);
    g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, rb);
    if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) {
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      g.deleteFramebuffer(fbo); g.deleteTexture(tex); g.deleteRenderbuffer(rb);
      return;
    }
    g.viewport(0, 0, S, S);
    g.enable(g.DEPTH_TEST);
    g.depthFunc(g.LEQUAL);
    g.disable(g.BLEND);
    g.useProgram(this.mp);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, this.fieldTex);
    g.uniform1i(this.U(this.mp, "uField"), 0);
    g.uniform1f(this.U(this.mp, "uTime"), 0);
    const px = new Uint8Array(S * S * 4);
    const cv = document.createElement("canvas");
    cv.width = cv.height = S;
    const c2 = cv.getContext("2d")!;
    const img = c2.createImageData(S, S);
    const capture = (kind: "sail" | "vane" | "drogue", draw: () => void) => {
      g.clearColor(0, 0, 0, 0);
      g.clearDepth(1);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      draw();
      g.readPixels(0, 0, S, S, g.RGBA, g.UNSIGNED_BYTE, px);
      for (let y = 0; y < S; y++) {
        const src = (S - 1 - y) * S * 4;
        img.data.set(px.subarray(src, src + S * 4), y * S * 4);
      }
      c2.putImageData(img, 0, 0);
      THUMBS[kind] = cv.toDataURL("image/png");
    };
    capture("sail", () => {
      g.uniform2fv(this.U(this.mp, "uCenter"), [0.05, 0.28]);
      g.uniform2fv(this.U(this.mp, "uHalf"), [1.28, 1.28]);
      this.drawSailComposite(0, -0.05, 0.55, 0.88, 1.05, -0.42, 0.14, 0.85, 0, 0.25, false);
    });
    capture("vane", () => {
      g.uniform2fv(this.U(this.mp, "uCenter"), [0, 0.08]);
      g.uniform2fv(this.U(this.mp, "uHalf"), [1.55, 1.55]);
      this.drawVaneComposite(0, 0.0, 0.28, 1.0, 0.44, [0.1, 1, 0.42], 0.55, false);
    });
    capture("drogue", () => {
      g.uniform2fv(this.U(this.mp, "uCenter"), [-0.14, 0.04]);
      g.uniform2fv(this.U(this.mp, "uHalf"), [1.45, 1.45]);
      const dc = this.procMesh("drogue_chute");
      if (dc) this.drawMesh(dc, { pos: [0.05, -0.1, 0.12], scale: [0.88, 0.88, 0.88], yaw: -1.18, n: [0.05, 1, 0.45], clip: false, mat: 3 });
      const df = this.procMesh("drogue_float");
      if (df) this.drawMesh(df, { pos: [-0.46, 0.35, -0.12], scale: [0.58, 0.58, 0.58], yaw: 0.4, n: [-0.24, 1, 0.48], clip: false, mat: 0 });
    });
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.deleteFramebuffer(fbo);
    g.deleteTexture(tex);
    g.deleteRenderbuffer(rb);
    g.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  /** Leave enough frames in flight to overlap CPU/GPU work, without a growing queue. */
  private canSubmit() {
    if (this.lost || this.g.isContextLost()) return false;
    const ready = this.frameQueue.canSubmit(this.g, MAX_GPU_FRAMES);
    if (!ready) this.framesDeferred++;
    return ready;
  }

  private compile(vs: string, fs: string) {
    const g = this.g;
    const sh = (t: number, s: string) => {
      const o = g.createShader(t)!;
      g.shaderSource(o, s);
      g.compileShader(o);
      if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(o) || "shader");
      return o;
    };
    const p = g.createProgram()!;
    const v = sh(g.VERTEX_SHADER, vs), f = sh(g.FRAGMENT_SHADER, fs);
    g.attachShader(p, v); g.attachShader(p, f);
    // Shared sphere VAO for individual bodies and instanced buoys.
    for (const [i, name] of ["aPos", "aNormal", "aDonor", "aRig", "aInstanceM"].entries()) g.bindAttribLocation(p, i, name);
    g.bindAttribLocation(p, 7, "aInstancePos"); g.bindAttribLocation(p, 8, "aInstanceColor");
    g.linkProgram(p);
    const ok = g.getProgramParameter(p, g.LINK_STATUS), log = g.getProgramInfoLog(p);
    g.detachShader(p, v); g.detachShader(p, f); g.deleteShader(v); g.deleteShader(f);
    if (!ok) { g.deleteProgram(p); throw new Error(log || "link"); }
    return p;
  }
  private U(p: WebGLProgram, n: string) {
    const k = (p === this.wpCalm ? "c" : p === this.wp ? "w" : p === this.mp ? "m" : p === this.bp ? "b" : "p") + n;
    if (!this.loc.has(k)) this.loc.set(k, this.g.getUniformLocation(p, n));
    return this.loc.get(k)!;
  }
  private makeSphere(): Mesh {
    const g = this.g;
    const pos: number[] = [], idx: number[] = [];
    const A = 40, B = 24;
    for (let i = 0; i <= A; i++) {
      const a = (i / A) * Math.PI * 2;
      for (let j = 0; j <= B; j++) {
        const b = (j / B) * Math.PI;
        const x = Math.cos(a) * Math.sin(b), y = Math.cos(b), z = Math.sin(a) * Math.sin(b);
        pos.push(x, y, z);
        if (i < A && j < B) {
          const k = i * (B + 1) + j;
          idx.push(k, k + B + 1, k + 1, k + 1, k + B + 1, k + B + 2);
        }
      }
    }
    const vao = g.createVertexArray()!;
    g.bindVertexArray(vao);
    for (const name of ["aPos", "aNormal"]) {
      const b = g.createBuffer()!;
      g.bindBuffer(g.ARRAY_BUFFER, b);
      g.bufferData(g.ARRAY_BUFFER, new Float32Array(pos), g.STATIC_DRAW);
      const l = g.getAttribLocation(this.mp, name);
      g.enableVertexAttribArray(l);
      g.vertexAttribPointer(l, 3, g.FLOAT, false, 0, 0);
    }
    const ix = g.createBuffer()!;
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ix);
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), g.STATIC_DRAW);
    return { vao, n: idx.length, long: false, donor: false, rig: [] };
  }
  private mesh(kind: string): Mesh | null {
    let m = this.meshes.get(kind);
    if (m) return m;
    const pk = PACK[kind];
    if (!pk) return null;
    const g = this.g;
    const vao = g.createVertexArray()!;
    g.bindVertexArray(vao);
    const vbo = g.createBuffer()!;
    g.bindBuffer(g.ARRAY_BUFFER, vbo);
    g.bufferData(g.ARRAY_BUFFER, b64(pk.data), g.STATIC_DRAW);
    for (const [name, n, type, off, norm] of [
      ["aPos", 3, g.SHORT, 0, true], ["aNormal", 3, g.SHORT, 6, true], ["aDonor", 4, g.UNSIGNED_BYTE, 12, true], ["aRig", 1, g.UNSIGNED_BYTE, 16, false],
    ] as const) {
      const l = g.getAttribLocation(this.mp, name);
      if (l < 0) continue;
      g.enableVertexAttribArray(l);
      g.vertexAttribPointer(l, n, type, norm, pk.stride || 16, off);
    }
    const ix = g.createBuffer()!;
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ix);
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, b64(pk.indices), g.STATIC_DRAW);
    m = { vao, n: pk.count, long: pk.long, donor: true, rig: pk.rig };
    this.meshes.set(kind, m);
    return m;
  }

  // ---------- camera ----------
  fit(w: World, ins: FrameInsets, mode: "play" | "home" | "menu", snap = false) {
    const W = this.canvas.clientWidth, H = this.canvas.clientHeight;
    const key = `${w.lv.id}|${W}|${H}|${ins.top}|${ins.bottom}|${ins.left ?? 0}|${ins.right ?? 0}|${mode}`;
    if (key === this.fitKey && !snap) return;
    const first = this.fitKey === "";
    this.fitKey = key;
    const ratio = W / Math.max(H, 1);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const z of w.lv.zone) {
      x0 = Math.min(x0, z.x - z.a); x1 = Math.max(x1, z.x + z.a);
      const b = z.t === "c" ? z.a : z.b;
      z0 = Math.min(z0, z.z - b); z1 = Math.max(z1, z.z + b);
    }
    const include = (x: number, z: number, r: number) => {
      x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r);
      z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r);
    };
    for (const b of w.lv.balls) include(b.x, b.z, Math.max(0.8, radiusOf(b.t)));
    for (const h of w.holes) include(h.x, h.z, Math.max(0.8, holeRadius(h.t)));
    if (mode === "play" || mode === "menu") {
      // Geometry, not the simulated water-grid dimensions, controls the playable crop.
      // Water rendering safely samples its clamped field outside the simulation rectangle.
      const framed = framePond(W, H, { x0, x1, z0, z1 }, ins);
      this.target = { c: framed.center, h: framed.half };
      // Snap only on an actual viewport/layout change: pointer mapping and the visible
      // playfield agree immediately, without breathing when HUD content updates.
      this.center = framed.center.slice();
      this.half = framed.half.slice();
      return;
    }
    const top = ins.top, bot = ins.bottom;
    const usable = Math.max(H * 0.45, H - top - bot);
    const natural = Math.max(((z1 - z0 + 1.3) * H) / usable / 2, (x1 - x0 + 1.6) / ratio / 2, 6.2);
    const halfY = Math.min(natural, (HX - Math.abs((x0 + x1) / 2) - 2) / ratio, HZ - Math.abs((z0 + z1) / 2 - GRID.cz) - 2);
    this.target = { h: [halfY * ratio, halfY], c: [(x0 + x1) / 2, (z0 + z1) / 2 + ((bot - top) * halfY) / H] };
    if (first || snap) {
      this.half = [this.target.h[0] * 1.22, this.target.h[1] * 1.22]; // gentle zoom-in on entry
      this.center = this.target.c.slice();
    }
  }
  project(x: number, z: number, y = 0) {
    return { x: (0.5 + (x - this.center[0]) / this.half[0] / 2) * this.w, y: (0.5 + (z - this.center[1] - y * 0.38) / this.half[1] / 2) * this.h };
  }
  unproject(px: number, py: number) {
    const b = this.canvas.getBoundingClientRect();
    return { x: this.center[0] + (((px - b.left) / b.width) * 2 - 1) * this.half[0], z: this.center[1] + (((py - b.top) / b.height) * 2 - 1) * this.half[1] };
  }
  get pxPerUnit() {
    return this.w / (2 * this.half[0]);
  }

  resize() {
    const c = this.canvas;
    const d = Math.min(window.devicePixelRatio || 1, this.quality === "high" ? 2 : this.quality === "low" ? 0.8 : 1.5);
    const W = Math.max(1, Math.round(c.clientWidth * d)), H = Math.max(1, Math.round(c.clientHeight * d));
    this.w = c.clientWidth; this.h = c.clientHeight; this.dpr = d;
    if (c.width !== W || c.height !== H) {
      if (c.width !== W) c.width = W;
      if (c.height !== H) c.height = H;
      this.resizeCount++;
    }
    if (this.ov.width !== W) this.ov.width = W;
    if (this.ov.height !== H) this.ov.height = H;
    this.g.viewport(0, 0, W, H);
  }

  setWorld(w: World | null) {
    this.world = w;
    this.parts.length = 0; this.ghosts.length = 0; this.popups.length = 0; this.flashes.length = 0; this.rings.length = 0;
    this.wob.clear(); this.poses.clear(); this.fitKey = "";
    this.nature.setWorld(w);
    for (const slot of this.fieldSlots) { slot.world = null; slot.revision = slot.windRevision = -1; }
    this.fieldWorld = null; this.fieldRev = -1;
    this.holeOpen = w ? w.holes.map(() => 0) : [];
    this.shake = 0;
  }

  // ---------- effects ----------
  private emit(p: Partial<Particle> & { x: number; y: number; z: number }) {
    if (this.parts.length > 2400) return;
    this.parts.push({ vx: 0, vy: 0, vz: 0, size: 0.08, life: 1, t: 0, kind: 0, col: [1, 1, 1, 1], g: GRAV * 0.8, drag: 0.4, ring: false, ...p });
  }
  private ring(x: number, z: number, s = 0.7) {
    if (this.rings.length >= 16) this.rings.shift();
    this.rings.push({ x, z, t: 0, s });
  }
  private droplets(x: number, z: number, n: number, sp: number, up: number, spread = 0.2, size = 0.08, ring = true) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, h = sp * rnd(0.35, 1), r = Math.random() * spread;
      this.emit({ x: x + Math.cos(a) * r, y: 0.04, z: z + Math.sin(a) * r, vx: Math.cos(a) * h, vz: Math.sin(a) * h, vy: up * rnd(0.55, 1.15), size: size * rnd(0.55, 1.25), life: 1.4, ring });
    }
  }
  private pop(x: number, z: number, text: string, color: string, size = 22, life = 1.1, rise = 46) {
    this.popups.push({ x, z, text, color, t: 0, life, size, rise });
  }
  private wobble(id: number, a: number, dx = 0, dz = 0) {
    this.wob.set(id, { a: Math.min(0.5, a + (this.wob.get(id)?.a || 0) * 0.5), ph: 0, t: 0, dx, dz });
  }

  consume(evs: Ev[], w: World) {
    for (const e of evs) {
      switch (e.e) {
        case "splash": {
          const s = clamp(e.speed / 10.5, 0.3, 1.6);
          const big = e.kind === "bowling" ? 2 : 1;
          this.droplets(e.x, e.z, Math.round((7 + e.energy * 0.12) * big), (1.2 + e.r * 3 + s * 1.4) * (big > 1 ? 1.3 : 1), 2.4 + s * 2.6, e.r * 0.9, 0.07 + e.r * 0.06);
          this.ring(e.x, e.z, clamp(e.speed / 12, 0.3, 1) * big);
          this.emit({ x: e.x, y: 0.05, z: e.z, size: 0.5 + e.r, life: 0.5, kind: 3, col: [1, 1, 1, 0.28], g: 0, drag: 3, vy: 0.3 });
          for (let i = 0; i < 6; i++) this.emit({ x: e.x + rnd(-0.1, 0.1), y: -0.05, z: e.z + rnd(-0.1, 0.1), vy: rnd(0.6, 1.5), vx: rnd(-0.3, 0.3), vz: rnd(-0.3, 0.3), size: rnd(0.05, 0.11), life: rnd(0.5, 1), kind: 2, g: -1.5, drag: 1.2, col: [1, 1, 1, 0.8] });
          break;
        }
        case "jet": {
          const n = Math.round(3 + e.h * 7);
          for (let i = 0; i < n; i++) {
            const vy = Math.sqrt(2 * GRAV * e.h * rnd(0.35, 1.1)) * 0.8;
            this.emit({ x: e.x + rnd(-0.05, 0.05), y: 0.05, z: e.z + rnd(-0.05, 0.05), vx: rnd(-0.35, 0.35), vz: rnd(-0.35, 0.35), vy, size: rnd(0.05, 0.11), life: 1.6, ring: i % 3 === 0 });
          }
          break;
        }
        case "tap":
          this.ring(e.x, e.z, 0.55);
          this.droplets(e.x, e.z, 4, 0.8, 1.6, 0.1, 0.05, false);
          break;
        case "hit": {
          const s = clamp(e.s / 3, 0.2, 1.2);
          this.droplets(e.x, e.z, Math.round(2 + s * 5), 0.9 + s, 1.4 + s * 1.5, 0.15, 0.05);
          this.wobble(e.a, s * 0.2, 0, 0);
          this.wobble(e.b, s * 0.2, 0, 0);
          break;
        }
        case "bonk":
          this.wobble(e.id, 0.32);
          this.flashes.push({ x: e.x, z: e.z, t: 0, life: 0.35, color: "#ffffff", r: 0.6, kind: "burst" });
          break;
        case "merge": {
          const c = CRGB[e.color];
          for (let i = 0; i < 22; i++) {
            const a = (i / 22) * Math.PI * 2 + Math.random() * 0.3, sp = rnd(1.2, 3.2);
            this.emit({ x: e.x, y: 0.2, z: e.z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: rnd(1.5, 4.2), size: rnd(0.07, 0.15), life: rnd(0.55, 1), kind: i % 2 ? 1 : 4, col: [c[0], c[1], c[2], 1], g: GRAV * 0.5, drag: 1.1 });
          }
          this.ring(e.x, e.z, 0.9);
          this.flashes.push({ x: e.x, z: e.z, t: 0, life: 0.5, color: COLORS[e.color].hex, r: e.r * 2.6, kind: "ring" });
          this.wobble(e.id, 0.34);
          break;
        }
        case "swap":
          this.flashes.push({ x: e.x, z: e.z, t: 0, life: 0.5, color: "#ffffff", r: 1, kind: "cross" });
          this.pop(e.x, e.z, "⇄", "#fff", 26, 0.7, 24);
          break;
        case "capture": {
          const h = w.holes[e.hole];
          const c = CRGB[e.color];
          if (e.ok) {
            for (let i = 0; i < 26; i++) {
              const a = Math.random() * Math.PI * 2, sp = rnd(0.6, 2.4);
              this.emit({ x: e.x, y: 0.1, z: e.z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: rnd(2.4, 6), size: rnd(0.08, 0.16), life: rnd(0.7, 1.3), kind: i % 3 ? 1 : 4, col: [c[0] * 0.5 + 0.5, c[1] * 0.5 + 0.5, c[2] * 0.5 + 0.5, 1], g: GRAV * 0.55, drag: 0.9 });
            }
            this.flashes.push({ x: e.x, z: e.z, t: 0, life: 0.8, color: COLORS[e.color].hex, r: (h?.R || 1) * 1.8, kind: "ring" });
            this.pop(e.x, e.z - 0.2, `+${e.pts}`, "#fff7c2", 26 + Math.min(10, e.tier * 2), 1.3, 70);
            if (e.combo > 1) this.pop(e.x, e.z + 0.4, `×${e.combo}`, "#ffd34d", 22 + e.combo * 3, 1.2, 50);
          } else {
            for (let i = 0; i < 10; i++) this.emit({ x: e.x + rnd(-0.3, 0.3), y: 0.1, z: e.z + rnd(-0.3, 0.3), vy: rnd(0.8, 2), size: rnd(0.3, 0.6), life: 0.8, kind: 3, col: [0.55, 0.62, 0.66, 0.5], g: -0.4, drag: 2 });
            this.flashes.push({ x: e.x, z: e.z, t: 0, life: 0.7, color: "#ff5565", r: (h?.R || 1) * 1.6, kind: "cross" });
            this.pop(e.x, e.z, "✕", "#ff7a86", 30, 1, 36);
          }
          this.ring(e.x, e.z, 0.6);
          break;
        }
        case "explode": {
          this.shake = Math.max(this.shake, 0.55);
          this.flashT = 0.18;
          this.droplets(e.x, e.z, 70, 6.5, 9, 0.5, 0.14);
          this.ring(e.x, e.z, 1); this.ring(e.x, e.z, 1);
          for (let i = 0; i < 10; i++) this.emit({ x: e.x + rnd(-0.4, 0.4), y: rnd(0, 0.4), z: e.z + rnd(-0.4, 0.4), vy: rnd(0.8, 2.2), vx: rnd(-1, 1), vz: rnd(-1, 1), size: rnd(0.8, 1.6), life: rnd(0.6, 1.1), kind: 3, col: [1, 1, 1, 0.34], g: -0.5, drag: 2.2 });
          for (let i = 0; i < 26; i++) { const a = Math.random() * 6.283, sp = rnd(2, 7); this.emit({ x: e.x, y: 0.3, z: e.z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: rnd(2, 8), size: rnd(0.12, 0.3), life: rnd(0.3, 0.7), kind: 1, col: [1, 0.62 + Math.random() * 0.3, 0.25, 1], g: GRAV * 0.6, drag: 1.5 }); }
          this.flashes.push({ x: e.x, z: e.z, t: 0, life: 0.55, color: "#ffe9b0", r: TOOL_RULES.bomb.radius, kind: "ring" });
          this.flashes.push({ x: e.x, z: e.z, t: 0, life: 0.25, color: "#fff4d0", r: 1.4, kind: "burst" });
          const p = this.poses.get(e.id);
          if (p) this.ghosts.push({ kind: "bomb", x: p.x, y: 0.3, z: p.z, vx: 0, vy: 2, vz: 0, yaw: p.yaw, wy: 8, t: 0, life: 0.18, r: FLY_R.bomb * 1.8 });
          break;
        }
        case "toolforce":
          this.wobble(e.id, 0.3);
          break;
        case "rebound":
          this.droplets(e.x, e.z, 26, 3.4, 5.5, 0.7, 0.1);
          this.ring(e.x, e.z, 1);
          break;
        case "sinkprop":
          this.ghosts.push({ kind: e.kind, x: e.x, y: 0.05, z: e.z, vx: e.vx * 0.35, vy: -2.6, vz: e.vz * 0.35, yaw: e.yaw, wy: e.wy * 0.4, t: 0, life: 1.5, r: FLY_R[e.kind as ObjKind] });
          break;
        case "vanish": {
          const p = this.poses.get(e.id);
          if (p) this.ghosts.push({ kind: e.kind, x: p.x, y: 0, z: p.z, vx: 0, vy: -1.6, vz: 0, yaw: p.yaw, wy: 1.2, t: 0, life: 0.9, r: p.r });
          this.droplets(e.x, e.z, 6, 1, 2.2, 0.2, 0.06);
          this.ring(e.x, e.z, 0.4);
          break;
        }
        case "hop": case "jump":
          if (e.e === "hop") this.wobble(e.id, 0.25);
          break;
        case "squeeze":
          this.droplets(e.x, e.z, 28, 2.6, 4.2, 0.5, 0.09);
          this.ring(e.x, e.z, 0.9);
          this.wobble(e.id, 0.35);
          break;
        case "dry":
          this.pop(e.x, e.z - 0.5, w.lv ? (lang === "vi" ? "chưa đầy" : "not full") : "", "#cfe8ee", 15, 0.9, 20);
          break;
        case "anchor":
          this.flashes.push({ x: e.x, z: e.z, t: 0, life: 0.6, color: e.on ? "#ffd34d" : "#bfe9f2", r: 0.9, kind: "ring" });
          this.pop(e.x, e.z - 0.5, e.on ? "⚓" : "〰", "#fff", 22, 0.9, 24);
          break;
        case "prime":
          this.flashes.push({ x: e.x, z: e.z, t: 0, life: 0.3, color: "#ff9a4d", r: 0.8, kind: "ring" });
          break;
        case "badtap":
          this.flashes.push({ x: e.x, z: e.z, t: 0, life: 0.45, color: "#ff6070", r: 0.5, kind: "cross" });
          break;
        case "drift":
          this.pop(Math.max(-HX + 2, Math.min(HX - 2, e.x)), e.z, lang === "vi" ? "trôi mất" : "lost", "#ff9aa4", 18, 1.2, 30);
          break;
        case "buoyhit":
          this.droplets(e.x, e.z, 3, 0.8, 1.6, 0.05, 0.045);
          break;
        case "puff":
          for (let i = 0; i < 7; i++) this.emit({ x: e.x + rnd(-0.2, 0.2), y: e.y + 0.9 + rnd(-0.15, 0.2), z: e.z + rnd(-0.2, 0.2), vx: e.dx * rnd(1, 2.4) + rnd(-0.3, 0.3), vz: e.dz * rnd(1, 2.4) + rnd(-0.3, 0.3), vy: rnd(-0.2, 0.3), size: rnd(0.4, 0.8), life: rnd(0.35, 0.6), kind: 3, col: [1, 1, 1, 0.3], g: 0, drag: 3 });
          break;
        case "catch":
          if (e.inside) this.pop(e.x, e.z - 0.4, lang === "vi" ? "bắt được!" : "caught!", "#c8fff0", 17, 1.1, 30);
          else this.pop(Math.max(-HX + 2, Math.min(HX - 2, e.x)), e.z, lang === "vi" ? "trôi xa" : "drifted", "#ffb0b8", 15, 1.1, 24);
          break;
        case "terrainhit":
        case "wood_knock":
          this.droplets(e.x, e.z, 4, 0.9, 1.7, 0.1, 0.05);
          break;
        case "reed_brush":
          for (let i = 0; i < 4; i++) this.emit({ x: e.x + rnd(-0.2, 0.2), y: 0.22, z: e.z + rnd(-0.2, 0.2), vx: rnd(-0.7, 0.7), vz: rnd(-0.7, 0.7), vy: rnd(0.4, 1.2), size: rnd(0.05, 0.09), life: 0.55, kind: 4, col: [0.55, 0.82, 0.42, 0.85], g: 4.5, drag: 2.8 });
          break;
        case "sail_trim":
          this.flashes.push({ x: e.x, z: e.z, t: 0, life: 0.45, color: "#aefaf2", r: 0.95, kind: "ring" });
          this.wobble(e.id, 0.18);
          break;
        case "sail_luff":
          for (let i = 0; i < 4; i++) this.emit({ x: e.x + rnd(-0.2, 0.2), y: 0.75, z: e.z + rnd(-0.2, 0.2), vx: rnd(-0.8, 0.8), vz: rnd(-0.8, 0.8), vy: rnd(0.2, 0.6), size: rnd(0.28, 0.52), life: 0.42, kind: 3, col: [1, 0.92, 0.86, 0.28], g: 0, drag: 3 });
          break;
        case "vane_set":
          this.flashes.push({ x: e.x, z: e.z, t: 0, life: 0.5, color: "#7dffe0", r: 1.25, kind: "ring" });
          this.wobble(e.id, 0.16);
          break;
        case "drogue_lock":
          this.flashes.push({ x: e.x, z: e.z, t: 0, life: 0.55, color: "#ffbd6b", r: 0.88, kind: "ring" });
          this.ring(e.x, e.z, 0.42);
          break;
        case "drogue_release":
          this.flashes.push({ x: e.x, z: e.z, t: 0, life: 0.5, color: "#7dffe0", r: 1.1, kind: "ring" });
          this.droplets(e.x, e.z, 10, 1.4, 2.8, 0.2, 0.065);
          this.pop(e.x, e.z - 0.45, lang === "vi" ? "thả neo!" : "cast off!", "#c8fff0", 15, 0.95, 24);
          break;
        case "finale_exhale":
          this.flashes.push({ x: 0, z: 0, t: 0, life: 1.9, color: "#d8fff8", r: 5.5, kind: "ring" });
          break;
        case "spawn":
          this.flashes.push({ x: e.x, z: e.z, t: 0, life: 0.5, color: COLORS[e.color].hex, r: 0.8, kind: "ring" });
          break;
        case "ring":
          this.droplets(e.x, e.z, 2, 0.8, 1.3, 0.05, 0.05);
          break;
      }
    }
  }

  private updateFx(dt: number, w: World) {
    // particles
    for (const p of this.parts) {
      p.t += dt;
      p.vy -= p.g * dt;
      const d = Math.exp(-p.drag * dt * (p.kind === 3 ? 1 : 0.25));
      p.vx *= d; p.vz *= d;
      if (p.kind === 3 || p.kind === 2) p.vy *= Math.exp(-p.drag * dt * 0.5);
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.kind === 0 && p.y < 0 && p.vy < 0) {
        if (p.ring && Math.random() < 0.5) this.ring(p.x, p.z, 0.2 + p.size * 2);
        p.t = p.life + 1;
      }
    }
    this.parts = this.parts.filter((p) => p.t < p.life);
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < 1.1);
    for (const g of this.ghosts) {
      g.t += dt;
      g.vy -= (g.y > 0 ? GRAV : -7) * dt * (g.y > 0 ? 1 : -0.6);
      if (g.y <= 0) g.vy *= Math.exp(-1.2 * dt);
      g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.yaw += g.wy * dt;
      if (g.y < -0.1 && g.t < g.life) {
        this.bubbleAcc += dt;
        if (this.bubbleAcc > 0.07) {
          this.bubbleAcc = 0;
          this.emit({ x: g.x + rnd(-0.1, 0.1), y: -0.02, z: g.z + rnd(-0.1, 0.1), vy: rnd(0.4, 0.9), size: rnd(0.04, 0.1), life: 0.7, kind: 2, g: -1, drag: 1, col: [1, 1, 1, 0.7] });
        }
      }
    }
    this.ghosts = this.ghosts.filter((g) => g.t < g.life);
    for (const p of this.popups) p.t += dt;
    this.popups = this.popups.filter((p) => p.t < p.life);
    for (const f of this.flashes) f.t += dt;
    this.flashes = this.flashes.filter((f) => f.t < f.life);
    for (const [id, o] of this.wob) {
      o.t += dt;
      o.ph = o.t * 22;
      if (o.t > 1.1) this.wob.delete(id);
    }
    if (w.wind) {
      this.nature.setView(this.center[0], this.center[1], this.half[0], this.half[1]);
      this.nature.update(dt, this.time);
    }
    this.shake *= Math.exp(-dt * 6);
    this.flashT = Math.max(0, this.flashT - dt);
    // hole whirlpools open up when the level starts
    for (let i = 0; i < this.holeOpen.length; i++) this.holeOpen[i] = Math.min(1, this.holeOpen[i] + dt * 1.1);
    // camera easing
    const k = 1 - Math.exp(-dt * 4.5);
    for (let i = 0; i < 2; i++) {
      this.center[i] += (this.target.c[i] - this.center[i]) * k;
      this.half[i] += (this.target.h[i] - this.half[i]) * k;
    }
    // trails: bodies cut the surface with foam bubbles
    for (const b of w.bodies) {
      if (b.kind === "ball" && !b.sink && Math.random() < 0.05 * Math.hypot(b.vx, b.vz) * dt * 60 * 0.1)
        this.emit({ x: b.x, y: 0, z: b.z, vy: 0.4, size: rnd(0.03, 0.06), life: 0.5, kind: 2, g: -0.5, col: [1, 1, 1, 0.5] });
    }
  }

  // ---------- drawing ----------
  private uploadField(w: World) {
    const slot = this.fieldSlots[this.framesSubmitted % this.fieldSlots.length];
    if (slot.world === w && slot.revision === w.water.revision) return;
    if (slot.world !== w) slot.windRevision = -1;
    slot.world = w; slot.revision = w.water.revision;
    const { h, gx, gz, foam } = w.water;
    const d = this.fieldData;
    if (this.fieldWorld !== w || this.fieldRev !== w.water.revision) {
      this.fieldWorld = w; this.fieldRev = w.water.revision;
      for (let i = 0, j = 0; i < h.length; i++, j += 4) {
        d[j] = h[i]; d[j + 1] = gx[i]; d[j + 2] = gz[i]; d[j + 3] = foam[i];
      }
    }
    const g = this.g;
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, this.fieldTex);
    g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, GRID.nx, GRID.nz, g.RGBA, g.FLOAT, d);
  }

  private uploadWind(w: World) {
    const g = this.g;
    if (!w.wind) return;
    const slot = this.fieldSlots[this.framesSubmitted % this.fieldSlots.length];
    if (slot.windRevision === w.wind.revision) return;
    slot.windRevision = w.wind.revision;
    g.activeTexture(g.TEXTURE2);
    g.bindTexture(g.TEXTURE_2D, this.windTex);
    g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, WN, WZ, g.RGBA, g.FLOAT, w.wind.data);
    g.activeTexture(g.TEXTURE0);
  }

  private drawMesh(m: Mesh, o: {
    pos: number[]; scale: number[]; yaw: number; n?: number[]; color?: number[]; alpha?: number; clip?: boolean | "sub"; mat?: 0 | 1 | 2 | 3; symbol?: number; tier?: number;
    gloss?: number; flash?: number; deep?: number; glow?: number[]; rig?: Float32Array | null;
  }, instances = 0) {
    const g = this.g, mp = instances ? this.bp : this.mp;
    const n = o.n || [0, 1, 0];
    orient(o.yaw, n[0], n[1], n[2], this.mrot);
    g.bindVertexArray(m.vao);
    g.uniformMatrix3fv(this.U(mp, "uM"), false, this.mrot);
    g.uniform3fv(this.U(mp, "uPos"), o.pos);
    g.uniform3fv(this.U(mp, "uScale"), o.scale);
    g.uniform1f(this.U(mp, "uQ"), m.proc ? 1 : m.donor ? 32767 / 16000 : 1);
    g.uniform1i(this.U(mp, "uModel"), m.donor ? 1 : 0);
    g.uniform1i(this.U(mp, "uMat"), o.mat ?? m.mat ?? 0);
    g.uniform3fv(this.U(mp, "uColor"), o.color || [1, 1, 1]);
    g.uniform3fv(this.U(mp, "uGlow"), o.glow || [0, 0, 0]);
    g.uniform1f(this.U(mp, "uGloss"), o.gloss ?? 0.7);
    g.uniform1f(this.U(mp, "uAlpha"), o.alpha ?? 1);
    g.uniform1f(this.U(mp, "uFlash"), o.flash ?? 0);
    g.uniform1f(this.U(mp, "uDeep"), o.deep ?? 0);
    g.uniform1f(this.U(mp, "uTier"), o.tier ?? 1);
    g.uniform1i(this.U(mp, "uSymbol"), o.symbol ?? -1);
    g.uniform1i(this.U(mp, "uClip"), o.clip === "sub" ? 2 : o.clip === false ? 0 : 1);
    const rigged = !!o.rig;
    g.uniform1i(this.U(mp, "uRigged"), rigged ? 1 : 0);
    if (rigged) g.uniformMatrix4fv(this.U(mp, "uRig[0]"), false, o.rig!);
    if (instances) g.drawElementsInstanced(g.TRIANGLES, m.n, m.long ? g.UNSIGNED_INT : g.UNSIGNED_SHORT, 0, instances);
    else g.drawElements(g.TRIANGLES, m.n, m.long ? g.UNSIGNED_INT : g.UNSIGNED_SHORT, 0);
  }

  private drawFoliageBatch(count: number, sub: boolean) {
    if (!count) return;
    const g = this.g, mp = this.mp;
    this.mrot.set([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    g.bindVertexArray(this.folVAO);
    g.uniformMatrix3fv(this.U(mp, "uM"), false, this.mrot);
    g.uniform3fv(this.U(mp, "uPos"), [0, 0, 0]);
    g.uniform3fv(this.U(mp, "uScale"), [1, 1, 1]);
    g.uniform1f(this.U(mp, "uQ"), 1);
    g.uniform1i(this.U(mp, "uModel"), 1);
    g.uniform1i(this.U(mp, "uMat"), 1);
    g.uniform3fv(this.U(mp, "uColor"), [1, 1, 1]);
    g.uniform3fv(this.U(mp, "uGlow"), [0, 0, 0]);
    g.uniform1f(this.U(mp, "uAlpha"), 1);
    g.uniform1f(this.U(mp, "uFlash"), 0);
    g.uniform1f(this.U(mp, "uDeep"), 0);
    g.uniform1i(this.U(mp, "uSymbol"), -1);
    g.uniform1i(this.U(mp, "uClip"), sub ? 2 : 1);
    g.uniform1i(this.U(mp, "uRigged"), 0);
    g.drawArrays(g.TRIANGLES, 0, count);
  }

  private drawSailComposite(
    x: number, y: number, z: number, sc: number, yaw: number,
    boom: number, heel: number, drive: number, luff: number, windYaw: number,
    clip: boolean | "sub", now = 0, baseN: [number, number, number] = [0, 1, 0], alpha = 1, deep = 0,
  ) {
    const hull = this.procMesh("sail_hull");
    const rig = this.procMesh("sail_rig");
    const pen = this.procMesh("sail_pennant");
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const nx = baseN[0] + rx * heel;
    const nz = baseN[2] + rz * heel;
    if (hull) this.drawMesh(hull, { pos: [x, y, z], scale: [sc, sc, sc], yaw, n: [nx, baseN[1], nz], clip, mat: 0, alpha, deep });
    if (clip === "sub") return;
    const flutter = luff > 0.04 ? Math.sin(now * 24 + x * 3) * 0.24 * luff : Math.sin(now * 4.5 + z) * 0.03 * (1 - drive * 0.6);
    const bAng = boom + flutter;
    const mx = x + fx * 0.14 * sc + nx * 0.01;
    const mz = z + fz * 0.14 * sc + nz * 0.01;
    const side = bAng >= 0 ? 1 : -1;
    const billow = side * (0.34 + 0.88 * drive) * (1 - luff * 0.45);
    if (rig) this.drawMesh(rig, { pos: [mx, y, mz], scale: [sc * billow, sc, sc], yaw: yaw + bAng, n: [nx, baseN[1], nz], clip, mat: 3, alpha, deep });
    if (pen) {
      const nLen = Math.hypot(nx, baseN[1], nz) || 1;
      const topY = y + (baseN[1] / nLen) * 2.26 * sc;
      const topX = mx + (nx / nLen) * 2.26 * sc;
      const topZ = mz + (nz / nLen) * 2.26 * sc;
      this.drawMesh(pen, { pos: [topX, topY, topZ], scale: [sc, sc, sc], yaw: windYaw + Math.sin(now * 14) * 0.09, clip: false, mat: 3, alpha, deep });
    }
  }

  private drawVaneComposite(
    x: number, y: number, z: number, sc: number, yaw: number,
    n: [number, number, number], flex: number, clip: boolean | "sub", alpha = 1, deep = 0,
  ) {
    const frame = this.procMesh("vane_frame");
    const screen = this.procMesh("vane_screen");
    if (frame) this.drawMesh(frame, { pos: [x, y, z], scale: [sc, sc, sc], yaw, n, clip, mat: 0, alpha, deep });
    if (clip === "sub") return;
    const sz = Math.sign(flex || 1) * (0.35 + Math.abs(flex) * 0.95);
    if (screen) this.drawMesh(screen, { pos: [x, y, z], scale: [sc, sc, sc * sz], yaw, n, clip, mat: 3, alpha, deep });
  }

  private drawEnvironment(_w: World, _now: number, sub: boolean, folCount: number) {
    // The other variant's shrub and aeroelastic Typha clusters are retained.
    // Stones, pads, flowers, driftwood and detached leaves use the (1) flora pass.
    if (!sub) for (const rock of this.nature.rocks) if (rock.kind === "isle") {
      const shrub = this.procMesh("shrub");
      if (shrub) this.drawMesh(shrub, {
        pos: [rock.x-rock.r*.2,rock.r*.34,rock.z-rock.r*.14],
        scale: [rock.r*.96,rock.r*.96,rock.r*.96],yaw:rock.yaw*.7,
        n:[rock.shrubSwayX,1,rock.shrubSwayZ],clip:false,mat:1,
      });
    }
    this.drawFoliageBatch(folCount,sub);
  }

  private rigFor(kind: string, m: Mesh, t: number, b?: Body | null, air = 0): Float32Array | null {
    if (!m.rig.length) return null;
    const mats: M4[] = [];
    const out = this.rigBuf;
    for (let i = 0; i < 9; i++) mats[i] = ident4();
    const byRole: Record<string, { id: number; pivot: number[]; parent: number }> = {};
    for (const r of m.rig) byRole[r.role] = r;
    const set = (role: string, axis: 0 | 1 | 2, ang: number) => {
      const r = byRole[role];
      if (!r) return;
      const local = pivotRot(r.pivot, axis, ang);
      mats[r.id] = r.parent ? mul4(mats[r.parent], local) : local;
    };
    if (kind === "fish") {
      const sp = b ? Math.hypot(b.vx, b.vz) : 1;
      const ph = t * (9 + sp * 2.2);
      set("tail", 1, Math.sin(ph) * 0.55);
      set("fin-left", 2, 0.35 + Math.sin(ph * 0.5) * 0.3);
      set("fin-right", 2, -0.35 - Math.sin(ph * 0.5) * 0.3);
    } else if (kind === "frog") {
      const crouch = b && !b.air ? clamp(1 - Math.abs(b.st) * 2.5, 0, 1) * 0.5 : 0;
      const a = air; // 0..1 mid-hop extension
      const th = -0.15 + crouch * 0.5 - a * 1.1;
      set("thigh-left", 0, th); set("thigh-right", 0, th);
      set("shin-left", 0, -th * 1.3 - a * 0.4); set("shin-right", 0, -th * 1.3 - a * 0.4);
      set("front-left", 0, a * 0.9 - crouch * 0.3); set("front-right", 0, a * 0.9 - crouch * 0.3);
    }
    for (let i = 0; i < 9; i++) out.set(mats[i], i * 16);
    return out;
  }

  private fieldAt(w: World, x: number, z: number) {
    return w.water.surface(x, z);
  }

  render(w: World, dt: number, ui: FrameUI, now: number) {
    if (this.lost || this.recoveryError || this.g.isContextLost()) return;
    if (this.recovering && !this.bedReady) return;
    this.time = now;
    const evs = w.events;
    w.events = [];
    this.consume(evs, w);
    this.updateFx(Math.min(dt, 0.05), w);
    // Poll before resize/upload/draw. All simulated events above are consumed
    // even on a deferred presentation frame.
    const breezy = !!w.wind || w.terrain.length > 0;
    if (!this.canSubmit()) return;
    this.resize();
    this.fit(w, ui.insets, ui.mode);
    const g = this.g;
    const slot = this.fieldSlots[this.framesSubmitted % this.fieldSlots.length];
    this.fieldTex = slot.field; this.windTex = slot.wind;
    const foliage = this.foliageSlots[this.framesSubmitted % this.foliageSlots.length];
    this.folVAO = foliage.vao; this.folBuf = foliage.buffer;
    this.uploadField(w);
    this.uploadWind(w);
    const cam = [this.center[0] + (Math.random() - 0.5) * this.shake * 0.5, this.center[1] + (Math.random() - 0.5) * this.shake * 0.5];

    // ----- water pass -----
    g.disable(g.BLEND);
    g.enable(g.DEPTH_TEST);
    g.depthFunc(g.LEQUAL);
    g.clearColor(0.03, 0.2, 0.25, 1);
    g.clearDepth(1);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    const wp = breezy ? this.wp : this.wpCalm;
    g.useProgram(wp);
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, this.fieldTex);
    g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, this.bedTex);
    g.uniform1i(this.U(wp, "uField"), 0);
    g.uniform1i(this.U(wp, "uBed"), 1);
    g.uniform2fv(this.U(wp, "uCenter"), cam);
    g.uniform2fv(this.U(wp, "uHalf"), this.half);
    g.uniform1f(this.U(wp, "uTime"), now);
    g.uniform1f(this.U(wp, "uCalm"), 0);
    const zones = w.lv.zone.slice(0, 3);
    const { zf, zr, hf, hc, ho, bf, lift, rf, tf, tb, tl, th, tc, to, tr, tt } = this.waterUniforms;
    zones.forEach((z, i) => { zf.set([z.x, z.z, z.a, z.t === "c" ? z.a : z.b], i * 4); zr.set([z.r, z.t === "c" ? 0 : 1], i * 2); });
    g.uniform1i(this.U(wp, "uZN"), zones.length);
    g.uniform4fv(this.U(wp, "uZones[0]"), zf);
    g.uniform2fv(this.U(wp, "uZR[0]"), zr);
    const hs = w.holes.slice(0, 6);
    hs.forEach((h, i) => { hf.set([h.x, h.z, h.R, 0], i * 4); hc.set(CRGB[h.c], i * 3); ho[i] = 1 - Math.pow(1 - (this.holeOpen[i] ?? 1), 3); });
    // shadow casters: floating bodies, falling objects and the held toy
    let bn = 0;
    const addShadow = (x: number, z: number, r: number, a: number, l: number) => { if (bn < 40) { bf.set([x, z, r, a], bn * 4); lift[bn] = l; bn++; } };
    for (const b of w.bodies) {
      addShadow(b.x, b.z, b.r * (b.kind === "sail" ? 1.15 : 1), b.sink ? 1 - b.sink : 1, Math.max(0, b.y + (b.kind === "frog" && b.air ? b.y : 0)));
      if (b.kind === "vane") {
        const tx = -Math.sin(b.yaw + Math.PI * 0.5), tz = -Math.cos(b.yaw + Math.PI * 0.5);
        addShadow(b.x + tx * 0.86, b.z + tz * 0.86, 0.34, 0.72, 0.15);
        addShadow(b.x - tx * 0.86, b.z - tz * 0.86, 0.34, 0.72, 0.15);
      }
    }
    for (const l of w.logs) {
      const cx = Math.cos(l.angle), cz = Math.sin(l.angle);
      for (const f of [-0.72, 0, 0.72]) addShadow(l.x + cx * l.len * f, l.z + cz * l.len * f, l.r * 1.15, 0.62, 0.06);
    }
    for (const a of w.air) if (a.delay <= 0) {
      addShadow(a.x, a.z, FLY_R[a.kind as ObjKind] ?? a.r, 0.9, a.y);
      if (a.chute > 0) addShadow(a.x + Math.sin(a.sw) * 0.55, a.z + Math.sin(a.swz) * 0.55, a.chute * 0.98, 0.58, a.y + 1.35);
    }
    for (const rk of this.nature.rocks) addShadow(rk.x, rk.z, rk.r * 0.94, 0.68, 0.42);
    for (const t of w.terrain) if (t.kind === "reeds") addShadow(t.x, t.z, t.r * 0.82, 0.25, 0.3);
    if (ui.held) addShadow(ui.held.x, ui.held.z, FLY_R[ui.held.kind] * ui.held.scale, 0.9, ui.held.y);
    for (const pad of this.nature.pads) addShadow(pad.hx, pad.hz, pad.r * 0.94, 0.42, 0.06);
    this.rings.forEach((r, i) => rf.set([r.x, r.z, r.t, r.s], i * 4));
    const ts = w.terrain.slice(0, 8);
    if (breezy) {
      g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, this.windTex);
      g.uniform1i(this.U(wp, "uWind"), 2);
      g.uniform1f(this.U(wp, "uWindOn"), w.wind ? 1 : 0);
      ts.forEach((t, i) => tf.set([t.x, t.z, t.r, t.kind === "rock" ? 1 : t.kind === "reeds" ? 2 : 3], i * 4));
    }
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, this.fieldTex);
    g.bindVertexArray(this.quad);
    // Keep the original full-resolution shader, but bin its local effects.
    // A fullscreen loop over every caster/drain used to run at every pixel,
    // including all the empty water outside the pond on wide displays.
    const tiles = waterTiles(this.canvas.width, this.canvas.height, cam, this.half,
      bf, lift, bn, hf, ho, hs.length, rf, this.rings.length, tf, breezy ? ts.length : 0);
    g.enable(g.SCISSOR_TEST);
    for (const tile of tiles) {
      tile.bodies.forEach((i, j) => { tb.set(bf.subarray(i * 4, i * 4 + 4), j * 4); tl[j] = lift[i]; });
      tile.holes.forEach((i, j) => { th.set(hf.subarray(i * 4, i * 4 + 4), j * 4); tc.set(hc.subarray(i * 3, i * 3 + 3), j * 3); to[j] = ho[i]; });
      tile.rings.forEach((i, j) => tr.set(rf.subarray(i * 4, i * 4 + 4), j * 4));
      tile.terrain.forEach((i, j) => tt.set(tf.subarray(i * 4, i * 4 + 4), j * 4));
      g.uniform1i(this.U(wp, "uBN"), tile.bodies.length);
      g.uniform4fv(this.U(wp, "uBodies[0]"), tb); g.uniform1fv(this.U(wp, "uLift[0]"), tl);
      g.uniform1i(this.U(wp, "uHN"), tile.holes.length);
      g.uniform4fv(this.U(wp, "uHoles[0]"), th); g.uniform3fv(this.U(wp, "uHC[0]"), tc); g.uniform1fv(this.U(wp, "uHoleOpen[0]"), to);
      g.uniform1i(this.U(wp, "uRN"), tile.rings.length); g.uniform4fv(this.U(wp, "uRings[0]"), tr);
      if (breezy) { g.uniform1i(this.U(wp, "uTN"), tile.terrain.length); g.uniform4fv(this.U(wp, "uTer[0]"), tt); }
      g.scissor(tile.x, tile.y, tile.w, tile.h);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    }
    g.disable(g.SCISSOR_TEST);

    // ----- mesh pass -----
    g.useProgram(this.mp);
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, this.fieldTex);
    g.uniform1i(this.U(this.mp, "uField"), 0);
    g.uniform2fv(this.U(this.mp, "uCenter"), cam);
    g.uniform2fv(this.U(this.mp, "uHalf"), this.half);
    g.uniform1f(this.U(this.mp, "uTime"), now);
    g.blendFuncSeparate(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.ONE, g.ONE_MINUS_SRC_ALPHA);
    // Upload dynamic aeroelastic 3D foliage batch once when Breeze environment is active
    let folCount = 0;
    const hasSubToys = w.bodies.some((b) => b.kind === "sail" || b.kind === "vane" || b.kind === "drogue");
    if (breezy) {
      folCount = this.nature.packFoliage(this.folData);
      if (folCount > 0) {
        g.bindBuffer(g.ARRAY_BUFFER, this.folBuf);
        g.bufferSubData(g.ARRAY_BUFFER, 0, this.folData, 0, folCount * 10);
      }
    }
    // Pass 2A: Submerged underwater portions (Beer-Lambert cyan-teal attenuation + caustic shimmer)
    if (breezy || hasSubToys) {
      g.enable(g.BLEND);
      g.depthMask(false);
      if (breezy) this.drawEnvironment(w, now, true, folCount);
      for (const b of w.bodies) {
        if (b.dead || b.sink) continue;
        const s = this.fieldAt(w, b.x, b.z);
        const wy = s.h * 1.15 + b.y;
        if (b.kind === "sail") {
          this.drawSailComposite(b.x, wy, b.z, b.r * 1.25, b.yaw, b.boom, b.heel, b.drive, b.luff, 0, "sub", now);
        } else if (b.kind === "vane") {
          this.drawVaneComposite(b.x, wy, b.z, 1.0, b.yaw, [-s.gx, 1, -s.gz], b.drive, "sub");
        } else if (b.kind === "drogue") {
          // Billowing trailing conical maritime sea-anchor parachute clearly visible through refracted pond water!
          const dc = this.procMesh("drogue_chute");
          if (dc) {
            const dx = b.chuteX - b.x, dz = b.chuteZ - b.z;
            const cYaw = Math.atan2(dx, dz);
            const inflate = 0.62 + b.drive * 0.44 + Math.sin(now * 3.6 + b.id) * 0.04;
            this.drawMesh(dc, {
              pos: [b.x + dx * 0.28, wy - 0.34, b.z + dz * 0.28],
              scale: [0.68 * inflate, 0.56 * inflate, 0.72 + b.drive * 0.16],
              yaw: cYaw,
              clip: "sub",
              mat: 3,
              alpha: 0.92,
            });
          }
          const df = this.procMesh("drogue_float");
          if (df) this.drawMesh(df, { pos: [b.x, wy, b.z], scale: [b.r * 0.96, b.r * 0.96, b.r * 0.96], yaw: b.yaw, clip: "sub", mat: 0 });
        }
      }
      g.depthMask(true);
      g.disable(g.BLEND);
    }
    // Pass 2B: Emergent opaque 3D landscape (depth-tested with buoys, balls & toys!)
    if (breezy) this.drawEnvironment(w, now, false, folCount);
    // buoys
    // All buoys share the original sphere, material and shading. Stream the
    // exact CPU orientation matrices once instead of ~20 uniforms per buoy.
    if (this.buoyData.length !== w.buoys.length * 15) this.buoyData = new Float32Array(w.buoys.length * 15);
    for (let i = 0; i < w.buoys.length; i++) {
      const p = w.buoys[i];
      const s = this.fieldAt(w, p.x, p.z);
      const red = i % 2 === 0;
      const off = i * 15;
      orient(0, -s.gx * 1.5, 1, -s.gz * 1.5, this.mrot);
      this.buoyData.set(this.mrot, off);
      this.buoyData.set([p.x, s.h * 1.1 + 0.02, p.z], off + 9);
      this.buoyData.set(red ? [1, .42, .34] : [.97, .97, .95], off + 12);
    }
    if (w.buoys.length) {
      g.useProgram(this.bp);
      g.uniform1i(this.U(this.bp, "uField"), 0);
      g.uniform2fv(this.U(this.bp, "uCenter"), cam); g.uniform2fv(this.U(this.bp, "uHalf"), this.half);
      g.bindBuffer(g.ARRAY_BUFFER, this.buoyBuf);
      g.bufferData(g.ARRAY_BUFFER, this.buoyData, g.STREAM_DRAW);
      this.drawMesh(this.sphere, { pos: [0, 0, 0], scale: [.17, .17, .17], yaw: 0, gloss: .8 }, w.buoys.length);
      g.useProgram(this.mp);
    }
    // bodies
    const seen = new Set<number>();
    for (const b of w.bodies) {
      seen.add(b.id);
      this.drawBody(w, b, now);
    }
    // in-flight objects (plus true 3D 10-gore scalloped silk parachute canopies!)
    for (const a of w.air) {
      if (a.delay > 0) continue;
      const k = 1 + 0.0 * a.t;
      this.drawFlying(a.kind, a.x, a.y, a.z, a.yaw, a.vx * 0.05, a.vz * 0.05, k, a.kind === "ball" ? { color: a.color, tier: a.tier, r: a.r } : null, now);
      if (a.chute > 0) {
        const cm = this.procMesh(`chute_${(a.id * 7) % 4}`);
        if (cm) {
          const open = clamp((a.t - 0.06) / 0.65, 0.12, 1);
          const bloom = open + Math.sin(open * Math.PI) * 0.14;
          const breath = 1 + Math.sin(now * 4.2 + a.id) * 0.025;
          const rad = a.chute * bloom * breath;
          const sy = a.chute * (0.62 + 0.44 * open) * (1 - (bloom - open) * 0.25);
          this.drawMesh(cm, {
            pos: [a.x, a.y + 0.26, a.z],
            scale: [rad, sy, rad],
            yaw: a.yaw * 0.35,
            n: [Math.sin(a.sw) * 0.58, 1, Math.sin(a.swz) * 0.58],
            clip: false,
            mat: 3,
          });
        }
      }
    }
    if (ui.held) {
      const hh = ui.held;
      this.drawFlying(hh.kind, hh.x, hh.y, hh.z, hh.yaw, hh.tx, hh.tz, hh.scale, null, now);
    }
    if (breezy) {
      if (!this.flora) this.flora = new FloraPass(g, this.compile(vertFlora, fragFlora));
      this.flora.begin();
      emitScenery(this.flora, this.nature, w, now,
        { cx:this.center[0],cz:this.center[1],hx:this.half[0],hz:this.half[1] });
      this.flora.flush(cam,this.half,now,this.fieldTex,this.floraPalette,1,this.framesSubmitted % this.fieldSlots.length);
      g.useProgram(this.mp);
    }
    // ghosts (sinking props): blended, tinted by depth
    g.enable(g.BLEND);
    for (const gh of this.ghosts) {
      const depth = clamp(-gh.y / 1.4, 0, 1);
      const a = clamp(1 - gh.t / gh.life, 0, 1) * (1 - depth * 0.45);
      if (gh.kind === "sail") {
        this.drawSailComposite(gh.x, gh.y, gh.z, gh.r * 1.15, gh.yaw, 0.3, 0.2, 0.2, 0, gh.yaw, gh.y > 0.05, now, [0, 1, 0], a, depth);
        continue;
      }
      if (gh.kind === "vane") {
        this.drawVaneComposite(gh.x, gh.y, gh.z, 0.95, gh.yaw, [0, 1, 0], 0.2, gh.y > 0.05, a, depth);
        continue;
      }
      if (gh.kind === "drogue") {
        const df = this.procMesh("drogue_float");
        if (df) this.drawMesh(df, { pos: [gh.x, gh.y, gh.z], scale: [gh.r, gh.r, gh.r], yaw: gh.yaw, alpha: a, clip: gh.y > 0.05, deep: depth, mat: 0 });
        continue;
      }
      const m = gh.sphere ? this.sphere : this.mesh(gh.kind);
      if (!m) continue;
      const rig = m.rig.length ? this.rigFor(gh.kind, m, now, null, 0) : null;
      this.drawMesh(m, { pos: [gh.x, gh.y + (m.donor ? -DRAFT[gh.kind] * gh.r : 0), gh.z], scale: [gh.r, gh.r, gh.r], yaw: gh.yaw, color: [1, 1, 1], alpha: a, clip: gh.y > 0.05, deep: depth, rig });
    }
    g.disable(g.BLEND);

    // ----- particles -----
    this.drawParticles(w, now);
    this.frameQueue.afterSubmit(g);
    this.framesSubmitted++;
    this.drawOverlay(w, ui, now);
    if (this.recovering && this.bedReady && !g.isContextLost()) {
      this.recovering = false;
      this.recoveryNotice(false);
    }
    // poses cache for ghost spawning
    // The cache is only needed for live bodies and their immediate departure
    // events (consumed before this pass). Do not retain dead bodies indefinitely.
    for (const id of this.poses.keys()) if (!seen.has(id)) this.poses.delete(id);
    for (const b of w.bodies) this.poses.set(b.id, { kind: b.kind, x: b.x, z: b.z, y: b.y, yaw: b.yaw, r: b.r, color: b.color, tier: b.tier });
  }

  private pose(w: World, b: Body) {
    const s = this.fieldAt(w, b.x, b.z);
    const lean = 0.05;
    let nx = -s.gx * 1.1 - b.vx * lean, nz = -s.gz * 1.1 - b.vz * lean;
    const wb = this.wob.get(b.id);
    let sx = 1, sy = 1, sz = 1;
    if (wb) {
      const e = Math.exp(-wb.t * 5.2) * wb.a * Math.cos(wb.ph);
      sx = 1 + e; sz = 1 + e; sy = 1 - e * 1.5;
      nx += Math.sin(wb.ph * 0.8) * e * 0.6; nz += Math.cos(wb.ph * 0.8) * e * 0.6;
    }
    // birth pop (spawned balls / merged ball)
    if (b.age < 0.5) {
      const k = Math.exp(-b.age * 7) * Math.sin(b.age * 24 + 0.6) * 0.16;
      sx *= 1 + k; sz *= 1 + k; sy *= 1 - k * 1.2;
    }
    return { h: s.h * 1.15, nx, nz, sx, sy, sz };
  }

  private drawBody(w: World, b: Body, now: number) {
    const p = this.pose(w, b);
    if (b.kind === "ball") {
      const s = b.sink > 0 ? clamp(b.sink, 0, 1) : 0;
      const c = CRGB[b.color].slice();
      const k = 1 - s * 0.75;
      const flash = b.hurt > 0 ? clamp(b.hurt / 0.35, 0, 1) * 0.55 : 0;
      this.drawMesh(this.sphere, {
        pos: [b.x, p.h + b.y + b.r * 0.1 - s * 1.1 * b.r, b.z], scale: [b.r * p.sx * k, b.r * p.sy * k, b.r * p.sz * k], yaw: b.yaw, n: [p.nx, 1, p.nz],
        color: c, symbol: b.color, tier: b.tier, gloss: 0.85, flash, deep: s * 0.6,
      });
      return;
    }
    if (b.kind === "sail") {
      const u = w.wind ? w.wind.at(b.x, b.z) : { x: 0, z: 1 };
      const windYaw = Math.hypot(u.x, u.z) > 0.15 ? Math.atan2(u.x, u.z) : b.yaw;
      const fadeSc = b.life < 1.2 ? 0.55 + 0.45 * clamp(b.life / 1.2, 0, 1) : 1;
      this.drawSailComposite(b.x, p.h + b.y, b.z, b.r * 1.25 * fadeSc * p.sx, b.yaw, b.boom, b.heel, b.drive, b.luff, windYaw, true, now, [p.nx * 0.75, 1, p.nz * 0.75]);
      this.sprayWake(b, now);
      return;
    }
    if (b.kind === "vane") {
      const fadeSc = b.life < 1.2 ? 0.55 + 0.45 * clamp(b.life / 1.2, 0, 1) : 1;
      this.drawVaneComposite(b.x, p.h + b.y, b.z, fadeSc * p.sx, b.yaw, [p.nx * 0.65 + b.hx * b.drive * 0.14, 1, p.nz * 0.65 + b.hz * b.drive * 0.14], b.drive, true);
      return;
    }
    if (b.kind === "drogue") {
      const df = this.procMesh("drogue_float");
      if (!df) return;
      const fadeSc = b.life < 0.8 ? 0.45 + 0.55 * clamp(b.life / 0.8, 0, 1) : 1;
      const tilt = b.drive * 0.48;
      const tx = Math.sin(b.yaw) * tilt, tz = Math.cos(b.yaw) * tilt;
      this.drawMesh(df, {
        pos: [b.x, p.h + b.y + 0.05 - b.drive * 0.08, b.z],
        scale: [b.r * 0.96 * fadeSc * p.sx, b.r * 0.96 * fadeSc * p.sy, b.r * 0.96 * fadeSc * p.sz],
        yaw: b.yaw,
        n: [p.nx + tx, 1, p.nz + tz],
        mat: 0,
      });
      return;
    }
    const m = this.mesh(b.kind);
    if (!m) return;
    const r = b.r;
    let ox = 0, oy = 0, glow: number[] | undefined, flash = 0, sc = 1;
    const sp = Math.hypot(b.vx, b.vz);
    let yaw = b.yaw;
    let nx = p.nx, nz = p.nz;
    if (b.kind === "bomb") {
      const f = Math.max(0, b.fuse);
      const pulse = 0.5 + 0.5 * Math.sin(now * (6 + (2 - f) * 12));
      glow = [pulse * (1 - f / 2) * 0.35, pulse * (1 - f / 2) * 0.06, 0];
      sc = 1 + (1 - f / 2) * 0.09 * (0.5 + pulse);
      if (f < 0.3) sc += (0.3 - f) * 0.8;
    }
    if (b.kind === "duck") {
      yaw += Math.sin(now * 1.6 + b.id) * 0.1 + (b.anchored ? 0 : Math.sin(now * 3 + b.id) * 0.06);
      nz += Math.sin(now * 2.1 + b.id) * 0.04;
    }
    if (b.kind === "sponge") {
      sc = 1 + b.stored * 0.1;
      glow = [0.0, b.stored * 0.1, b.stored * 0.12];
    }
    if (b.kind === "fish") {
      yaw = b.yaw + Math.sin(now * (8 + sp * 2)) * 0.08;
      nx += Math.sin(now * 5) * 0.03;
    }
    let air = 0;
    if (b.kind === "frog") {
      if (b.air) {
        air = Math.sin(Math.min(1, b.st / 0.5) * Math.PI);
        nx += b.hx * 0.35 * (air - 0.3);
        nz += b.hz * 0.35 * (air - 0.3);
      }
      oy = b.air ? b.y : 0;
    }
    const rig = this.rigFor(b.kind, m, now, b, air);
    const dr = DRAFT[b.kind] * r;
    // bow wave tilt: the toy leans back when accelerating
    ox = 0;
    this.drawMesh(m, {
      pos: [b.x + ox, p.h + b.y + oy - dr, b.z], scale: [r * p.sx * sc, r * p.sy * sc, r * p.sz * sc], yaw, n: [nx, 1, nz], glow, flash, rig, gloss: 0.7,
    });
    if (b.kind === "frog" || b.kind === "fish") this.sprayWake(b, now);
  }

  private sprayWake(b: Body, now: number) {
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 1.2 && Math.random() < 0.18)
      this.emit({ x: b.x - (b.vx / sp) * b.r, y: 0.02, z: b.z - (b.vz / sp) * b.r, vx: rnd(-0.3, 0.3), vz: rnd(-0.3, 0.3), vy: rnd(0.8, 1.6), size: rnd(0.04, 0.07), life: 0.7, ring: false });
    void now;
  }

  private drawFlying(kind: string, x: number, y: number, z: number, yaw: number, lx: number, lz: number, scale: number, ball: { color: number; tier: number; r: number } | null, now: number) {
    const near = clamp(1 - y / 5, 0, 1);
    if (ball) {
      this.drawMesh(this.sphere, { pos: [x, y + ball.r * 0.1, z], scale: [ball.r, ball.r, ball.r], yaw, n: [lx, 1, lz], color: CRGB[ball.color], symbol: ball.color, tier: ball.tier, gloss: 0.85, clip: false });
      return;
    }
    if (kind === "sail") {
      this.drawSailComposite(x, y, z, FLY_R.sail * scale * 1.15, yaw, 0.36, 0.08, 0.65, 0, yaw + 0.8, false, now, [lx, 1, lz]);
      return;
    }
    if (kind === "vane") {
      this.drawVaneComposite(x, y, z, 0.92 * scale, yaw, [lx, 1, lz], 0.32, false);
      return;
    }
    if (kind === "drogue") {
      const dc = this.procMesh("drogue_chute");
      if (dc) this.drawMesh(dc, { pos: [x, y - 0.25 * scale, z], scale: [0.46 * scale, 0.46 * scale, 0.46 * scale], yaw, n: [lx, 1, lz + 0.35], clip: false, mat: 3 });
      const df = this.procMesh("drogue_float");
      if (df) this.drawMesh(df, { pos: [x, y + 0.05, z], scale: [FLY_R.drogue * scale, FLY_R.drogue * scale, FLY_R.drogue * scale], yaw, n: [lx, 1, lz], clip: false, mat: 0 });
      return;
    }
    const m = this.mesh(kind);
    if (!m) return;
    const r = FLY_R[kind as ObjKind] * scale;
    let air = 0;
    if (kind === "frog") air = 0.9;
    const rig = this.rigFor(kind, m, now, null, air);
    const bomb = kind === "bomb" ? [0.05 + 0.05 * Math.sin(now * 9), 0, 0] : undefined;
    this.drawMesh(m, { pos: [x, y - DRAFT[kind] * r * (0.2 + near * 0.0), z], scale: [r, r, r], yaw, n: [lx, 1, lz], rig, clip: false, glow: bomb, gloss: 0.75 });
  }

  private drawParticles(w: World, now: number) {
    void w; void now;
    const g = this.g;
    const n = Math.min(this.parts.length, 2600);
    if (!n) return;
    const d = this.partData;
    for (let i = 0; i < n; i++) {
      const p = this.parts[i], o = i * 10;
      const life = p.t / p.life;
      const fade = p.kind === 3 ? Math.sin(Math.min(1, life) * Math.PI) : p.kind === 0 ? 1 - Math.pow(life, 4) : 1 - life * life;
      d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z;
      d[o + 3] = p.kind === 3 ? p.size * (1 + life * 1.2) : p.size * (p.kind === 1 ? 1 - life * 0.5 : 1); d[o + 4] = 0;
      d[o + 5] = p.col[0]; d[o + 6] = p.col[1]; d[o + 7] = p.col[2]; d[o + 8] = p.col[3] * fade;
      d[o + 9] = p.kind;
    }
    g.useProgram(this.pp);
    g.uniform2fv(this.U(this.pp, "uCenter"), this.center);
    g.uniform2fv(this.U(this.pp, "uHalf"), this.half);
    g.uniform1f(this.U(this.pp, "uPx"), (this.canvas.width / (2 * this.half[0])) * 1.0);
    g.bindVertexArray(this.partVAO);
    g.bindBuffer(g.ARRAY_BUFFER, this.partBuf);
    g.bufferSubData(g.ARRAY_BUFFER, 0, d, 0, n * 10);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    g.depthMask(false);
    g.drawArrays(g.POINTS, 0, n);
    g.depthMask(true);
    g.disable(g.BLEND);
  }

  // ---------- 2D overlay: in-world HUD ----------
  private drawOverlay(w: World, ui: FrameUI, now: number) {
    const c = this.ctx, d = this.dpr;
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    c.lineCap = "round"; c.lineJoin = "round";
    const P = (x: number, z: number, y = 0) => this.project(x, z, y);
    const ppu = this.pxPerUnit;
    const vi = ui.lang === "vi";
    // Subtle underwater mooring leash anchoring dynamic floating cedar driftwood to its riverbed stone
    for (const l of w.logs) {
      const bx = l.x - Math.cos(l.angle) * l.len * 0.72;
      const bz = l.z - Math.sin(l.angle) * l.len * 0.72;
      const a = P(l.mx, l.mz);
      const b = P(bx, bz);
      c.save();
      c.strokeStyle = "rgba(26, 74, 72, 0.34)";
      c.lineWidth = 2;
      c.setLineDash([4, 5]);
      c.beginPath(); c.moveTo(a.x, a.y); c.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + 5, b.x, b.y); c.stroke();
      c.setLineDash([]);
      c.fillStyle = "rgba(18, 62, 64, 0.42)";
      c.beginPath(); c.arc(a.x, a.y, 4.2, 0, 6.283); c.fill();
      c.restore();
    }
    // Braided hemp tether cords linking Drift Anchors to their submerged sea-anchor chutes and hooked balls
    for (const b of w.bodies) {
      if (b.dead || b.kind !== "drogue") continue;
      const s = this.fieldAt(w, b.x, b.z);
      const fp = P(b.x, b.z, s.h * 1.15 + b.y + 0.04);
      const cp = P(b.x + (b.chuteX - b.x) * 0.42, b.z + (b.chuteZ - b.z) * 0.42, -0.22);
      c.save();
      // submerged tow cord descending to sea-anchor cone
      c.strokeStyle = `rgba(175, 240, 232, ${0.38 + b.drive * 0.32})`;
      c.lineWidth = 2;
      c.setLineDash([3, 3]);
      c.beginPath(); c.moveTo(fp.x, fp.y); c.lineTo(cp.x, cp.y); c.stroke();
      c.setLineDash([]);
      // surface braided mooring lines to tethered balls
      for (const id of b.links) {
        const o = w.bodies.find((q) => q.id === id && !q.dead && !q.sink);
        if (!o) continue;
        const os = this.fieldAt(w, o.x, o.z);
        const op = P(o.x, o.z, os.h * 1.15 + o.y + o.r * 0.15);
        const sag = (1 - b.drive) * 9;
        const mx = (fp.x + op.x) * 0.5, my = (fp.y + op.y) * 0.5 + sag;
        c.strokeStyle = "rgba(40, 24, 8, 0.45)";
        c.lineWidth = 4;
        c.beginPath(); c.moveTo(fp.x, fp.y); c.quadraticCurveTo(mx, my + 2, op.x, op.y); c.stroke();
        c.strokeStyle = b.drive > 0.55 ? "#ffda82" : "#f4e1b0";
        c.lineWidth = 2.2;
        c.beginPath(); c.moveTo(fp.x, fp.y); c.quadraticCurveTo(mx, my, op.x, op.y); c.stroke();
        // subtle anchor band around tethered ball
        c.strokeStyle = b.drive > 0.55 ? "rgba(255,212,110,0.85)" : "rgba(140,248,232,0.7)";
        c.lineWidth = 2;
        c.beginPath(); c.arc(op.x, op.y, o.r * ppu * 1.18, 0, 6.283); c.stroke();
      }
      c.restore();
    }
    // hole badges: shape + size tier so the goal is readable at a glance
    for (const h of w.holes) {
      const p = P(h.x, h.z + h.R + 0.05);
      const col = COLORS[h.c].hex;
      const open = this.holeOpen[w.holes.indexOf(h)] ?? 1;
      c.save();
      c.globalAlpha = clamp(open * 1.4 - 0.2, 0, 1);
      c.translate(p.x, p.y + 12);
      c.fillStyle = "rgba(6,32,40,.62)";
      const wdt = 18 + h.t * 9;
      this.rr(c, -wdt / 2, -9, wdt, 18, 9);
      c.fill();
      c.strokeStyle = col; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = "#fff";
      for (let i = 0; i < h.t; i++) {
        c.beginPath(); c.arc((i - (h.t - 1) / 2) * 8, 0, 2.6, 0, 6.283); c.fill();
      }
      c.restore();
    }
    // tool read-outs
    for (const b of w.bodies) {
      if (b.dead || b.kind === "ball") continue;
      const s = this.fieldAt(w, b.x, b.z);
      const p = P(b.x, b.z, s.h * 1.15 + b.y);
      const R = b.r * ppu;
      c.save();
      if (b.kind === "duck") {
        c.strokeStyle = b.anchored ? "rgba(255,214,90,.95)" : "rgba(210,240,248,.5)";
        c.lineWidth = 2;
        c.setLineDash(b.anchored ? [] : [4, 5]);
        c.beginPath(); c.ellipse(p.x, p.y + R * 0.35, R * 1.25, R * 0.9, 0, 0, 6.283); c.stroke();
        if (b.anchored) { c.fillStyle = "rgba(255,214,90,.95)"; c.font = "700 12px 'Fredoka Variable',sans-serif"; c.textAlign = "center"; c.fillText("⚓", p.x, p.y - R * 1.3); }
      } else if (b.kind === "sponge") {
        const ready = b.stored >= TOOL_RULES.sponge.minimum && b.release <= 0;
        c.strokeStyle = ready ? "rgba(140,255,230,.95)" : "rgba(255,255,255,.2)";
        c.lineWidth = 3;
        c.beginPath(); c.arc(p.x, p.y, R * 1.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * b.stored); c.stroke();
        c.strokeStyle = "rgba(255,255,255,.14)"; c.lineWidth = 1; c.setLineDash([3, 6]);
        c.beginPath(); c.arc(p.x, p.y, TOOL_RULES.sponge.radius * ppu, 0, 6.283); c.stroke();
        c.setLineDash([]);
        if (ready) { c.fillStyle = "#c6fff3"; c.font = "600 12px 'Fredoka Variable',sans-serif"; c.textAlign = "center"; c.fillText(vi ? "chạm để vắt" : "tap to squeeze", p.x, p.y - R * 1.9); }
      } else if (b.kind === "bomb") {
        const f = Math.max(0, b.fuse) / TOOL_RULES.bomb.fuse;
        c.strokeStyle = `rgba(255,${120 + 80 * f | 0},80,.9)`; c.lineWidth = 3.5;
        c.beginPath(); c.arc(p.x, p.y, R * 1.6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); c.stroke();
        c.strokeStyle = `rgba(255,150,100,${0.12 + 0.2 * (1 - f)})`; c.lineWidth = 1.5; c.setLineDash([5, 6]);
        c.beginPath(); c.arc(p.x, p.y, TOOL_RULES.bomb.radius * ppu, 0, 6.283); c.stroke();
        c.setLineDash([]);
        c.fillStyle = "#fff"; c.font = "700 13px 'Fredoka Variable',sans-serif"; c.textAlign = "center"; c.fillText(Math.max(0, b.fuse).toFixed(1), p.x, p.y - R * 2);
      } else if (b.kind === "fish") {
        const f = Math.max(0, b.life) / TOOL_RULES.fish.life;
        c.strokeStyle = "rgba(120,220,255,.85)"; c.lineWidth = 3;
        c.beginPath(); c.arc(p.x, p.y, R * 1.7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); c.stroke();
        const tip = P(b.x + b.hx * 1.2, b.z + b.hz * 1.2);
        this.arrow(c, p.x, p.y, tip.x, tip.y, "rgba(150,235,255,.9)");
      } else if (b.kind === "frog") {
        for (let i = 0; i < 3; i++) {
          c.fillStyle = i < 3 - b.hops ? "rgba(160,255,150,.95)" : "rgba(255,255,255,.2)";
          c.beginPath(); c.arc(p.x + (i - 1) * 9, p.y - R * 1.9, 3.2, 0, 6.283); c.fill();
        }
        const tip = P(b.goalX, b.goalZ);
        c.strokeStyle = "rgba(170,255,160,.55)"; c.lineWidth = 2; c.setLineDash([2, 7]);
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(tip.x, tip.y); c.stroke();
        c.setLineDash([]);
        c.beginPath(); c.arc(tip.x, tip.y, 6, 0, 6.283); c.stroke();
      } else if (b.kind === "sail") {
        const f = clamp(b.life / TOOL_RULES.sail.life, 0, 1);
        const col = b.luff > 0.45 ? "rgba(255,135,120,.88)" : b.drive > 0.65 ? "rgba(255,230,122,.92)" : "rgba(130,248,232,.86)";
        c.strokeStyle = col; c.lineWidth = 2.6;
        c.beginPath(); c.arc(p.x, p.y, R * 1.48, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); c.stroke();
        const tip = P(b.x + b.hx * 1.25, b.z + b.hz * 1.25);
        this.arrow(c, p.x, p.y, tip.x, tip.y, col);
        if (b.luff > 0.55) {
          c.fillStyle = "#ffd3cb"; c.font = "600 11px 'Fredoka Variable',sans-serif"; c.textAlign = "center";
          c.fillText(vi ? "ngược gió · chạm lái" : "luffing · tap to tack", p.x, p.y - R * 2.5);
        }
        // Diegetic Point-of-Sail polar ring shown cleanly while steering the sailboat
        if (ui.commandId === b.id && w.wind) {
          const u = w.wind.at(b.x, b.z);
          if (Math.hypot(u.x, u.z) > 0.35) {
            const fromAng = Math.atan2(-u.z, -u.x);
            const pr = R * 2.65;
            for (let s = 0; s < 36; s++) {
              const a0 = fromAng + (s / 36) * Math.PI * 2;
              const a1 = fromAng + ((s + 1) / 36) * Math.PI * 2;
              const mid = Math.atan2(Math.sin((a0 + a1) * 0.5 - fromAng), Math.cos((a0 + a1) * 0.5 - fromAng));
              const eff = sailPolar(mid);
              c.strokeStyle = eff < 0.08 ? "rgba(255,105,110,0.58)" : eff > 1.02 ? "rgba(255,226,115,0.88)" : "rgba(125,255,224,0.68)";
              c.lineWidth = eff > 1.02 ? 5.2 : 3.2;
              c.beginPath();
              c.arc(p.x, p.y, pr, a0 + 0.015, a1 - 0.015);
              c.stroke();
            }
          }
        }
      } else if (b.kind === "vane") {
        const f = clamp(b.life / TOOL_RULES.vane.life, 0, 1);
        c.strokeStyle = "rgba(125,255,224,0.62)"; c.lineWidth = 2.2;
        c.beginPath(); c.arc(p.x, p.y, R * 1.15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); c.stroke();
        if (ui.commandId === b.id) this.drawVanePreview(c, P, w, b.x, b.z, ui.commandPoint ? Math.atan2(ui.commandPoint.z - b.z, ui.commandPoint.x - b.x) : Math.atan2(b.hz, b.hx));
      } else if (b.kind === "drogue") {
        const f = clamp(b.life / TOOL_RULES.drogue.life, 0, 1);
        c.strokeStyle = b.links.length ? "rgba(255,204,102,0.92)" : "rgba(140,248,232,0.72)";
        c.lineWidth = 2.6;
        c.beginPath(); c.arc(p.x, p.y, R * 1.55, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); c.stroke();
        if (!b.links.length) {
          c.strokeStyle = "rgba(155,250,235,0.34)"; c.lineWidth = 1.4; c.setLineDash([4, 5]);
          c.beginPath(); c.arc(p.x, p.y, TOOL_RULES.drogue.grabRadius * ppu, 0, 6.283); c.stroke();
          c.setLineDash([]);
        } else if (b.drive > 0.35 || b.age < 3.0) {
          c.fillStyle = "#ffe8ad"; c.font = "600 11px 'Fredoka Variable',sans-serif"; c.textAlign = "center";
          c.fillText(vi ? "chạm thả neo" : "tap to release", p.x, p.y - R * 2.15);
        }
      }
      if (ui.commandId === b.id) {
        const pulse = 1 + 0.12 * Math.sin(now * 7);
        c.setLineDash([]);
        c.strokeStyle = "rgba(255,255,255,.95)"; c.lineWidth = 2.5;
        c.beginPath(); c.arc(p.x, p.y, R * 2.1 * pulse, 0, 6.283); c.stroke();
        if (ui.commandPoint) {
          const q = P(ui.commandPoint.x, ui.commandPoint.z);
          this.arrow(c, p.x, p.y, q.x, q.y, "rgba(255,255,255,.95)");
        }
      }
      c.restore();
    }
    // held toy: landing reticle + effect radius + stem
    if (ui.held?.land) {
      const hd = ui.held, L = hd.land!;
      const lp = P(L.x, L.z), hp = P(hd.x, hd.z, hd.y);
      const ok = hd.valid;
      const col = ok ? "255,255,255" : "255,100,110";
      c.save();
      // Exact wind-bent ballistic trajectory beads (so light toys visually curve downwind before release!)
      const arc = predictArc(hd.kind, hd.x, hd.y, hd.z, hd.vx ?? 0, hd.vz ?? 0, w.windFn);
      if (arc.length > 2) {
        c.strokeStyle = `rgba(${col},.48)`; c.lineWidth = 1.7; c.setLineDash([3, 6]);
        c.beginPath();
        arc.forEach((pt, idx) => {
          const sp = P(pt.x, pt.z, pt.y);
          if (idx === 0) c.moveTo(sp.x, sp.y + 4);
          else c.lineTo(sp.x, sp.y);
        });
        c.stroke();
        c.setLineDash([]);
        c.fillStyle = `rgba(${col},.62)`;
        for (let i = 1; i < arc.length - 1; i += 2) {
          const sp = P(arc[i].x, arc[i].z, arc[i].y);
          c.beginPath(); c.arc(sp.x, sp.y, 2.2, 0, 6.283); c.fill();
        }
      } else {
        c.strokeStyle = `rgba(${col},.55)`; c.lineWidth = 1.5; c.setLineDash([3, 6]);
        c.beginPath(); c.moveTo(hp.x, hp.y + 6); c.lineTo(lp.x, lp.y); c.stroke();
        c.setLineDash([]);
      }
      const pulse = 1 + 0.08 * Math.sin(now * 8);
      const rad = this.reticleRadius(hd.kind) * ppu;
      c.strokeStyle = `rgba(${col},.9)`; c.lineWidth = 2.2;
      c.beginPath(); c.arc(lp.x, lp.y, Math.max(8, FLY_R[hd.kind] * ppu * 0.9) * pulse, 0, 6.283); c.stroke();
      c.strokeStyle = `rgba(${col},.4)`; c.lineWidth = 1.5; c.setLineDash([6, 6]);
      c.lineDashOffset = -now * 18;
      c.beginPath(); c.arc(lp.x, lp.y, rad, 0, 6.283); c.stroke();
      c.setLineDash([]);
      c.strokeStyle = `rgba(${col},.8)`; c.lineWidth = 2;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        c.beginPath(); c.moveTo(lp.x + dx * 4, lp.y + dz * 4); c.lineTo(lp.x + dx * 11, lp.y + dz * 11); c.stroke();
      }
      // pebble: show which ball would be struck
      if (hd.kind === "pebble" && ok) {
        const t = w.precisionTarget(L.x, L.z);
        if (t) {
          const tp = P(t.x, t.z, t.r * 0.8);
          c.strokeStyle = "rgba(255,230,120,.95)"; c.lineWidth = 3;
          c.beginPath(); c.arc(tp.x, tp.y, t.r * ppu * 1.35, 0, 6.283); c.stroke();
          const dx = t.x - L.x, dz = t.z - L.z, dl = Math.hypot(dx, dz) || 1;
          const a = P(t.x, t.z), b = P(t.x + (dx / dl) * 1.4, t.z + (dz / dl) * 1.4);
          this.arrow(c, a.x, a.y, b.x, b.y, "rgba(255,230,120,.95)");
        }
      } else if (hd.kind === "vane" && ok) {
        const u = w.wind ? w.wind.at(L.x, L.z) : { x: 1, z: 0 };
        const nAng = Math.hypot(u.x, u.z) > 0.15 ? Math.atan2(u.z, u.x) : 0;
        this.drawVanePreview(c, P, w, L.x, L.z, nAng);
      } else if (hd.kind === "drogue" && ok) {
        const cands = w.aliveBalls()
          .filter((o) => Math.hypot(o.x - L.x, o.z - L.z) <= TOOL_RULES.drogue.grabRadius + o.r)
          .sort((a, b) => Math.hypot(a.x - L.x, a.z - L.z) - Math.hypot(b.x - L.x, b.z - L.z))
          .slice(0, TOOL_RULES.drogue.maxLinks);
        for (const t of cands) {
          const tp = P(t.x, t.z, t.r * 0.4);
          c.strokeStyle = "rgba(125,255,224,0.92)"; c.lineWidth = 2.6;
          c.beginPath(); c.arc(tp.x, tp.y, t.r * ppu * 1.32, 0, 6.283); c.stroke();
          c.setLineDash([4, 4]);
          c.beginPath(); c.moveTo(lp.x, lp.y); c.lineTo(tp.x, tp.y); c.stroke();
          c.setLineDash([]);
        }
      }
      c.restore();
    }
    if (w.wind || w.terrain.length > 0) this.nature.drawAirOverlay(c, P, ppu, now);
    // flashes
    for (const f of this.flashes) {
      const k = f.t / f.life, p = P(f.x, f.z);
      c.save();
      c.globalAlpha = (1 - k) * (f.kind === "burst" ? 0.9 : 0.85);
      if (f.kind === "ring") {
        c.strokeStyle = f.color; c.lineWidth = 3 * (1 - k) + 1;
        c.beginPath(); c.arc(p.x, p.y, f.r * ppu * (0.3 + 0.9 * (1 - Math.pow(1 - k, 3))), 0, 6.283); c.stroke();
      } else if (f.kind === "cross") {
        const s = f.r * ppu * 0.25 * (1 + k);
        c.strokeStyle = f.color; c.lineWidth = 3;
        c.beginPath(); c.moveTo(p.x - s, p.y - s); c.lineTo(p.x + s, p.y + s); c.moveTo(p.x + s, p.y - s); c.lineTo(p.x - s, p.y + s); c.stroke();
      } else {
        const rg = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, f.r * ppu * (0.4 + k));
        rg.addColorStop(0, f.color); rg.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = rg; c.beginPath(); c.arc(p.x, p.y, f.r * ppu * (0.4 + k), 0, 6.283); c.fill();
      }
      c.restore();
    }
    // popups
    for (const p of this.popups) {
      const k = p.t / p.life, q = P(p.x, p.z, 0.3);
      c.save();
      c.globalAlpha = Math.min(1, (1 - k) * 2.2);
      const sc = k < 0.15 ? 0.6 + (k / 0.15) * 0.5 : 1.1 - Math.min(0.1, (k - 0.15) * 0.3);
      c.translate(q.x, q.y - p.rise * (1 - Math.pow(1 - k, 2)));
      c.scale(sc, sc);
      c.font = `700 ${p.size}px 'Fredoka Variable',sans-serif`;
      c.textAlign = "center"; c.textBaseline = "middle";
      c.lineWidth = 5; c.strokeStyle = "rgba(4,40,50,.75)"; c.strokeText(p.text, 0, 0);
      c.fillStyle = p.color; c.fillText(p.text, 0, 0);
      c.restore();
    }
    // explosion flash
    if (this.flashT > 0) {
      c.fillStyle = `rgba(255,248,225,${(this.flashT / 0.18) * 0.38})`;
      c.fillRect(0, 0, this.w, this.h);
    }
  }
  private reticleRadius(kind: ObjKind) {
    switch (kind) {
      case "pebble": return TOOL_RULES.pebble.reach + 0.4;
      case "bomb": return TOOL_RULES.bomb.radius;
      case "bowling": return TOOL_RULES.bowling.radius;
      case "sponge": return TOOL_RULES.sponge.radius;
      case "fish": return 1.1;
      case "frog": return TOOL_RULES.frog.reach;
      case "vane": return TOOL_RULES.vane.halfWidth;
      case "sail": return 1.15;
      case "drogue": return TOOL_RULES.drogue.grabRadius;
      default: return 0.9;
    }
  }
  private drawVanePreview(
    c: CanvasRenderingContext2D,
    P: (x: number, z: number, y?: number) => { x: number; y: number },
    w: World,
    x: number,
    z: number,
    normalAng: number,
  ) {
    const nx = Math.cos(normalAng), nz = Math.sin(normalAng);
    const tx = -nz, tz = nx;
    const hw = TOOL_RULES.vane.halfWidth;
    const pL = P(x - tx * hw, z - tz * hw);
    const pR = P(x + tx * hw, z + tz * hw);
    c.save();
    if (w.wind) {
      const u = w.wind.at(x, z);
      const sp = Math.hypot(u.x, u.z);
      if (sp > 0.35) {
        const ex = u.x / sp, ez = u.z / sp;
        const len = 3.8 * (0.4 + 0.6 * Math.abs(ex * nx + ez * nz));
        const bL = P(x - tx * hw + ex * len, z - tz * hw + ez * len);
        const bR = P(x + tx * hw + ex * len, z + tz * hw + ez * len);
        const grad = c.createLinearGradient(P(x, z).x, P(x, z).y, (bL.x + bR.x) * 0.5, (bL.y + bR.y) * 0.5);
        grad.addColorStop(0, "rgba(125,255,224,0.28)");
        grad.addColorStop(1, "rgba(125,255,224,0)");
        c.fillStyle = grad;
        c.beginPath(); c.moveTo(pL.x, pL.y); c.lineTo(pR.x, pR.y); c.lineTo(bR.x, bR.y); c.lineTo(bL.x, bL.y); c.closePath(); c.fill();
        const facing = Math.abs(ex * nx + ez * nz);
        if (facing > 0.22 && facing < 0.92) {
          const ts = ex * tx + ez * tz >= 0 ? 1 : -1;
          const s0 = P(x, z), s1 = P(x + tx * ts * 2.4, z + tz * ts * 2.4);
          this.arrow(c, s0.x, s0.y, s1.x, s1.y, "rgba(255,226,122,0.85)");
        }
      }
    }
    c.strokeStyle = "rgba(155,255,235,0.92)"; c.lineWidth = 4;
    c.beginPath(); c.moveTo(pL.x, pL.y); c.lineTo(pR.x, pR.y); c.stroke();
    c.restore();
  }
  private rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  private arrow(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, col: string) {
    const a = Math.atan2(y1 - y0, x1 - x0), l = Math.hypot(x1 - x0, y1 - y0);
    if (l < 8) return;
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(x0 + Math.cos(a) * 12, y0 + Math.sin(a) * 12); c.lineTo(x1, y1); c.stroke();
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 - Math.cos(a - 0.45) * 10, y1 - Math.sin(a - 0.45) * 10); c.lineTo(x1 - Math.cos(a + 0.45) * 10, y1 - Math.sin(a + 0.45) * 10); c.closePath(); c.fill();
  }
}
let lang: "vi" | "en" = "en";
export const setRenderLang = (l: "vi" | "en") => { lang = l; };
export { OBJECTS, PHYS, predictLanding };
