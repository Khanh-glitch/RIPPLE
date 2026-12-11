import { createServer } from 'vite';

const camera=String.raw`
uniform vec4 uCinema;
vec4 cineClip(vec3 p,vec2 center,vec2 halfSize){
  float a=uCinema.x, e=uCinema.y, d=uCinema.z;
  float c=cos(a),s=sin(a),se=sin(e),ce=cos(e);
  vec2 q=p.xz-center;
  float side=c*q.x-s*q.y, f=s*q.x+c*q.y;
  float depth=max(.12,1.-(f*ce+p.y*se)/d);
  return vec4(side/halfSize.x,-(f*se-p.y*ce)/halfSize.y,clamp(depth-1.,-.86,.86)*depth,depth);
}
vec2 cineWater(vec2 ndc,vec2 center,vec2 halfSize){
  float a=uCinema.x,e=uCinema.y,d=uCinema.z;
  float h=ndc.y*halfSize.y;
  float f=h/max(.045,sin(e)+h*cos(e)/d);
  float side=ndc.x*halfSize.x*(1.-f*cos(e)/d);
  return center+vec2(cos(a)*side+sin(a)*f,-sin(a)*side+cos(a)*f);
}
vec3 cineEye(vec2 center){
  return vec3(center.x+uCinema.z*cos(uCinema.y)*sin(uCinema.x),uCinema.z*sin(uCinema.y),center.y+uCinema.z*cos(uCinema.y)*cos(uCinema.x));
}
`;
function hit(s,key,repl){
  if(!s.includes(key))throw Error('RIPPLE capture shader signature changed: '+key.slice(0,80));
  return s.replace(key,repl);
}
function shader(text){
  let s=text.replaceAll('uniform vec2 uCenter,uHalf;', 'uniform vec2 uCenter,uHalf;\n'+camera);
  s=hit(s,'vec2 p=uCenter+vec2((vUV.x*2.-1.)*uHalf.x,(1.-vUV.y*2.)*uHalf.y);',
    'vec2 screenUV=vec2(vUV.x*2.-1.,1.-vUV.y*2.); vec2 p=uCinema.w>0.?cineWater(screenUV,uCenter,uHalf):uCenter+screenUV*uHalf;');
  s=hit(s,'vec3 V=vec3(0,1,0);','vec3 V=uCinema.w>0.?normalize(cineEye(uCenter)-vec3(p.x,w.r,p.y)):vec3(0,1,0);');
  s=hit(s,'vec2 base=p-uCenter;','vec2 base=uCinema.w>0.?p:p-uCenter;');
  s=hit(s,'vec3 col=bed*vec3(.90,1.04,1.07);','vec3 col=bed*vec3(.90,1.04,1.07); if(uCinema.w>0.){ float edge=max(abs(base.x)/(texH/3.),abs(base.y)/(texH*.5)); float fog=smoothstep(.71,.96,edge); vec3 deep=mix(vec3(.043,.218,.267),vec3(.074,.34,.39),.44+.40*noise(p*.34)); col=mix(col,deep,fog); F=.0204+.9796*pow(1.-max(dot(N,V),0.),5.); }');
  s=hit(s,'  gl_Position=vec4((w.x-uCenter.x)/uHalf.x,-(w.z-uCenter.y-w.y*.38)/uHalf.y,-w.y*.05,1.);',
    '  gl_Position=uCinema.w>0.?cineClip(w,uCenter,uHalf):vec4((w.x-uCenter.x)/uHalf.x,-(w.z-uCenter.y-w.y*.38)/uHalf.y,-w.y*.05,1.);');
  s=hit(s,'uniform int uModel,uSymbol,uClip,uMat;', 'uniform int uModel,uSymbol,uClip,uMat;\nuniform vec2 uCenter;\n'+camera);
  s=hit(s,'view=vec3(0,1,0);','view=uCinema.w>0.?normalize(cineEye(uCenter)-vW):vec3(0,1,0);');
  s=hit(s,'  gl_PointSize=max(1.,aSize.x*uPx);\n  gl_Position=vec4((aPos.x-uCenter.x)/uHalf.x,-(aPos.z-uCenter.y-aPos.y*.38)/uHalf.y,-aPos.y*.05-.01,1.);',
    '  gl_Position=uCinema.w>0.?cineClip(aPos,uCenter,uHalf):vec4((aPos.x-uCenter.x)/uHalf.x,-(aPos.z-uCenter.y-aPos.y*.38)/uHalf.y,-aPos.y*.05-.01,1.);\n  gl_PointSize=max(1.,aSize.x*uPx/max(.4,gl_Position.w));');
  return s;
}
function renderer(s){
  s=hit(s,'const tiles = waterTiles(this.canvas.width, this.canvas.height, cam, this.half,',
   'const tiles = (window as any).__RIPPLE_CINEMA ? [{x:0,y:0,w:this.canvas.width,h:this.canvas.height,bodies:Array.from({length:bn},(_,i)=>i),holes:hs.map((_,i)=>i),rings:this.rings.map((_,i)=>i),terrain:breezy?ts.map((_,i)=>i):[]}] : waterTiles(this.canvas.width, this.canvas.height, cam, this.half,');
  for(const prog of ['wp','this.mp','this.bp','this.pp']){
    const head='g.uniform2fv(this.U('+prog+', "uHalf"), this.half);';
    s=hit(s,head,head+'\n    g.uniform4fv(this.U('+prog+', "uCinema"), (window as any).__RIPPLE_CINEMA || [0,0,0,0]);');
  }
  return s;
}
function flora(s){
  s=hit(s,'uniform vec2 uCenter,uHalf;','uniform vec2 uCenter,uHalf;\n'+camera);
  s=hit(s,'  gl_Position=vec4((w.x-uCenter.x)/uHalf.x,-(w.z-uCenter.y-w.y*.38)/uHalf.y,-w.y*.05,1.);','  gl_Position=uCinema.w>0.?cineClip(w,uCenter,uHalf):vec4((w.x-uCenter.x)/uHalf.x,-(w.z-uCenter.y-w.y*.38)/uHalf.y,-w.y*.05,1.);');
  return hit(s,'g.uniform2fv(this.U("uHalf"), half);','g.uniform2fv(this.U("uHalf"), half);\n    g.uniform4fv(this.U("uCinema"), (window as any).__RIPPLE_CINEMA || [0,0,0,0]);');
}
const port=Number(process.env.RIPPLE_CAPTURE_PORT||5210);
const server=await createServer({cacheDir:`../.ripple-capture-vite-${port}`,plugins:[{name:'ripple-offline-camera',enforce:'pre',transform(source,id){
  const src=source.replaceAll('\r\n','\n'), url=id.split('?')[0].replaceAll('\\','/');
  if(url.endsWith('/src/render/shaders.ts'))return shader(src);
  if(url.endsWith('/src/render/renderer.ts'))return renderer(src);
  if(url.endsWith('/src/render/flora.ts'))return flora(src);
}}],server:{host:'127.0.0.1',port,strictPort:true,watch:{ignored:['**/scripts/**']}}});
await server.listen();
