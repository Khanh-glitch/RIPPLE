// Run in the Vite page console: await (await import('/scripts/gpu-check.mjs')).checkGpu()
// Prepare with node scripts/prepare-gpu-baseline.mjs first.
export async function checkGpu({ width = 640, height = 960, levels = null, samples = 12, forceManual = false, ticks = 360 } = {}) {
  const { game } = await import('/src/game.ts');
  // Vite HMR can retain another timestamped Game module. Stop all page rAF
  // callbacks so the visible pond cannot compete with the measured contexts.
  const lastRaf = requestAnimationFrame(() => {});
  for (let i = 0; i <= lastRaf; i++) cancelAnimationFrame(i);
  const { PondRenderer: Before } = await import('/src/render/renderer-baseline.ts');
  const { PondRenderer: After } = await import('/src/render/renderer.ts');
  const { World } = await import('/src/engine/world.ts');
  const { ALL_LEVELS } = await import('/src/engine/levels.ts');
  const make = (Type) => {
    const c = document.createElement('canvas'), o = document.createElement('canvas');
    Object.defineProperties(c, { clientWidth: { value: width }, clientHeight: { value: height } });
    if (forceManual) {
      const gl = c.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
      const getExtension = gl.getExtension.bind(gl);
      gl.getExtension = name => name === 'OES_texture_float_linear' ? null : getExtension(name);
    }
    const r = new Type(c, o);
    // Serial GPU timing/pixel reads drain work explicitly in this check.
    if (r.frameQueue) {
      r.frameQueue.canSubmit = () => true;
      r.frameQueue.afterSubmit = () => {};
    }
    return r;
  };
  const before = make(Before), after = make(After);
  const originalRandom = Math.random;
  const seed = () => { let s = 1234; Math.random = () => ((s = Math.imul(s, 1664525) + 1013904223 >>> 0) / 4294967296); };
  const result = { width, height, dpr: devicePixelRatio, forceManual, ticks, gpu: '', levels: [] };
  try {
    while (!before.bedReady || !after.bedReady) await new Promise(r => setTimeout(r, 10));
    const debug = after.g.getExtension('WEBGL_debug_renderer_info');
    result.gpu = debug ? after.g.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unavailable';
    for (const idx of levels || ALL_LEVELS.map((_, i) => i)) {
      seed();
      const w = new World(ALL_LEVELS[idx]); w.started = true;
      for (let i = 0; i < ticks; i++) { w.step(); w.events = []; }
      const pixels = [], timing = [], cpu = [], gpuTimes = [[], []], cpuTimes = [[], []];
      for (const r of [before, after]) {
        r.setWorld(w); r.holeOpen = w.holes.map(() => 1);
        r.rings = [{ x: 1, z: 1, t: .5, s: .7 }, { x: -2, z: -1, t: .1, s: 1 }];
        const g = r.g;
        for (let i = 0; i < 8; i++) { seed(); r.render(w, 0, { ...game.ui, mode: 'play' }, 42); g.finish(); }
      }
      // Alternate pair order to balance clock/thermal changes on integrated GPUs.
      for (let i = 0; i < samples; i++) {
        for (const j of i % 2 ? [1, 0] : [0, 1]) {
          const r = [before, after][j], g = r.g, ext = g.getExtension('EXT_disjoint_timer_query_webgl2');
          const q = ext && g.createQuery();
          if (q) g.beginQuery(ext.TIME_ELAPSED_EXT, q);
          seed(); const t = performance.now();
          r.render(w, 0, { ...game.ui, mode: 'play' }, 42);
          cpuTimes[j].push(performance.now() - t);
          if (q) g.endQuery(ext.TIME_ELAPSED_EXT);
          g.flush();
          if (q) {
            while (!g.getQueryParameter(q, g.QUERY_RESULT_AVAILABLE)) await new Promise(r => setTimeout(r, 2));
            if (!g.getParameter(ext.GPU_DISJOINT_EXT)) gpuTimes[j].push(g.getQueryParameter(q, g.QUERY_RESULT) / 1e6);
            g.deleteQuery(q);
          }
        }
      }
      for (const [j, r] of [before, after].entries()) {
        const g = r.g;
        const p = new Uint8Array(r.canvas.width * r.canvas.height * 4);
        g.readPixels(0, 0, r.canvas.width, r.canvas.height, g.RGBA, g.UNSIGNED_BYTE, p);
        if (g.getError() !== g.NO_ERROR) throw new Error(`GL error at level ${idx + 1}`);
        pixels.push(p);
        timing.push(gpuTimes[j].sort((a, b) => a - b)[gpuTimes[j].length >> 1] ?? null);
        cpu.push(cpuTimes[j].sort((a, b) => a - b)[cpuTimes[j].length >> 1]);
      }
      let max = 0, differing = 0;
      for (let i = 0; i < pixels[0].length; i++) {
        const d = Math.abs(pixels[0][i] - pixels[1][i]); max = Math.max(max, d); if (d) differing++;
      }
      result.levels.push({ level: idx + 1, maxChannelDifference: max, differingChannels: differing,
        totalChannels: pixels[0].length, gpuMs: timing, cpuMs: cpu });
    }
    return result;
  } finally {
    Math.random = originalRandom;
    for (const r of [before, after]) r.g.getExtension('WEBGL_lose_context')?.loseContext();
    // These are deliberately discarded test contexts, not a recovery failure.
    location.reload();
  }
}
