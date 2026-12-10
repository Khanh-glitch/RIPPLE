// Shared viewport framing and screen/world coordinate conversion.
const { GRID, HX, HZ } = require("water");
module.exports = {
  fit(w, mode = "play") {
    const W = this.canvas.clientWidth,
      H = this.canvas.clientHeight;
    const key = this.fitCache;
    if (
      key &&
      key.world === w &&
      key.zone === w.lv.zone &&
      key.balls === w.lv.balls &&
      key.holes === w.holes &&
      key.mode === mode &&
      key.W === W &&
      key.H === H
    )
      return;
    this.fitCache = {
      world: w,
      zone: w.lv.zone,
      balls: w.lv.balls,
      holes: w.holes,
      mode,
      W,
      H,
    };
    const ratio = W / Math.max(H, 1);
    let x0 = Infinity,
      x1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity;
    for (const z of w.lv.zone) {
      x0 = Math.min(x0, z.x - z.a);
      x1 = Math.max(x1, z.x + z.a);
      const b = z.t === "c" ? z.a : z.b;
      z0 = Math.min(z0, z.z - b);
      z1 = Math.max(z1, z.z + b);
    }
    for (const b of [...w.lv.balls, ...w.holes]) {
      const r = b.R || 0.8;
      x0 = Math.min(x0, b.x - r);
      x1 = Math.max(x1, b.x + r);
      z0 = Math.min(z0, b.z - r);
      z1 = Math.max(z1, b.z + r);
    }
    const top = mode === "play" ? 115 : mode === "home" ? 115 : 50,
      bot = mode === "play" ? 112 : mode === "home" ? 180 : 50;
    const usable = Math.max(H * 0.47, H - top - bot);
    const naturalHalfY = Math.max(
      ((z1 - z0 + 1.0) * H) / usable / 2,
      (x1 - x0 + 1.5) / ratio / 2,
      6.5,
    );
    const halfY = Math.min(
      naturalHalfY,
      (HX - Math.abs((x0 + x1) / 2) - 2) / ratio,
      HZ - Math.abs((z0 + z1) / 2 - GRID.cz) - 2,
    );
    this.half = [halfY * ratio, halfY];
    this.center = [(x0 + x1) / 2, (z0 + z1) / 2 + ((bot - top) * halfY) / H];
  },
  project(x, z) {
    return {
      x:
        (0.5 + (x - this.center[0]) / this.half[0] / 2) *
        this.canvas.clientWidth,
      y:
        (0.5 + (z - this.center[1]) / this.half[1] / 2) *
        this.canvas.clientHeight,
    };
  },
  unproject(x, y) {
    const b = this.canvas.getBoundingClientRect();
    return {
      x: this.center[0] + (((x - b.left) / b.width) * 2 - 1) * this.half[0],
      z: this.center[1] + (((y - b.top) / b.height) * 2 - 1) * this.half[1],
    };
  },
};
