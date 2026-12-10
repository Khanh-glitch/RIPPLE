/* Drawing adapter only. Coordinates, scale, yaw, clipping, body selection and timing remain with the native renderer. */
const donor = require("toy-pack");
const { OBJECTS } = require("defs"),
  creatures = require("creature-motion"),
  ducks = require("duck-motion");
/* Per-world presentation only: do not add fields to Falling, Body or the save.
   Held and released toys share one screen lift, size, material and yaw. */
const flights = new WeakMap(),
  landings = new WeakMap(),
  headings = new WeakMap();
// Perspective grows a held toy near the viewer and converges to its real size at contact.
const airScale = (lift) => 1 / (1 - 0.53 * Math.min(1, Math.max(0, lift) / 61));
const airRadius = (k) => OBJECTS[k].r || (k === "bowling" ? 0.55 : 0.25);
function rememberThrow(w, f, pose) {
  const entry = { ...pose, x: f.x, z: f.z, first: null, contact: null };
  flights.set(f, entry);
  if (OBJECTS[f.kind].r) {
    let list = landings.get(w);
    if (!list) {
      list = new Map();
      landings.set(w, list);
    }
    list.set(f.id, entry);
  }
}
function startFlight(w, f) {
  let entry = flights.get(f);
  if (!entry) {
    rememberThrow(w, f, { lift: 39, yaw: 0 });
    entry = flights.get(f);
  }
  // The next RAF step has already advanced physics; its drawing is the
  // handoff frame. Normalize the remaining visual travel to the real impact.
  if (entry.first === null) entry.first = f.t;
  const p = Math.max(
    0,
    Math.min(1, (f.t - entry.first) / Math.max(0.001, f.T - entry.first)),
  );
  const h = 1 - p * p;
  return {
    lift: entry.lift * h,
    yaw: entry.yaw + Math.sin(p * Math.PI) * 0.28,
    pitch:
      (entry.pitch ?? 0.42 * Math.min(1, entry.lift / 61)) * h +
      0.3 * Math.sin(p * Math.PI),
    roll:
      (entry.roll ?? -0.14 * Math.min(1, entry.lift / 61)) * h +
      0.12 * Math.sin(p * Math.PI),
  };
}
function landedPose(w, b, x, z, t) {
  const list = landings.get(w),
    entry = list?.get(b.id);
  let states = headings.get(w);
  if (!states) {
    states = new Map();
    headings.set(w, states);
  }
  let heading = states.get(b.id);
  if (!heading) {
    heading = { yaw: entry?.yaw ?? 0, time: w.clock };
    states.set(b.id, heading);
  }
  const dt = Math.max(0, Math.min(0.1, w.clock - heading.time));
  heading.time = w.clock;
  // Near-zero velocities have no reliable heading, especially on spring-anchored toys.
  if (b.kind === "duck") heading.yaw = ducks.heading(w, b, heading.yaw);
  const swims = b.kind === "fish" || b.kind === "frog";
  if (swims) {
    const target =
        b.kind === "frog" && b.air
          ? Math.atan2(b.tx - b.sx, b.tz - b.sz)
          : Math.atan2(b.hx, b.hz),
      d = Math.atan2(
        Math.sin(target - heading.yaw),
        Math.cos(target - heading.yaw),
      );
    heading.yaw += d * (1 - Math.exp(-dt * 9));
  }
  if (states.size > 256)
    for (const id of states.keys())
      if (!w.bodies.some((b) => b.id === id && !b.dead)) states.delete(id);
  const y = heading.yaw;
  if (!entry) return { x, z, yaw: y, surfaceBlend: 1 };
  const contactTime = b.kind === "duck" || b.kind === "bomb" ? w.clock : t;
  if (entry.contact === null) entry.contact = contactTime;
  const elapsed = Math.max(0, contactTime - entry.contact),
    f = Math.min(1, elapsed / 0.55);
  if (f === 1) {
    list.delete(b.id);
    return { x, z, yaw: y, surfaceBlend: 1 };
  }
  const d = Math.atan2(Math.sin(y - entry.yaw), Math.cos(y - entry.yaw));
  const p = Math.min(1, elapsed / 0.08),
    hold = 1 - p * p * (3 - 2 * p);
  // A newly landed body can already move in the same physics step. Start
  // its first visible contact at the recorded impact; fade off that anchor.
  const settle = Math.exp(-elapsed * 8),
    rock = Math.sin(elapsed * 22) * settle,
    turn = Math.min(1, elapsed / 0.18);
  return {
    x: x + (entry.x - x) * hold,
    z: z + (entry.z - z) * hold,
    yaw: entry.yaw + d * turn * turn * (3 - 2 * turn),
    surfaceBlend: 1 - hold,
    heave: b.kind === "duck" ? 0 : -0.18 * Math.sin(elapsed * 19) * settle,
    pitch: b.kind === "duck" ? 0 : 0.22 * rock,
    roll: b.kind === "duck" ? 0 : -0.12 * rock,
  };
}

