/* View-only pointer gesture for the native tray. The caller owns actual placement. */
function installToyDrag({root,ui,canvas,world,renderer,enabled,drop,asset,translate,objects}) {
  const preview=document.createElement('div');
  preview.className='drag-preview';
  preview.hidden=true;
  preview.setAttribute('aria-hidden','true');
  preview.innerHTML='<span class="drag-target"></span><span class="drag-stem"></span><img class="drag-model" alt="" draggable="false"><span class="drag-message"></span>';
  root.append(preview);
  const image=preview.querySelector('img'),message=preview.querySelector('.drag-message');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let held=null,suppressed=null;

  function stop(suppress=false) {
    if(!held)return;
    const {source,id}=held;
    held=null;
    preview.hidden=true;
    preview.removeAttribute('data-mesh');
    source.classList.remove('drag-source');
    if(suppress)suppressed={source,id,when:performance.now()};
    if(source.hasPointerCapture(id))source.releasePointerCapture(id);
  }
  const cancel=()=>stop(true);

  function candidate(x,y) {
    // Actual hit-testing ignores pointer capture and the non-interactive preview.
    if(document.elementFromPoint(x,y)!==canvas)return null;
    const footer=ui.querySelector('.gamefooter').getBoundingClientRect();
    if(y>=footer.top&&x>=footer.left&&x<footer.right)return null;
    const p=renderer().unproject(x,y),w=world(),kind=held.kind;
    // Keep preview and release consistent with World's native drop gate.
    // canAct is an ordinary method of the standalone compiled engine.
    return w.canAct(p.x,p.z)&&w.lv.objects.includes(kind)&&w.coins>=objects[kind].cost?p:null;
  }

  function positionPreview(x,y) {
    const rect=root.getBoundingClientRect(),px=x-rect.left,py=y-rect.top;
    const dx=Math.max(31,Math.min(rect.width-31,px))-px;
    const lift=held.touch?55:42;
    const dy=(py<lift+29?Math.min(rect.height-28,py+lift):py-lift)-py;
    held.x=x;held.y=y;held.modelX=x+dx;held.modelY=y+dy;
    held.valid=!!candidate(x,y);
    preview.style.transform=`translate3d(${px}px,${py}px,0)`;
    preview.style.setProperty('--dx',dx+'px');
    preview.style.setProperty('--dy',dy+'px');
    preview.dataset.valid=String(held.valid);
    message.textContent=held.valid?translate('Release to place','Thả để đặt'):translate('Cannot place here','Không đặt được ở đây');
  }

  window.addEventListener('pointerdown',e=>{
    // The next physical press cannot be the compatibility click from our last drag.
    if(suppressed?.id===e.pointerId||e.isPrimary)suppressed=null;
    if(held||!e.isPrimary||e.button!==0||!enabled())return;
    const source=e.target.closest?.('.trayitem[data-action^="arm:"]');
    if(!source||!ui.contains(source)||source.disabled)return;
    held={id:e.pointerId,source,kind:source.dataset.action.slice(4),startX:e.clientX,startY:e.clientY,touch:e.pointerType!=='mouse',active:false,world:world()};
  },{capture:true,passive:true});
  window.addEventListener('pointermove',e=>{
    if(!held||held.id!==e.pointerId)return;
    if(!e.buttons||!enabled()||held.world!==world())return cancel();
    if(!held.active) {
      if(Math.hypot(e.clientX-held.startX,e.clientY-held.startY)<(held.touch?9:6))return;
      try { held.source.setPointerCapture(e.pointerId); } catch { return cancel(); }
      held.active=true;
      held.source.classList.add('drag-source');
      image.src=asset(held.kind);
      preview.hidden=false;
    }
    positionPreview(e.clientX,e.clientY);
  },{passive:true});
  window.addEventListener('pointerup',e=>{
    const h=held;
    if(!h||h.id!==e.pointerId)return;
    if(!h.active)return stop(Math.hypot(e.clientX-h.startX,e.clientY-h.startY)>=(h.touch?9:6));
    const p=enabled()&&h.world===world()?candidate(e.clientX,e.clientY):null;
    stop(true);
    if(p)drop(h.kind,p);
  });
  window.addEventListener('lostpointercapture',e=>{if(held?.id===e.pointerId&&e.target===held.source)cancel();},true);
  // A cancel targeting another element can arrive before a mouse press acquires capture.
  window.addEventListener('pointercancel',e=>{if(held?.id===e.pointerId)cancel();},true);
  document.addEventListener('click',e=>{
    // Keyboard activation has detail=0 and must keep the original tray controls usable.
    if(!suppressed||e.detail===0||!suppressed.source.contains(e.target))return;
    if(performance.now()-suppressed.when<800&&(e.pointerId===undefined||e.pointerId===suppressed.id)){e.preventDefault();e.stopImmediatePropagation();}
    suppressed=null;
  },true);
  document.addEventListener('dragstart',e=>{if(ui.contains(e.target)&&e.target.closest('.trayitem'))e.preventDefault();});
  for(const type of ['blur','pagehide','resize'])window.addEventListener(type,cancel);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
  window.addEventListener('keydown',e=>{if(held?.active&&e.key==='Escape')cancel();});

  return {
    cancel,
    active:()=>!!held?.active,
    draw(time) {
      if(!held)return;
      if(!enabled()||held.world!==world()||held.source.disabled)return cancel();
      if(!held.active)return;
      const r=renderer(),gl=r.kind==='webgl2'?r.gl:null;
      // Draw the real donor geometry on the original renderer when its anchor
      // is visible. When it would hide behind HUD (or on Canvas2D), the
      // held item uses the same mesh's baked beauty angle.
      const useMesh=!!(gl&&r.drawU&&!gl.isContextLost()&&document.elementFromPoint(held.modelX,held.modelY)===canvas);
      preview.toggleAttribute('data-mesh',useMesh);
      if(!useMesh)return;
      const p=r.unproject(held.modelX,held.modelY);
      const halfWidth=Math.max(1,canvas.clientWidth);
      const yaw=reduced.matches?-.4:-.4+Math.sin(time*3.6)*.25;
      gl.enable(gl.DEPTH_TEST);
      try { r.toy(held.kind,p.x,3,p.z,23*2*r.half[0]/halfWidth,time,yaw,0); }
      finally { gl.disable(gl.DEPTH_TEST); }
    },
  };
}
module.exports={installToyDrag};
