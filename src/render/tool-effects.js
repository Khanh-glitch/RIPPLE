// Water flecks and wakes are presentation only. Active forces are read from the shared world.
const { TOOL_RULES: R, DT } = require("defs"),
  signals = require("tool-signals"),
  waterMotion = require("water-motion"),
  bombs = require("bomb-motion");
const TAU = Math.PI * 2,
  clamp = (x) => Math.max(0, Math.min(1, x)),
  rand = (n) => {
    const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
function install(root, renderer, tr) {
  const canvas = document.createElement("canvas");
  canvas.className = "tool-effects";
  canvas.setAttribute("aria-hidden", "true");
  root.append(canvas);
  const g = canvas.getContext("2d"),
    reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let world = null,
    last = 0,
    serial = 0,
    particles = [],
    bursts = [],
    combos = [],
    history = new Map(),
    recent = new Map(),
    credits = new Map(),
    trails = new Map(),
    cues = [],
    bombWater = {};
  function reset(w) {
    if (w === world) return;
    world = w;
    last = w?.clock || 0;
    serial = 0;
    particles = [];
    bursts = [];
    combos = [];
    history.clear();
    recent.clear();
    credits.clear();
    trails.clear();
  }
  function touch(w, id, kind, x, z) {
    const t = w.clock,
      key = id + ":" + kind,
      prev = recent.get(key);
    recent.set(key, t);
    let h = (history.get(id) || []).filter((v) => t - v.t < 4),
      other = h.findLast((v) => v.kind !== kind);
    if ((prev === undefined || t - prev > 0.65) && other) {
      const sig = id + ":" + [kind, other.kind].sort().join("+");
      if (t - (recent.get(sig) ?? -10) > 1.6) {
        combos.push({ id, kinds: [other.kind, kind], x, z, t });
        recent.set(sig, t);
      }
    }
    h = h.filter((v) => v.kind !== kind);
    h.push({ kind, x, z, t });
    history.set(id, h.slice(-3));
    combos = combos.slice(-12);
  }
  function spray(x, z, power, count = 7, color = "#e8fbf4") {
    for (let i = 0; i < count; i++) {
      const n = ++serial,
        a = rand(n) * TAU,
        s = power * (0.55 + rand(n + 7) * 0.5);
      particles.push({
        x: x + Math.cos(a) * 0.2,
        z: z + Math.sin(a) * 0.2,
        px: x,
        pz: z,
        vx: Math.cos(a) * s,
        vz: Math.sin(a) * s,
        age: 0,
        T: 0.35 + rand(n + 19) * 0.5,
        color,
        seed: n,
        type: "free",
      });
    }
  }
  function receive(w, e) {
    reset(w);
    waterMotion.receive(w, e);
    const t = w.clock,
      add = (kind, extra = {}) =>
        bursts.push({
          kind,
          x: e.x,
          z: e.z,
          t: Number.isFinite(e.tick) ? e.tick * DT : t,
          ...extra,
        });
    if (e.e === "toolforce") touch(w, e.id, e.kind, e.sx, e.sz);
    if (e.e === "bonk") {
      add("pebble", { T: 0.45, id: e.id });
      touch(w, e.id, "pebble", e.sx ?? e.x, e.sz ?? e.z);
      spray(e.x, e.z, 1.3, 5);
    }
    if (e.e === "explode") add("bomb", { T: 1.3 });
    if (e.e === "hop") {
      add("frog", { T: 0.8 });
      spray(e.x, e.z, 1.8, 7);
    }
    if (e.e === "squeeze") {
      add("sponge", { T: 0.8 });
      spray(e.x, e.z, 1.5 + e.charge * 1.5, 10 + Math.round(e.charge * 8));
    }
    if (e.e === "jump") {
      const b = w.bodies.find((b) => b.id === e.id);
      if (b)
        for (const side of [-1, 1])
          spray(
            e.x - b.hx * 0.2 - b.hz * side * 0.22,
            e.z - b.hz * 0.2 + b.hx * side * 0.22,
            0.65,
            2,
          );
    }
    if (e.e === "dry") add("empty", { T: 0.3 });
    if (e.e === "prime" && bombs.active(w).primes.some((v) => v.id === e.id))
      add("chain", { T: R.bomb.chain + 0.25 });
    if (e.e === "bounce") {
      add("duck", { T: 0.55, id: e.id });
      touch(w, e.id, "duck", e.sx, e.sz);
      spray(e.x, e.z, Math.min(1.5, Math.hypot(e.vx, e.vz) * 0.5), 4);
    }
    if (e.e === "merge") {
      const h = [
          ...(history.get(e.a) || []),
          ...(history.get(e.b) || []),
        ].filter((v) => t - v.t < 4),
        uniq = [...new Map(h.map((v) => [v.kind, v])).values()].slice(-3);
      history.set(e.id, uniq);
      if (uniq.length > 1)
        combos.push({
          id: e.id,
          kinds: uniq.map((v) => v.kind),
          x: e.x,
          z: e.z,
          t,
        });
    }
    bursts = bursts.slice(-32);
    particles = particles.slice(-160);
  }
  function draw(w, active, armed, aim, command, marks) {
    reset(w);
    canvas.hidden = !active;
    if (!active) return;
    const W = root.clientWidth,
      H = root.clientHeight,
      d = Math.min(devicePixelRatio || 1, 2),
      scale = W / (2 * renderer.half[0]),
      project = (x, z) => renderer.project(x, z),
      t = w.clock,
      dt = Math.max(0, Math.min(0.1, t - last));
    last = t;
    if (
      canvas.width !== Math.round(W * d) ||
      canvas.height !== Math.round(H * d)
    ) {
      canvas.width = Math.round(W * d);
      canvas.height = Math.round(H * d);
    }
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, W, H);
    g.lineCap = "round";
    cues = [];
    const cue = (kind, state) => cues.push({ kind, state });
    const thread = (
      x,
      z,
      tx,
      tz,
      alpha = 0.3,
      width = 0.8,
      bend = 0,
      color = "#e3f8ed",
    ) => {
      const p = project(x, z),
        q = project(tx, tz);
      g.save();
      g.globalAlpha = alpha;
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.quadraticCurveTo(
        (p.x + q.x) / 2 - (q.y - p.y) * bend,
        (p.y + q.y) / 2 + (q.x - p.x) * bend,
        q.x,
        q.y,
      );
      g.stroke();
      g.restore();
    };
    const glint = (x, z, size, alpha, color = "#e6fff5") => {
      const p = project(x, z);
      g.save();
      g.globalAlpha = alpha;
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(p.x, p.y, size, size * 0.45, -0.35, 0, TAU);
      g.fill();
      g.restore();
    };
    const waterPoint = (x, z, height) => {
      const p = project(x, z);
      return { x: p.x, y: p.y - height * scale * 0.38 };
    };
    bombWater = {
      blasts: 0,
      jets: 0,
      droplets: 0,
      foam: 0,
      transfers: 0,
      pushed: 0,
    };
    const liveBombs = bombs.active(w);
    for (const blast of liveBombs.blasts) {
      const p = project(blast.x, blast.z);
      const margin = R.bomb.radius * scale + 20;
      if (
        p.x < -margin ||
        p.x > W + margin ||
        p.y < -margin ||
        p.y > H + margin
      )
        continue;
      const age = t - blast.t;
      bombWater.blasts++;
      // Open, uneven ballistic sheets break into droplets; no radius contour is drawn.
      for (const jet of bombs.jets(blast, age, reduced.matches)) {
        const a = waterPoint(jet.start.x, jet.start.z, jet.start.height),
          m = waterPoint(jet.mid.x, jet.mid.z, jet.mid.height),
          b = waterPoint(jet.end.x, jet.end.z, jet.end.height),
          dx = b.x - a.x,
          dy = b.y - a.y,
          length = Math.hypot(dx, dy) || 1,
          nx = (-dy / length) * jet.width,
          ny = (dx / length) * jet.width;
        const sheen = g.createLinearGradient(a.x, a.y, b.x + 0.01, b.y + 0.01);
        sheen.addColorStop(0, "#c8f8ed00");
        sheen.addColorStop(0.3, "#def8ef");
        sheen.addColorStop(0.72, "#f2fff8");
        sheen.addColorStop(1, "#e6fff400");
        g.save();
        g.globalAlpha = jet.alpha * 0.8;
        g.fillStyle = sheen;
        g.beginPath();
        g.moveTo(a.x + nx * 0.45, a.y + ny * 0.45);
        g.quadraticCurveTo(m.x + nx, m.y + ny, b.x, b.y);
        g.quadraticCurveTo(
          m.x - nx * 0.55,
          m.y - ny * 0.55,
          a.x - nx * 0.3,
          a.y - ny * 0.3,
        );
        g.closePath();
        g.fill();
        g.restore();
        bombWater.jets++;
      }
      for (const drop of bombs.projectiles(blast, age, reduced.matches)) {
        if (drop.landed) {
          const h = w.water.sample(w.water.h, drop.x, drop.z),
            q = waterPoint(drop.x, drop.z, h);
          g.save();
          g.globalAlpha = drop.alpha;
          g.strokeStyle = "#dcf6e9";
          g.lineWidth = 0.8;
          g.beginPath();
          g.moveTo(q.x - 2, q.y);
          g.quadraticCurveTo(q.x, q.y - 1, q.x + 2.5, q.y + 0.5);
          g.stroke();
          g.restore();
          bombWater.foam++;
          continue;
        }
        const q = waterPoint(drop.x, drop.z, drop.height),
          a = waterPoint(drop.px, drop.pz, drop.ph);
        g.save();
        g.globalAlpha = drop.alpha;
        g.strokeStyle = "#eafff4";
        g.lineWidth = drop.size * 0.8;
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(q.x, q.y);
        g.stroke();
        g.fillStyle = "#f4fff9";
        g.beginPath();
        g.ellipse(q.x, q.y, drop.size, drop.size * 0.65, -0.45, 0, TAU);
        g.fill();
        g.restore();
        bombWater.droplets++;
      }
      if (age < 0.13) {
        for (let i = 0; i < 5; i++) {
          const angle = i * 2.4 + blast.seed,
            r = 0.08 + i * 0.035;
          glint(
            blast.x + Math.cos(angle) * r,
            blast.z + Math.sin(angle) * r,
            2.5 + i * 0.35,
            (1 - age / 0.13) * 0.35,
          );
        }
      }
    }
    for (const prime of liveBombs.primes)
      for (const drop of bombs.transfers(prime, t - prime.t)) {
        const q = waterPoint(drop.x, drop.z, drop.height);
        g.save();
        g.globalAlpha = drop.alpha;
        g.fillStyle = "#e3f9f0";
        g.beginPath();
        g.ellipse(q.x, q.y, 1.7, 0.8, -0.4, 0, TAU);
        g.fill();
        g.restore();
        bombWater.transfers++;
      }
    const emit = (key, x, z, r, rate, kind) => {
      const credit =
          (credits.get(key) || 0) + dt * rate * (reduced.matches ? 0.3 : 1),
        count = Math.min(4, Math.floor(credit));
      credits.set(key, credit - count);
      for (let i = 0; i < count; i++) {
        const n = ++serial,
          a = rand(n) * TAU,
          rad = r * (0.42 + rand(n + 3) * 0.48),
          px = x + Math.cos(a) * rad,
          pz = z + Math.sin(a) * rad;
        particles.push({
          x: px,
          z: pz,
          px,
          pz,
          vx: 0,
          vz: 0,
          age: 0,
          T: kind === "sponge" ? 1.4 : 1,
          tx: x,
          tz: z,
          inner: kind === "sponge" ? 0.5 : 0.12,
          color: "#def5e9",
          seed: n,
          type: kind,
        });
      }
    };
    const wake = (b, strength = 1, reach = 0.2) => {
      const speed = Math.hypot(b.vx, b.vz);
      if (speed < 0.1) return;
      const ux = b.vx / speed,
        uz = b.vz / speed;
      for (const side of [-1, 1])
        thread(
          b.x - ux * b.r * 0.2 - uz * side * b.r * 0.8,
          b.z - uz * b.r * 0.2 + ux * side * b.r * 0.8,
          b.x -
            ux * (b.r + 0.2 + Math.min(speed, 3) * reach) -
            uz * side * (b.r + 0.12),
          b.z -
            uz * (b.r + 0.2 + Math.min(speed, 3) * reach) +
            ux * side * (b.r + 0.12),
          strength * 0.35,
          0.8,
          side * 0.12,
        );
    };
    for (const b of w.bodies) {
      if (b.dead || b.sink || b.kind === "ball") continue;
      if (b.kind === "duck") {
        cue("duck", b.anchored ? "anchored" : "free");
        if (!b.anchored) wake(b, 0.7);
      }
      if (b.kind === "sponge") {
        cue("sponge", b.release > 0 ? "release" : "absorb");
        const energy = waterMotion.energy(w, b);
        if (b.release <= 0 && energy > 0.012) {
          cue("sponge", "charging");
          emit(
            "s" + b.id,
            b.x,
            b.z,
            R.sponge.radius,
            12 + energy * 16,
            "sponge",
          );
        }
      }
      if (b.kind === "bomb") {
        const motion = waterMotion.bodyPose(w, b);
        cue("bomb", b.fuse <= R.bomb.chain ? "chain" : "fuse");
        if (motion.stage !== "fuse") cue("bomb", motion.stage);
        glint(
          b.x + (motion.offsetX || 0) - motion.roll * b.r * 2,
          b.z + (motion.offsetZ || 0) - b.r * 1.03,
          1 + motion.knotGlow * 0.65,
          0.2 + motion.knotGlow * 0.45,
          "#ffdb9a",
        );
        for (const o of w.bodies)
          if (
            o.id > b.id &&
            !o.dead &&
            o.kind === "bomb" &&
            Math.hypot(o.x - b.x, o.z - b.z) < R.bomb.radius
          )
            cue("bomb", "chain-link");
      }
      if (b.kind === "fish") {
        const motion = waterMotion.bodyPose(w, b),
          side = -Math.sin(motion.tail || 0) * 0.18;
        cue("fish", "motor");
        if (motion.pushing) cue("fish", "pushing");
        wake(b, 0.65 + motion.effort * 0.65);
        emit(
          "fish" + b.id,
          b.x - b.hx * b.r - b.hz * side,
          b.z - b.hz * b.r + b.hx * side,
          0.12,
          5 + motion.effort * 12,
          "fish",
        );
      }
      if (b.kind === "frog") {
        cue("frog", "route");
        cue("frog", waterMotion.bodyPose(w, b).stage);
      }
    }
    for (const f of w.fields) {
      cue("bowling", f.burst ? "settle" : "gather");
      if (!f.burst)
        emit(
          "b" + Math.round((t - f.age) * 60) + ":" + f.x + ":" + f.z,
          f.x,
          f.z,
          R.bowling.radius,
          26,
          "bowling",
        );
    }
    for (const v of signals.interactions(w)) {
      cue(v.kind, v.kind === "sponge" ? "braking" : "force");
      touch(w, v.target, v.kind, v.x, v.z);
      const b = w.bodies.find((b) => b.id === v.target);
      if (b) wake(b, v.kind === "sponge" ? 0.4 : 0.85);
    }
    for (const p of particles) {
      if (dt > 0) {
        p.px = p.x;
        p.pz = p.z;
        p.age += dt;
        if (p.type === "sponge" || p.type === "bowling") {
          const dx = p.tx - p.x,
            dz = p.tz - p.z,
            distance = Math.hypot(dx, dz) || 1,
            speed =
              (p.type === "sponge" ? 1.6 : 2.8) * (1 + 0.2 * Math.sin(p.seed));
          p.vx = (dx / distance) * speed;
          p.vz = (dz / distance) * speed;
          if (distance < p.inner + 0.04) p.age = p.T;
        } else {
          const damp = Math.exp(-dt * (p.type === "fish" ? 3 : 2));
          p.vx *= damp;
          p.vz *= damp;
        }
        const gx = w.water.sample(w.water.gx, p.x, p.z),
          gz = w.water.sample(w.water.gz, p.x, p.z);
        p.x += (p.vx - gx * 0.12) * dt;
        p.z += (p.vz - gz * 0.12) * dt;
      }
      const life = clamp(p.age / p.T),
        opacity =
          Math.sin(Math.PI * life) * 0.48 * (reduced.matches ? 0.55 : 1),
        speed = Math.hypot(p.vx, p.vz),
        length = 0.12 + Math.min(speed, 3) * 0.085;
      const dx = speed > 0.01 ? p.vx / speed : Math.cos(p.seed),
        dz = speed > 0.01 ? p.vz / speed : Math.sin(p.seed);
      thread(
        p.x - dx * length,
        p.z - dz * length,
        p.x,
        p.z,
        opacity,
        0.65 + rand(p.seed) * 0.55,
        0.12 * Math.sin(p.seed),
        p.color,
      );
      if (rand(p.seed) > 0.75) glint(p.x, p.z, 0.8, opacity * 0.6);
    }
    particles = particles.filter((p) => p.age < p.T).slice(-160);
    // Real trajectories leave a short water wake, instead of force vectors painted on balls.
    for (const b of w.aliveBalls()) {
      const boost = bombs.wake(w, b.id),
        keep = 0.28 + boost * 0.35;
      let trail = trails.get(b.id) || [];
      if (dt > 0 && Math.hypot(b.vx, b.vz) > 0.15)
        trail.push({ x: b.x, z: b.z, t });
      trail = trail
        .filter((p) => t - p.t < keep)
        .slice(boost > 0.05 ? -28 : -9);
      trails.set(b.id, trail);
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1],
          c = trail[i];
        thread(
          a.x,
          a.z,
          c.x,
          c.z,
          (1 - (t - c.t) / keep) * (0.12 + boost * 0.26),
          0.65 + boost * 0.5,
        );
      }
      if (boost > 0.03) {
        bombWater.pushed++;
        wake(b, 0.45 + boost * 0.6, 0.055);
        const speed = Math.hypot(b.vx, b.vz);
        if (speed > 0.2)
          emit(
            "blast" + b.id,
            b.x - (b.vx / speed) * b.r,
            b.z - (b.vz / speed) * b.r,
            0.15,
            boost * 15,
            "blastWake",
          );
      }
    }
    bursts = bursts.filter((e) => t - e.t < e.T);
    for (const e of bursts) {
      if (["bomb", "frog", "sponge"].includes(e.kind)) cue(e.kind, "pulse");
      else if (e.kind === "pebble") cue("pebble", "strike");
      else if (e.kind === "duck") cue("duck", "bounce");
      else if (e.kind === "chain") cue("bomb", "ignite");
    }
    combos = combos.filter((e) => t - e.t < 1.3);
    for (const e of combos) cue("combination", e.kinds.join("+"));
    // Sparse guidance only while the player is aiming or issuing a route command.
    const route = (b, goal) => {
      let x = b.air ? b.tx : b.x,
        z = b.air ? b.tz : b.z;
      const n = R.frog.hops - b.hops - (b.air ? 1 : 0),
        dx = goal.x - x,
        dz = goal.z - z,
        distance = Math.hypot(dx, dz) || 1,
        step = Math.min(R.frog.jump, distance / Math.max(1, n));
      for (let i = 0; i < n; i++) {
        const tx = x + (dx / distance) * step,
          tz = z + (dz / distance) * step;
        thread(x, z, tx, tz, 0.35, 0.8, 0.18);
        glint(tx, tz, 1.5, 0.7);
        x = tx;
        z = tz;
      }
    };
    if (command) {
      const b = w.bodies.find((b) => b.id === command.id && !b.dead);
      if (b && command.point) {
        if (b.kind === "frog") route(b, command.point);
        else thread(b.x, b.z, command.point.x, command.point.z, 0.45, 1);
      }
    }
    for (const mark of marks || []) glint(mark.x, mark.z, 2, 0.75, "#fff3c7");
    if (aim) {
      const v = signals.preview(w, aim.kind, aim.x, aim.z),
        { plan } = v;
      cue(v.kind, "preview");
      for (const b of v.targets) glint(b.x, b.z - b.r, 1.5, 0.5);
      if (v.kind === "pebble" && v.targets[0])
        thread(v.x, v.z, v.targets[0].x, v.targets[0].z, 0.5, 1);
      if (v.kind === "fish")
        thread(v.x, v.z, v.x + plan.hx * 1.6, v.z + plan.hz * 1.6, 0.5, 1);
      if (v.kind === "frog")
        route(
          { x: v.x, z: v.z, hops: 0, air: false },
          { x: plan.goalX, z: plan.goalZ },
        );
      for (const b of v.targets)
        if (
          (history.get(b.id) || []).some(
            (s) => s.kind !== v.kind && t - s.t < 3,
          )
        )
          cue("combination", "preview");
    }
    if (dt) {
      for (const [id, h] of history)
        if (!h.some((v) => t - v.t < 5)) history.delete(id);
      for (const [id, trail] of trails)
        if (!w.bodies.some((b) => b.id === id && !b.dead)) trails.delete(id);
      if (recent.size > 512)
        for (const [key, time] of recent) if (t - time > 6) recent.delete(key);
      if (credits.size > 128) credits.clear();
    }
  }
  draw.receive = receive;
  draw.inspect = () => ({
    cues: cues.map((v) => ({ ...v })),
    bursts: bursts.length,
    combinations: combos.length,
    particles: particles.length,
    rangeRings: 0,
    forceArrows: 0,
    bombWater: { ...bombWater },
  });
  return draw;
}
module.exports = { install };
