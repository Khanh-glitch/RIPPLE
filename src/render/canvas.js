// Canvas2D refraction and sprites read the same simulation as the WebGL renderer.
const { OX, OZ } = require("water");
const { COLORS, zoneSd } = require("defs");
const { landedPose } = require("toy-view");
const { Surface, bodyPose } = require("water-motion");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const camera = require("camera");
class CanvasRenderer {
  constructor(canvas, bedURL) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    if (!this.ctx) throw Error("Canvas2D unavailable");
    this.kind = "canvas2d";
    this.quality = "auto";
    this.center = [0, 0];
    this.half = [6, 10];
    this.small = document.createElement("canvas");
    this.sc = this.small.getContext("2d");
    this.bed = document.createElement("canvas");
    this.bed.width = 512;
    this.bed.height = 768;
    this.bc = this.bed.getContext("2d", { willReadFrequently: true });
    this.bc.fillStyle = "#187b7f";
    this.bc.fillRect(0, 0, 512, 768);
    this.pix = this.bc.getImageData(0, 0, 512, 768).data;
    const im = new Image();
    const waterReady = new Promise((resolve) => {
      im.onload = () => {
        this.bc.drawImage(im, 0, 0, 512, 768);
        this.pix = this.bc.getImageData(0, 0, 512, 768).data;
        this.bedReady = true;
        resolve();
      };
      im.onerror = () => resolve();
    });
    im.src = bedURL;
    this.lastWater = -1;
    this.ready = Promise.all([waterReady, require("toy-view").prepareCanvas()]);
  }
  fit(w, m) {
    camera.fit.call(this, w, m);
  }
  project(x, z) {
    return camera.project.call(this, x, z);
  }
  unproject(x, y) {
    return camera.unproject.call(this, x, y);
  }
  render(w, t, m) {
    const surface = (
      this.surfaceMotion || (this.surfaceMotion = new Surface())
    ).update(w);
    const c = this.canvas,
      g = this.ctx,
      W = c.clientWidth,
      H = c.clientHeight;
    const d = Math.min(window.devicePixelRatio || 1, 1.5);
    if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) {
      c.width = Math.round(W * d);
      c.height = Math.round(H * d);
      this.lastWater = -1;
    }
    this.fit(w, m);
    g.setTransform(d, 0, 0, d, 0, 0);
    const nw =
        this.quality === "high" ? 360 : this.quality === "low" ? 150 : 270,
      nh = Math.round((nw * H) / W);
    if (this.small.width !== nw || this.small.height !== nh) {
      this.small.width = nw;
      this.small.height = nh;
      this.im = this.sc.createImageData(nw, nh);
      this.lastWater = -1;
    }
    if (this.lastWorld !== w || t - this.lastWater > 0.042) {
      this.lastWorld = w;
      this.lastWater = t;
      const surfaceTime = m === "home" && this.calmHome ? 0 : t;
      const a = this.im.data,
        bed = this.pix,
        water = w.water,
        dx = water.dx,
        nx = water.nx,
        nz = water.nz;
      let map = this.pixelMap;
      if (
        !map ||
        map.camera !== this.fitCache ||
        map.nw !== nw ||
        map.nh !== nh
      ) {
        map = this.pixelMap = {
          camera: this.fitCache,
          nw,
          nh,
          x: new Float64Array(nw),
          z: new Float64Array(nh),
          wi: new Uint32Array(nw * nh),
          depth: new Float64Array(nw * nh),
          line: new Float64Array(nw * nh),
          sinX: new Float64Array(nw),
          sinZ: new Float64Array(nh),
        };
        for (let i = 0; i < nw; i++)
          map.x[i] = this.center[0] + ((2 * i) / nw - 1) * this.half[0];
        for (let j = 0; j < nh; j++) {
          map.z[j] = this.center[1] + ((2 * j) / nh - 1) * this.half[1];
          for (let i = 0; i < nw; i++) {
            const x = map.x[i],
              z = map.z[j],
              ix = clamp(Math.round((x - OX) / dx), 1, nx - 2),
              iz = clamp(Math.round((z - OZ) / dx), 1, nz - 2),
              id = j * nw + i,
              sd = zoneSd(w.lv.zone, x, z);
            map.wi[id] = iz * nx + ix;
            map.depth[id] = clamp(sd / 2.6, 0, 1);
            map.line[id] = Math.exp(-sd * sd * 480) * 0.58;
          }
        }
      }
      for (let i = 0; i < nw; i++)
        map.sinX[i] = Math.sin(map.x[i] * 4 - surfaceTime);
      for (let j = 0; j < nh; j++)
        map.sinZ[j] = Math.sin(map.z[j] * 4 + surfaceTime);
      const th = Math.max(20.55, this.half[1] * 2.18, this.half[0] * 3.27);
      let k = 0;
      for (let j = 0; j < nh; j++) {
        const z = map.z[j];
        for (let i = 0; i < nw; i++) {
          const x = map.x[i],
            id = j * nw + i,
            wi = map.wi[id];
          const gx = surface.gx[wi],
            gz = surface.gz[wi],
            h = surface.h[wi],
            still = 1 + Math.min(0, surface.foam[wi]);
          const ux = x + gx * 0.5 + 0.015 * still * map.sinZ[j],
            uz = z + gz * 0.5 + 0.014 * still * map.sinX[i];
          const bx = clamp(
              Math.round((0.5 + (ux - this.center[0]) / (th / 1.5)) * 511),
              0,
              511,
            ),
            bz = clamp(
              Math.round((0.5 + (uz - this.center[1]) / th) * 767),
              0,
              767,
            ),
            bi = (bz * 512 + bx) * 4;
          const depth = map.depth[id];
          const lap =
            (surface.gx[wi + 1] -
              surface.gx[wi - 1] +
              surface.gz[wi + nx] -
              surface.gz[wi - nx]) /
            (2 * dx);
          const light = clamp(
            1 - lap * 0.27 + Math.max(0, h) * 0.2 + Math.min(0, h) * 0.3,
            0.52,
            1.7,
          );
          const line = map.line[id];
          const foam = clamp((water.foam[wi] - 0.25) * 0.7, 0, 0.45);
          let r = bed[bi] * light * (1 - 0.38 * depth),
            gg = bed[bi + 1] * light * (1 - 0.2 * depth),
            b = bed[bi + 2] * light * (1 - 0.08 * depth);
          const mix = clamp(line + foam, 0, 0.85);
          a[k++] = clamp(r * (1 - mix) + 227 * mix, 0, 255);
          a[k++] = clamp(gg * (1 - mix) + 251 * mix, 0, 255);
          a[k++] = clamp(b * (1 - mix) + 244 * mix, 0, 255);
          a[k++] = 255;
        }
      }
      this.sc.putImageData(this.im, 0, 0);
    }
    g.imageSmoothingEnabled = true;
    g.drawImage(this.small, 0, 0, W, H);
    const sc = W / (2 * this.half[0]);
    if (m !== "home") this.drawBuoys(w, t);
    for (const h of w.holes) {
      const p = this.project(h.x, h.z),
        r = h.R * sc;
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      gr.addColorStop(0, "#01181d");
      gr.addColorStop(0.73, "#07262d");
      gr.addColorStop(1, COLORS[h.c].hex);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(p.x, p.y, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = COLORS[h.c].hex;
      g.lineWidth = Math.max(2, r * 0.14);
      g.stroke();
      g.strokeStyle = "#ffffff66";
      g.lineWidth = 1;
      g.beginPath();
      g.arc(p.x, p.y, r * 0.91, 0, Math.PI * 2);
      g.stroke();
    }
    this.drawDuckTethers(w);
    for (const b of w.bodies) {
      if (b.dead) continue;
      let x = b.x,
        z = b.z,
        s = b.sink || 0;
      if (s && b.sinkHole >= 0) {
        const h = w.holes[b.sinkHole];
        x += (h.x - x) * s;
        z += (h.z - z) * s;
      }
      const p = this.project(x, z);
      p.y -= w.water.sample(surface.h, x, z) * sc * 0.38;
      const r = b.r * sc * (1 - 0.55 * s);
      g.globalAlpha = 1 - s * 0.85;
      const hover = b.kind === "frog" ? bodyPose(w, b).airHeight || 0 : 0;
      g.fillStyle = "rgba(0,21,29," + 0.33 * (1 - hover * 0.4) + ")";
      g.beginPath();
      g.ellipse(
        p.x + sc * 0.2,
        p.y + sc * 0.22,
        r * 1.03 * (1 + hover * 0.3),
        r * 0.85 * (1 + hover * 0.3),
        0,
        0,
        Math.PI * 2,
      );
      g.fill();
      if (b.kind === "ball") {
        const gr = g.createRadialGradient(
          p.x - r * 0.36,
          p.y - r * 0.42,
          r * 0.02,
          p.x,
          p.y,
          r,
        );
        gr.addColorStop(0, "#fffde9");
        gr.addColorStop(0.27, COLORS[b.color].hex);
        gr.addColorStop(0.78, COLORS[b.color].hex);
        gr.addColorStop(1, "#173d48");
        g.fillStyle = gr;
        g.beginPath();
        g.arc(p.x, p.y, r, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "#f4ffeb77";
        g.lineWidth = 1;
        g.stroke();
        g.fillStyle = "#fffdf0";
        g.font = `bold ${Math.max(9, r * 0.68)}px system-ui`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(["▲", "★", "■", "◆"][b.color], p.x, p.y - r * 0.12);
        for (let i = 0; i < b.tier; i++) {
          g.beginPath();
          g.arc(
            p.x + (i - (b.tier - 1) / 2) * r * 0.24,
            p.y + r * 0.47,
            Math.max(1, r * 0.063),
            0,
            Math.PI * 2,
          );
          g.fill();
        }
      } else {
        const pose = landedPose(w, b, x, z, t),
          shape = bodyPose(w, b, pose.surfaceBlend, pose.yaw),
          q = this.project(
            pose.x + (shape.offsetX || 0),
            pose.z + (shape.offsetZ || 0),
          );
        this.toy(
          g,
          b.kind,
          q.x,
          q.y -
            (shape.heave +
              (shape.airHeight || 0) +
              w.water.sample(surface.h, pose.x, pose.z) * pose.surfaceBlend) *
              sc *
              0.38,
          r,
          Math.PI / 2 - pose.yaw,
          shape,
        );
      }
      g.globalAlpha = 1;
    }
    for (const f of w.fields)
      if (f.age < 0.48) {
        const p = f.age / 0.48,
          q = this.project(f.x, f.z);
        g.save();
        g.globalAlpha = (1 - p) * (1 - p) * 0.7;
        this.toy(
          g,
          "bowling",
          q.x,
          q.y + p * sc * 0.3,
          0.55 * sc * (1 - p * 0.18),
          0,
        );
        g.restore();
      }
    for (const f of w.falling) this.fallingToy(w, f, t);
  }
}
module.exports = { CanvasRenderer };
