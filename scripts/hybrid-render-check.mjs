// Run in the Vite page: await (await import('/scripts/hybrid-render-check.mjs')).checkHybrid()
// Desktop WebGL validation; this does not emulate the iPhone 8 GPU.
export async function checkHybrid({ forceManual = false, frames = 60 } = {}) {
  const bounded = (promise, label, ms = 20000) => new Promise((resolve,reject) => {
    const timer=setTimeout(()=>reject(new Error(`Timed out: ${label}; visibility=${document.visibilityState}`)),ms);
    promise.then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});
  });
  const last = requestAnimationFrame(() => {});
  for (let i = 0; i <= last; i++) cancelAnimationFrame(i);
  const [{ PondRenderer }, { World }, { ALL_LEVELS }, { game }] = await Promise.all([
    import('/src/render/renderer.ts'), import('/src/engine/world.ts'),
    import('/src/engine/levels.ts'), import('/src/game.ts'),
  ]);
  const canvas = document.createElement('canvas'), overlay = document.createElement('canvas');
  Object.defineProperties(canvas, {clientWidth:{value:375}, clientHeight:{value:667}});
  const gl = canvas.getContext('webgl2', {alpha:false, antialias:true, powerPreference:'high-performance'});
  if (forceManual) {
    const getExtension = gl.getExtension.bind(gl);
    gl.getExtension = name => name === 'OES_texture_float_linear' ? null : getExtension(name);
  }
  const r = new PondRenderer(canvas, overlay), result = {forceManual, levels:[], recovery:null};
  const ready = async () => {
    const deadline = performance.now() + 20000;
    while (!r.bedReady) {
      if (r.recoveryError || performance.now() > deadline) throw new Error('GPU setup/recovery failed');
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  };
  const draw = async w => {
    const time = await bounded(new Promise(requestAnimationFrame),'animation frame',5000);
    w.advance(1/60); r.render(w,1/60,{...game.ui,mode:'play'},time/1000);
    if (r.blocked || gl.getError()) throw new Error('Blocked renderer or GL error');
    if (r.frameQueue.pending.length > 3) throw new Error('Unbounded GPU queue');
  };
  try {
    await ready();
    if (forceManual && r.linearField) throw new Error('Manual float path not selected');
    let w;
    for (let index = 11; index < 20; index++) {
      console.log(`Hybrid render: level ${index+1}, manual=${forceManual}`);
      w = new World(ALL_LEVELS[index],true,false,123); w.started = true; r.setWorld(w);
      for (const [i,kind] of ['sail','vane','drogue'].entries()) w.drop(kind,(i-1)*1.2,0,{y:.001});
      for (let frame = 0; frame < frames; frame++) await draw(w);
      // A full view must pack every blade, including all 45 extra cattail-head vertices.
      r.nature.setView(0,0,100,100);
      const expected = r.nature.clusters.reduce((n,c)=>n+c.blades.reduce((s,b)=>s+36+(b.head?45:0),0),0);
      const packed = r.nature.packFoliage(r.folData);
      if (packed !== expected) throw new Error(`Truncated vegetation: ${packed}/${expected}`);
      if (!r.flora?.active) throw new Error('Hybrid scenery was not rendered');
      result.levels.push({level:index+1,foliageVertices:packed,pending:r.frameQueue.pending.length,glError:0});
    }
    const flora = r.flora, ext = gl.getExtension('WEBGL_lose_context');
    if (!ext) throw new Error('Context loss extension unavailable');
    const lost = new Promise(resolve => canvas.addEventListener('webglcontextlost',resolve,{once:true}));
    ext.loseContext(); await bounded(lost,'context loss');
    // Chromium applies preventDefault after dispatch completes. A promise
    // continuation inside that dispatch cannot request restoration yet.
    await new Promise(resolve=>setTimeout(resolve,100));
    const restored = new Promise(resolve => canvas.addEventListener('webglcontextrestored',resolve,{once:true}));
    ext.restoreContext(); await bounded(restored,'context restoration'); await ready();
    for (let i=0;i<30;i++) await draw(w);
    if (r.flora === flora || !r.flora?.active || r.world !== w) throw new Error('Scenery/world recovery failed');
    result.recovery = {rebuiltScenery:true,preservedWorld:true,glError:0};
    return result;
  } finally { canvas.remove(); overlay.remove(); location.reload(); }
}
