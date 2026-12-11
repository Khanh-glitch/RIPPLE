// Browser check of filtering capability failures and repeated Crosswind entry.
// This exercises Safari's fallback path on the available GPU; it is not an iOS simulator.
export async function checkSafariPaths({ entries = 12, frames = 120 } = {}) {
  if (document.hidden) throw new Error('Bring this tab to the foreground');
  const last = requestAnimationFrame(() => {});
  for (let i = 0; i <= last; i++) cancelAnimationFrame(i);
  const { supportsFloatFiltering } = await import('/src/render/float-filter.ts');
  const { PondRenderer } = await import('/src/render/renderer.ts');
  const { World } = await import('/src/engine/world.ts');
  const { ALL_LEVELS } = await import('/src/engine/levels.ts');
  const { game } = await import('/src/game.ts');
  const canvas = document.createElement('canvas'), overlay = document.createElement('canvas');
  for (const c of [canvas, overlay]) {
    c.style.cssText = 'position:fixed;inset:0;width:375px;height:667px;z-index:999'; document.body.appendChild(c);
  }
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
  const native = supportsFloatFiltering(gl), texParameteri = gl.texParameteri.bind(gl), getExtension = gl.getExtension.bind(gl);
  gl.texParameteri = (target, parameter, value) => texParameteri(target, parameter, value === gl.LINEAR ? gl.NEAREST : value);
  const falselyAdvertised = supportsFloatFiltering(gl);
  gl.texParameteri = texParameteri;
  gl.getExtension = name => name === 'OES_texture_float_linear' ? null : getExtension(name);
  const unavailable = supportsFloatFiltering(gl);
  if (falselyAdvertised || unavailable) throw new Error('Accepted an unsupported filtering path');
  const r = new PondRenderer(canvas, overlay);
  let losses = 0;
  canvas.addEventListener('webglcontextlost', () => losses++);
  const result = { native, falselyAdvertised, unavailable, manualSelected: !r.linearField, losses: 0, entries: [] };
  try {
    const deadline = performance.now() + 10000;
    while (!r.bedReady) {
      if (r.blocked || performance.now() > deadline) throw new Error('Renderer failed to become ready');
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    for (let entry = 0; entry < entries; entry++) {
      const w = new World(ALL_LEVELS[16]); w.started = true; r.setWorld(w);
      const start = performance.now(), submitted = r.framesSubmitted, deferred = r.framesDeferred;
      for (let frame = 0; frame < frames; frame++) {
        const time = await new Promise(requestAnimationFrame);
        w.advance(1 / 60);
        if (frame % 30 === 0) w.tap((frame % 5) - 2, -2);
        r.render(w, 1 / 60, { ...game.ui, mode: 'play' }, time / 1000);
        if (r.blocked) throw new Error(`Context blocked during entry ${entry + 1}`);
      }
      const error = gl.getError();
      if (error) throw new Error(`WebGL error ${error} at entry ${entry + 1}`);
      result.entries.push({ entry: entry + 1, seconds: (performance.now() - start) / 1000,
        submitted: r.framesSubmitted - submitted, deferred: r.framesDeferred - deferred,
        pending: r.frameQueue.pending.length, slots: r.fieldSlots.length, glError: error });
    }
    result.losses = losses; return result;
  } finally { canvas.remove(); overlay.remove(); location.reload(); }
}
