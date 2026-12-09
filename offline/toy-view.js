/* Drawing adapter only. Coordinates, scale, yaw, clipping, body selection and timing remain with the native renderer. */
const donor = require('toy-pack');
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
  for (const [kind,obj] of Object.entries(donor)) {
    const im=new Image(); im.src=obj.top; images.set(kind,im);
  }
}
module.exports={install};

