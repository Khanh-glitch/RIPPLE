/* Drawing adapter only. Coordinates, scale, yaw, clipping, body selection and timing remain with the native renderer. */
const donor = require('toy-pack');
const {OBJECTS}=require('defs');
/* Per-world presentation only: do not add fields to Falling, Body or the save.
   Held and released toys share one screen lift, size, material and yaw. */
const flights=new WeakMap(), landings=new WeakMap();
const airRadius=k=>OBJECTS[k].r||(k==='bowling'?.55:.25);
function rememberThrow(w,f,pose) {
  const entry={...pose,x:f.x,z:f.z,first:null,contact:null};
  flights.set(f,entry);
  if(OBJECTS[f.kind].r){
    let list=landings.get(w);
    if(!list){list=new Map();landings.set(w,list)}
    list.set(f.id,entry);
  }
}
function startFlight(w,f) {
  let entry=flights.get(f);
  if(!entry){rememberThrow(w,f,{lift:39,yaw:0});entry=flights.get(f)}
  // The next RAF step has already advanced physics; its drawing is the
  // handoff frame. Normalize the remaining visual travel to the real impact.
  if(entry.first===null)entry.first=f.t;
  const p=Math.max(0,Math.min(1,(f.t-entry.first)/Math.max(.001,f.T-entry.first)));
  return {lift:entry.lift*(1-p*p),yaw:entry.yaw};
}
function landedPose(w,b,x,z,t) {
  const y=Math.atan2(b.vx||b.hx,b.vz||b.hz),list=landings.get(w),entry=list?.get(b.id);
  if(!entry)return {x,z,yaw:y};
  if(entry.contact===null)entry.contact=t;
  const elapsed=Math.max(0,t-entry.contact), f=Math.min(1,elapsed/.14);
  if(f===1){list.delete(b.id);return {x,z,yaw:y}}
  const d=Math.atan2(Math.sin(y-entry.yaw),Math.cos(y-entry.yaw));
  const p=Math.min(1,elapsed/.08), hold=1-p*p*(3-2*p);
  // A newly landed body can already move in the same physics step. Start
  // its first visible contact at the recorded impact; fade off that anchor.
  return {x:x+(entry.x-x)*hold,z:z+(entry.z-z)*hold,yaw:entry.yaw+d*(f*f*(3-2*f))};
}

const { inflateSync } = require('fflate');
const raw = str => inflateSync(Uint8Array.from(atob(str), c => c.charCodeAt(0)));
const images = new Map();

function createMesh(gl, program, vtk) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, raw(vtk.data), gl.STATIC_DRAW);
  for (const [name, count, type, offset] of [
    ['aPos',3,gl.SHORT,0], ['aNormal',3,gl.SHORT,6], ['aDonor',4,gl.UNSIGNED_BYTE,12],
  ]) {
    const i=gl.getAttribLocation(program,name);
    if(i<0) continue;
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,count,type,true,16,offset);
  }
  const ix = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ix);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, raw(vtk.indices), gl.STATIC_DRAW);
  return { vao, n:vtk.count, donor:true, long:vtk.long };
}
function install(Renderer, CanvasRenderer) {
  Renderer.prototype.toy = function(kind,x,y,z,r,t,yaw,clip) {
    if(!this.donorMeshes) this.donorMeshes = new Map();
    let m = this.donorMeshes.get(kind);
    if(!m){ const data=donor[kind]; if(!data)return; m=createMesh(this.gl,this.mp,data); this.donorMeshes.set(kind,m); }
    const s = r * 32767 / 16000;
    this.draw(m,[x,y,z],[s,s,s],[1,1,1],.65,yaw,-1,0,clip);
  };
  CanvasRenderer.prototype.toy = function(g,kind,x,y,r,yaw) {
    const im=images.get(kind);
    if(!im?.complete || !im.naturalWidth)return;
    g.save();g.translate(x,y);
    g.rotate(yaw-Math.PI/2);
    // Sprite is a top-down depth render of the same normalized donor geometry.
    const a=r/.33/2;
    g.drawImage(im,-a,-a,2*a,2*a);g.restore();
  };

  for(const Type of [Renderer,CanvasRenderer]) {
    Type.prototype.fallingToy=function(w,f,t){
      const pose=startFlight(w,f);
      this.airToy(w,f.kind,f.x,f.z,pose.lift,pose.yaw,t);
    };
  }
  Renderer.prototype.airToy=function(w,kind,x,z,lift,yaw,t){
    const scale=2*this.half[1]/Math.max(1,this.canvas.clientHeight);
    const y=w.water.sample(w.water.h,x,z)+.08+lift*scale*.7;
    const gl=this.gl,hadDepth=gl.isEnabled(gl.DEPTH_TEST);
    if(!hadDepth)gl.enable(gl.DEPTH_TEST);
    try { this.toy(kind,x,y,z-lift*scale,airRadius(kind),t,yaw,0); }
    finally { if(!hadDepth)gl.disable(gl.DEPTH_TEST); }
  };
  CanvasRenderer.prototype.airToy=function(w,kind,x,z,lift,yaw,t){
    const p=this.project(x,z),r=airRadius(kind)*this.canvas.clientWidth/(2*this.half[0]);
    this.toy(this.ctx,kind,p.x,p.y-lift,r,Math.PI/2-yaw);
  };
  for (const [kind,obj] of Object.entries(donor)) {
    const im=new Image(); im.src=obj.top; images.set(kind,im);
  }
}
module.exports={install,rememberThrow,landedPose};

