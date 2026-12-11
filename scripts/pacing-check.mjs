// Prepare: node scripts/prepare-gpu-baseline.mjs 5388241
// In the foreground Vite page: await (await import('/scripts/pacing-check.mjs')).checkPacing()
export async function checkPacing({ callbacks = 300, width = 640, height = 960 } = {}) {
  if (document.hidden) throw new Error('Bring this tab to the foreground before measuring rAF');
  const last = requestAnimationFrame(() => {});
  for (let i = 0; i <= last; i++) cancelAnimationFrame(i);
  const { game } = await import('/src/game.ts');
  const { PondRenderer: Before } = await import('/src/render/renderer-baseline.ts');
  const { PondRenderer: After } = await import('/src/render/renderer.ts');
  const { World } = await import('/src/engine/world.ts');
  const { ALL_LEVELS } = await import('/src/engine/levels.ts');
  const renderers = [], nodes = [], results = [];
  try {
    for (const mode of ['before-ch2', 'fixed']) {
      const c = document.createElement('canvas'), o = document.createElement('canvas');
      for (const el of [c, o]) {
        el.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:${height}px;z-index:999`;
        document.body.appendChild(el); nodes.push(el);
      }
      const r = new (mode === 'before-ch2' ? Before : After)(c, o); renderers.push(r);
      const deadline = performance.now() + 10000;
      while (!r.bedReady) {
        if (performance.now() > deadline || r.lost) throw new Error('Renderer did not become ready');
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      const w = new World(ALL_LEVELS[0]); r.setWorld(w); w.started = true;
      for (let i = 0; i < 360; i++) { w.step(); w.events = []; }
      const ui = { ...game.ui, mode: 'play' };
      for (let i = 0; i < 30; i++) r.render(w, 0, ui, (await new Promise(requestAnimationFrame)) / 1000);
      const start = performance.now(), submitted = r.framesSubmitted || 0, deferred = r.framesDeferred || 0;
      for (let i = 0; i < callbacks; i++) r.render(w, 0, ui, (await new Promise(requestAnimationFrame)) / 1000);
      const seconds = (performance.now() - start) / 1000;
      const frames = mode === 'before-ch2' ? callbacks : r.framesSubmitted - submitted;
      results.push({ mode, seconds, frames, fps: frames / seconds, deferred: (r.framesDeferred || 0) - deferred,
        pixels: [c.width, c.height], glError: r.g.getError() });
      c.remove(); o.remove();
    }
    return results;
  } finally {
    for (const el of nodes) el.remove();
    for (const r of renderers) r.g.getExtension('WEBGL_lose_context')?.loseContext();
    location.reload();
  }
}
