const camera = require("camera");
// Native WebGL2 geometry and refracted water share the fixed-step simulation.
const { GRID } = require("water");
const { COLORS } = require("defs");
const { landedPose } = require("toy-view");
const { Surface, bodyPose } = require("water-motion");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rgb = (hex) => [
  parseInt(hex.slice(1, 3), 16) / 255,
  parseInt(hex.slice(3, 5), 16) / 255,
  parseInt(hex.slice(5, 7), 16) / 255,
];
const { vertWater, fragWater, vertMesh, fragMesh } = require("shaders");
function compile(gl, vs, fs) {
  function shader(type, s) {
    let sh = gl.createShader(type);
    gl.shaderSource(sh, s);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(sh));
    return sh;
  }
  let p = gl.createProgram();
  gl.attachShader(p, shader(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(p));
  return p;
}
function meshData(kind) {
  const pos = [],
    normal = [],
    idx = [];
  const A = kind === "sphere" ? 40 : 64,
    B = kind === "sphere" ? 24 : 18;
  for (let i = 0; i <= A; i++) {
    const a = (i / A) * Math.PI * 2;
    for (let j = 0; j <= B; j++) {
      const b = kind === "sphere" ? (j / B) * Math.PI : (j / B) * Math.PI * 2;
      let x, y, z, nx, ny, nz;
      if (kind === "sphere") {
        nx = Math.cos(a) * Math.sin(b);
        ny = Math.cos(b);
        nz = Math.sin(a) * Math.sin(b);
        x = nx;
        y = ny;
        z = nz;
      } else {
        nx = Math.cos(a) * Math.cos(b);
        ny = Math.sin(b);
        nz = Math.sin(a) * Math.cos(b);
        x = Math.cos(a) * (1 + 0.14 * Math.cos(b));
        y = 0.14 * Math.sin(b);
        z = Math.sin(a) * (1 + 0.14 * Math.cos(b));
      }
      pos.push(x, y, z);
      normal.push(nx, ny, nz);
      if (i < A && j < B) {
        const k = i * (B + 1) + j;
        idx.push(k, k + B + 1, k + 1, k + 1, k + B + 1, k + B + 2);
      }
    }
  }
  return { pos, normal, idx };
}
class Renderer {
  constructor(canvas, bedURL) {
    this.canvas = canvas;
    const g = (this.gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: true,
      powerPreference: "high-performance",
    }));
    if (!g) throw Error("WebGL2 is required for this 3D renderer.");
    this.wp = compile(g, vertWater, fragWater);
    this.mp = compile(g, vertMesh, fragMesh);
    this.loc = new Map();
    this.quad = g.createVertexArray();
    g.bindVertexArray(this.quad);
    const qb = g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER, qb);
    g.bufferData(
      g.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      g.STATIC_DRAW,
    );
    let a = g.getAttribLocation(this.wp, "aPos");
    g.enableVertexAttribArray(a);
    g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
    this.sphere = this.makeMesh("sphere");
    this.torus = this.makeMesh("torus");
    this.field = g.createTexture();
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, this.field);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    this.data = new Float32Array(GRID.nx * GRID.nz * 4);
    g.texImage2D(
      g.TEXTURE_2D,
      0,
      g.RGBA32F,
      GRID.nx,
      GRID.nz,
      0,
      g.RGBA,
      g.FLOAT,
      this.data,
    );
    this.bed = g.createTexture();
    g.activeTexture(g.TEXTURE1);
    g.bindTexture(g.TEXTURE_2D, this.bed);
    g.texImage2D(
      g.TEXTURE_2D,
      0,
      g.RGBA,
      1,
      1,
      0,
      g.RGBA,
      g.UNSIGNED_BYTE,
      new Uint8Array([15, 110, 119, 255]),
    );
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    const im = new Image();
    this.ready = new Promise((resolve) => {
      im.onload = () => {
        g.activeTexture(g.TEXTURE1);
        g.bindTexture(g.TEXTURE_2D, this.bed);
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im);
        this.bedReady = true;
        resolve();
      };
      im.onerror = () => resolve(); // The fallback water color remains playable.
    });
    im.src = bedURL;
    this.quality = "auto";
    this.center = [0, 0];
    this.half = [6, 10];
  }
  uniform(p, n) {
    let key = (p === this.wp ? "w" : "m") + n;
    if (!this.loc.has(key)) this.loc.set(key, this.gl.getUniformLocation(p, n));
    return this.loc.get(key);
  }
  makeMesh(k) {
    const g = this.gl,
      m = meshData(k),
      buffers = [],
      vao = g.createVertexArray();
    g.bindVertexArray(vao);
    for (const [name, arr] of [
      ["aPos", m.pos],
      ["aNormal", m.normal],
    ]) {
      let v = g.createBuffer();
      buffers.push(v);
      g.bindBuffer(g.ARRAY_BUFFER, v);
      g.bufferData(g.ARRAY_BUFFER, new Float32Array(arr), g.STATIC_DRAW);
      let a = g.getAttribLocation(this.mp, name);
      g.enableVertexAttribArray(a);
      g.vertexAttribPointer(a, 3, g.FLOAT, false, 0, 0);
    }
    let ix = g.createBuffer();
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ix);
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.idx), g.STATIC_DRAW);
    return { vao, n: m.idx.length, buffers, indexBuffer: ix };
  }
  fit(w, mode) {
    return camera.fit.call(this, w, mode);
  }
  size() {
    const c = this.canvas;
    const d = Math.min(
      window.devicePixelRatio || 1,
      this.quality === "high" ? 2 : this.quality === "low" ? 0.8 : 1.25,
    );
    let W = Math.max(1, Math.round(c.clientWidth * d)),
      H = Math.max(1, Math.round(c.clientHeight * d));
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
    }
    this.gl.viewport(0, 0, W, H);
  }
  project(x, z) {
    return camera.project.call(this, x, z);
  }
  unproject(x, y) {
    return camera.unproject.call(this, x, y);
  }
  render(w, t, mode) {
    const changed =
      this.fieldWorld !== w ||
      this.fieldWater !== w.water ||
      this.fieldRevision !== w.water.revision ||
      this.fieldTick !== w.tick;
    const surface = changed
      ? (this.surfaceMotion || (this.surfaceMotion = new Surface())).update(w)
      : this.surfaceMotion;
    const g = this.gl;
    this.size();
    this.fit(w, mode);
    g.disable(g.BLEND);
    g.disable(g.DEPTH_TEST);
    g.clearColor(0.015, 0.13, 0.17, 1);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    if (changed) {
      for (let i = 0; i < w.water.h.length; i++) {
        this.data[i * 4] = surface.h[i];
        this.data[i * 4 + 1] = surface.gx[i];
        this.data[i * 4 + 2] = surface.gz[i];
        this.data[i * 4 + 3] = surface.foam[i];
      }
      g.activeTexture(g.TEXTURE0);
      g.bindTexture(g.TEXTURE_2D, this.field);
      g.texSubImage2D(
        g.TEXTURE_2D,
        0,
        0,
        0,
        GRID.nx,
        GRID.nz,
        g.RGBA,
        g.FLOAT,
        this.data,
      );
      this.fieldWorld = w;
      this.fieldWater = w.water;
      this.fieldRevision = w.water.revision;
      this.fieldTick = w.tick;
    }
    g.activeTexture(g.TEXTURE1);
    g.bindTexture(g.TEXTURE_2D, this.bed);
    let p = this.wp;
    g.useProgram(p);
    let U = (n) => this.uniform(p, n);
    g.uniform1i(U("uField"), 0);
    g.uniform1i(U("uBed"), 1);
    g.uniform2fv(U("uCenter"), this.center);
    g.uniform2fv(U("uHalf"), this.half);
    g.uniform1f(U("uTime"), mode === "home" && this.calmHome ? 0 : t);
    const zs = this.zones || (this.zones = new Float32Array(12)),
      zr = this.zoneR || (this.zoneR = new Float32Array(6));
    zs.fill(0);
    zr.fill(0);
    w.lv.zone.slice(0, 3).forEach((z, i) => {
      zs.set([z.x, z.z, z.a, z.b], i * 4);
      zr.set([z.r, z.t === "b" ? 1 : 0], i * 2);
    });
    g.uniform4fv(U("uZones[0]"), zs);
    g.uniform2fv(U("uZR[0]"), zr);
    g.uniform1i(U("uZN"), Math.min(3, w.lv.zone.length));
    const hs = this.holes || (this.holes = new Float32Array(24)),
      hc = this.holeColors || (this.holeColors = new Float32Array(18));
    hs.fill(0);
    hc.fill(0);
    w.holes.slice(0, 6).forEach((h, i) => {
      hs.set([h.x, h.z, h.R, 0], i * 4);
      hc.set(rgb(COLORS[h.c].hex), i * 3);
    });
    g.uniform4fv(U("uHoles[0]"), hs);
    g.uniform3fv(U("uHC[0]"), hc);
    g.uniform1i(U("uHN"), Math.min(6, w.holes.length));
    const bs = this.bodyUniforms || (this.bodyUniforms = new Float32Array(128));
    bs.fill(0);
    const bodies = w.bodies.filter((b) => !b.dead).slice(0, 32);
    bodies.forEach((b, i) => {
      const h = b.kind === "frog" ? bodyPose(w, b).airHeight || 0 : 0;
      bs.set(
        [
          b.x,
          b.z,
          b.r * (1 + h * 0.3),
          (b.sink ? 1 - b.sink : 1) * (1 - h * 0.4),
        ],
        i * 4,
      );
    });
    g.uniform4fv(U("uBodies[0]"), bs);
    g.uniform1i(U("uBN"), bodies.length);
    g.bindVertexArray(this.quad);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    g.enable(g.DEPTH_TEST);
    g.depthFunc(g.LEQUAL);
    p = this.mp;
    g.useProgram(p);
    U = (n) => this.uniform(p, n);
    g.uniform1i(U("uField"), 0);
    g.uniform2fv(U("uCenter"), this.center);
    g.uniform2fv(U("uHalf"), this.half);
    this.drawU = U;
    if (mode !== "home") this.drawBuoys(w, t);
    for (const h of w.holes) {
      let c = COLORS[h.c].hex;
      this.draw(
        this.torus,
        [h.x, 0.07, h.z],
        [h.R * 0.98, h.R * 0.98, h.R * 0.98],
        c,
        0.65,
        0,
        -1,
        0,
        0,
      );
      this.draw(
        this.torus,
        [h.x, 0.135, h.z],
        [h.R * 1.01, h.R * 0.4, h.R * 1.01],
        c,
        0.87,
        0,
        -1,
        0,
        0,
      );
    }
    this.drawDuckTethers(w);
    for (const b of bodies) {
      const wh = w.water.sample(surface.h, b.x, b.z);
      const yy =
        wh +
        0.08 +
        (b.kind === "duck" || b.kind === "bomb"
          ? 0
          : Math.sin(t * 2.1 + b.id) * 0.014);
      let sink = b.sink || 0;
      if (b.kind === "ball") {
        const sc = 1 - sink * 0.32,
          rr = b.r * sc;
        let x = b.x,
          z = b.z,
          y = yy + rr * 0.18 - sink * rr * 1.9;
        if (sink && b.sinkHole >= 0) {
          const h = w.holes[b.sinkHole];
          x += (h.x - x) * sink;
          z += (h.z - z) * sink;
        }
        this.draw(
          this.sphere,
          [x, y, z],
          [rr, rr, rr],
          COLORS[b.color].hex,
          0.76,
          0,
          b.color,
          b.tier,
          1,
        );
      } else {
        const pose = landedPose(w, b, b.x, b.z, t),
          shape = bodyPose(w, b, pose.surfaceBlend, pose.yaw);
        this.gl.uniform2f(
          this.drawU("uTilt"),
          (pose.pitch || 0) + (shape.pitch || 0),
          (pose.roll || 0) + (shape.roll || 0),
        );
        this.toy(
          b.kind,
          pose.x + (shape.offsetX || 0),
          yy + (shape.airHeight || 0) + (pose.heave || 0) + shape.heave,
          pose.z + (shape.offsetZ || 0),
          b.r,
          t,
          pose.yaw,
          1,
          shape,
        );
        this.gl.uniform2f(this.drawU("uTilt"), 0, 0);
      }
    }
    for (const f of w.fields)
      if (f.age < 0.48) {
        g.enable(g.BLEND);
        g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
        const p = f.age / 0.48;
        this.toy(
          "bowling",
          f.x,
          0.1 - p * 0.9,
          f.z,
          0.55 * (1 - p * 0.18),
          t,
          p * 0.25,
          0,
          { alpha: (1 - p) * (1 - p), tint: [0.55, 0.75, 0.82] },
        );
        g.disable(g.BLEND);
      }
    for (const f of w.falling) this.fallingToy(w, f, t);
    g.disable(g.DEPTH_TEST);
  }
  drawInstances(mesh, data, count) {
    const g = this.gl,
      U = this.drawU;
    if (!this.instanceVAO) {
      this.instanceVAO = g.createVertexArray();
      g.bindVertexArray(this.instanceVAO);
      for (let i = 0; i < 2; i++) {
        g.bindBuffer(g.ARRAY_BUFFER, mesh.buffers[i]);
        const a = g.getAttribLocation(this.mp, i ? "aNormal" : "aPos");
        g.enableVertexAttribArray(a);
        g.vertexAttribPointer(a, 3, g.FLOAT, false, 0, 0);
      }
      g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, mesh.indexBuffer);
      this.instanceBuffer = g.createBuffer();
      g.bindBuffer(g.ARRAY_BUFFER, this.instanceBuffer);
      for (const [name, size, offset] of [
        ["aInstancePos", 3, 0],
        ["aInstanceScale", 3, 3],
        ["aInstanceColor", 3, 6],
        ["aInstanceAngles", 3, 9],
        ["aInstanceMaterial", 2, 12],
      ]) {
        const a = g.getAttribLocation(this.mp, name);
        g.enableVertexAttribArray(a);
        g.vertexAttribPointer(a, size, g.FLOAT, false, 56, offset * 4);
        g.vertexAttribDivisor(a, 1);
      }
    }
    g.bindVertexArray(this.instanceVAO);
    g.bindBuffer(g.ARRAY_BUFFER, this.instanceBuffer);
    if (this.instanceCapacity !== data.byteLength) {
      g.bufferData(g.ARRAY_BUFFER, data.byteLength, g.DYNAMIC_DRAW);
      this.instanceCapacity = data.byteLength;
    }
    g.bufferSubData(g.ARRAY_BUFFER, 0, data, 0, count * 14);
    g.uniform1i(U("uInstanced"), 1);
    g.uniform1i(U("uRigged"), 0);
    g.uniform1i(U("uModel"), 0);
    g.uniform1i(U("uSymbol"), -1);
    g.uniform1i(U("uClip"), 0);
    g.drawElementsInstanced(g.TRIANGLES, mesh.n, g.UNSIGNED_SHORT, 0, count);
    g.uniform1i(U("uInstanced"), 0);
  }
  draw(mesh, p, s, c, gloss, yaw = 0, sym = -1, tier = 0, clip = 1, alpha = 1) {
    const g = this.gl,
      U = this.drawU;
    g.uniform3fv(U("uPos"), p);
    g.uniform3fv(
      U("uScale"),
      s.map((x) => Math.max(0.01, x)),
    );
    g.uniform3fv(U("uColor"), typeof c === "string" ? rgb(c) : c);
    g.uniform1f(U("uGloss"), gloss);
    g.uniform1f(U("uYaw"), yaw);
    g.uniform1i(U("uSymbol"), sym);
    g.uniform1f(U("uTier"), tier);
    g.uniform1i(U("uClip"), clip);
    g.uniform1i(U("uModel"), mesh.donor ? 1 : 0);
    g.uniform1f(U("uAlpha"), alpha);
    g.bindVertexArray(mesh.vao);
    g.drawElements(
      g.TRIANGLES,
      mesh.n,
      mesh.long ? g.UNSIGNED_INT : g.UNSIGNED_SHORT,
      0,
    );
  }
}
module.exports = { Renderer };