const { inflateSync } = require("fflate");
const raw = (str) => {
  const text = atob(str),
    bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return inflateSync(bytes);
};
const images = new Map(),
  animationImages = new Map();

function createMesh(gl, program, vtk) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, raw(vtk.data), gl.STATIC_DRAW);
  for (const [name, count, type, offset] of [
    ["aPos", 3, gl.SHORT, 0],
    ["aNormal", 3, gl.SHORT, 6],
    ["aDonor", 4, gl.UNSIGNED_BYTE, 12],
    ["aRig", 1, gl.UNSIGNED_BYTE, 16],
  ]) {
    const i = gl.getAttribLocation(program, name);
    if (i < 0) continue;
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(
      i,
      count,
      type,
      name !== "aRig",
      vtk.stride || 16,
      offset,
    );
  }
  const ix = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ix);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, raw(vtk.indices), gl.STATIC_DRAW);
  return { vao, n: vtk.count, donor: true, long: vtk.long, rig: vtk.rig };
}
function install(Renderer, CanvasRenderer) {
  Renderer.prototype.toy = function (kind, x, y, z, r, t, yaw, clip, shape) {
    if (!this.donorMeshes) this.donorMeshes = new Map();
    let m = this.donorMeshes.get(kind);
    if (!m) {
      const data = donor[kind];
      if (!data) return;
      m = createMesh(this.gl, this.mp, data);
      this.donorMeshes.set(kind, m);
    }
    const s = (r * 32767) / 16000;
    const rigged = !!(shape?.rigged && m.rig?.length),
      gl = this.gl,
      U = this.drawU;
    gl.uniform1i(U("uRigged"), rigged ? 1 : 0);
    if (rigged) {
      const joints = creatures.matrices(shape, m.rig),
        packed = this.rigUpload || (this.rigUpload = new Float32Array(9 * 16));
      for (let i = 0; i < 9; i++) packed.set(joints[i] || joints[0], i * 16);
      gl.uniformMatrix4fv(U("uRig[0]"), false, packed);
    }
    try {
      this.draw(
        m,
        [x, y, z],
        [s * (shape?.sx || 1), s * (shape?.sy || 1), s * (shape?.sz || 1)],
        shape?.tint || [1, 1, 1],
        0.65,
        yaw + (shape?.bodyYaw || 0),
        -1,
        0,
        clip,
        shape?.alpha ?? 1,
      );
    } finally {
      gl.uniform1i(U("uRigged"), 0);
    }
  };
  CanvasRenderer.prototype.toy = function (g, kind, x, y, r, yaw, shape) {
    const atlas = donor[kind]?.atlas,
      indices = shape?.rigged
        ? atlas?.stages[shape.spriteStage || shape.stage]
        : null;
    const index = indices
      ? Math.min(
          indices.length - 1,
          kind === "fish"
            ? Math.floor(shape.frame * indices.length)
            : Math.round(shape.frame * (indices.length - 1)),
        )
      : 0;
    const animated = indices && animationImages.get(kind)?.complete,
      im = animated ? animationImages.get(kind) : images.get(kind);
    if (!im?.complete || !im.naturalWidth) return;
    g.save();
    g.translate(x, y);
    if (kind === "bomb" && shape)
      g.transform(
        1,
        (shape.roll || 0) * 0.22,
        0,
        1 + (shape.pitch || 0) * 0.2,
        0,
        0,
      );
    if (kind === "duck" && shape)
      g.transform(
        1,
        -(shape.worldRoll || 0) * 0.38,
        0,
        1 + (shape.worldPitch || 0) * 0.38,
        0,
        0,
      );
    g.rotate(yaw - Math.PI / 2 - (shape?.bodyYaw || 0));
    g.scale(
      shape?.sx || 1,
      (shape?.sz || 1) * (1 - (1 - (shape?.sy || 1)) * 0.35),
    );
    // Sprite is a top-down depth render of the same normalized donor geometry.
    const a = r / 0.33 / 2;
    if (shape?.tint) g.filter = "brightness(" + shape.tint[0] + ")";
    if (animated) {
      const id = indices[index],
        x = (id % atlas.columns) * atlas.cell + atlas.padding,
        y = Math.floor(id / atlas.columns) * atlas.cell + atlas.padding;
      g.drawImage(
        im,
        x,
        y,
        atlas.frameWidth,
        atlas.frameHeight,
        -a,
        -a,
        2 * a,
        2 * a,
      );
    } else g.drawImage(im, -a, -a, 2 * a, 2 * a);
    g.restore();
  };

  for (const Type of [Renderer, CanvasRenderer]) {
    Type.prototype.fallingToy = function (w, f, t) {
      const pose = startFlight(w, f);
      this.airToy(w, f.kind, f.x, f.z, pose.lift, pose.yaw, t, pose);
    };
  }
  Renderer.prototype.airToy = function (w, kind, x, z, lift, yaw, t, pose) {
    const unit = (2 * this.half[1]) / Math.max(1, this.canvas.clientHeight),
      h = Math.min(1, Math.max(0, lift) / 61),
      r = airRadius(kind);
    const surface = w.water.sample(w.water.h, x, z),
      height = lift * unit * 0.8;
    const gl = this.gl,
      hadDepth = gl.isEnabled(gl.DEPTH_TEST);
    if (!hadDepth) gl.enable(gl.DEPTH_TEST);
    // The shadow stays on the water, sharpens and darkens as the toy approaches it.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this.draw(
      this.sphere,
      [x, surface + 0.005, z],
      [r * (1 + h * 0.7), 0.008, r * (0.72 + h * 0.4)],
      "#002a33",
      0.05,
      0,
      -1,
      0,
      0,
      0.32 - h * 0.18,
    );
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.uniform2f(
      this.drawU("uTilt"),
      pose?.pitch ?? 0.42 * h,
      pose?.roll ?? -0.14 * h,
    );
    try {
      this.toy(
        kind,
        x,
        surface + 0.08 + height,
        z - lift * unit * (1 - 0.8 * 0.38),
        r * airScale(lift),
        t,
        yaw,
        0,
      );
    } finally {
      gl.uniform2f(this.drawU("uTilt"), 0, 0);
      if (!hadDepth) gl.disable(gl.DEPTH_TEST);
    }
  };
  CanvasRenderer.prototype.airToy = function (
    w,
    kind,
    x,
    z,
    lift,
    yaw,
    t,
    pose,
  ) {
    const p = this.project(x, z),
      base = (airRadius(kind) * this.canvas.clientWidth) / (2 * this.half[0]),
      r = base * airScale(lift),
      h = Math.min(1, Math.max(0, lift) / 61),
      g = this.ctx;
    g.save();
    g.fillStyle = `rgba(0,30,40,${0.32 - h * 0.18})`;
    g.beginPath();
    g.ellipse(
      p.x,
      p.y,
      base * (1 + h * 0.7),
      base * (0.72 + h * 0.4),
      0,
      0,
      Math.PI * 2,
    );
    g.fill();
    g.restore();
    g.save();
    g.translate(p.x, p.y - lift);
    g.scale(1, 1 - Math.abs(pose?.pitch ?? 0.42 * h) * 0.25);
    g.translate(-p.x, -(p.y - lift));
    this.toy(g, kind, p.x, p.y - lift, r, Math.PI / 2 - yaw);
    g.restore();
  };
}
function prepareCanvas() {
  for (const [kind, obj] of Object.entries(donor)) {
    if (!images.has(kind)) {
      const im = new Image();
      im.src = obj.top;
      images.set(kind, im);
    }
    if (obj.atlas && !animationImages.has(kind)) {
      const im = new Image();
      im.src = obj.atlas.src;
      animationImages.set(kind, im);
    }
  }
  return Promise.allSettled(
    [...images.values(), ...animationImages.values()].map((im) => im.decode()),
  );
}
module.exports = {
  install,
  rememberThrow,
  landedPose,
  airScale,
  prepareCanvas,
};
