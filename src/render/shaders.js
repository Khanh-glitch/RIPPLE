// Water and mesh shaders use the simulation grid coordinates.
const { GRID, OX, OZ } = require("water");
const vertWater = `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUV;
void main(){
  vUV=aPos*.5+.5;
  gl_Position=vec4(aPos,0.96,1.);
}`;
const fragWater = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 outColor;
uniform sampler2D uField,uBed;
uniform vec2 uCenter,uHalf;
uniform float uTime;
uniform int uZN,uHN,uBN;
uniform vec4 uZones[3],uHoles[6],uBodies[32];
uniform vec2 uZR[3];
uniform vec3 uHC[6];
vec4 field(vec2 p){
  vec2 f=(p-vec2(${OX.toFixed(6)},${OZ.toFixed(6)}))/${GRID.dx.toFixed(7)};
  f=clamp(f,vec2(0),vec2(${GRID.nx - 1}.0,${GRID.nz - 1}.0)-.001);
  ivec2 i=ivec2(f);
  vec2 t=fract(f);
  return mix(mix(texelFetch(uField,i,0),texelFetch(uField,i+ivec2(1,0),0),t.x),mix(texelFetch(uField,i+ivec2(0,1),0),texelFetch(uField,i+ivec2(1,1),0),t.x),t.y);
}
float sdPrim(int i,vec2 p){
  vec4 z=uZones[i];
  vec2 d=p-z.xy;
  if(uZR[i].y<.5)return length(d)-z.z;
  vec2 q=abs(d)-(z.zw-uZR[i].x);
  return length(max(q,0.))+min(max(q.x,q.y),0.)-uZR[i].x;
}
float zone(vec2 p){
  float d=sdPrim(0,p);
  for (int i=1; i<3; i++) {
    if(i>=uZN)break;
    float e=sdPrim(i,p),h=max(.9-abs(d-e),0.)/.9;
    d=min(d,e)-h*h*.225;
  }
  return d;
}
float hash(vec2 p){
  return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
  vec2 p=uCenter+vec2((vUV.x*2.-1.)*uHalf.x,(1.-vUV.y*2.)*uHalf.y);
  vec4 w=field(p);
  float sd=zone(p);
  float depth=mix(.7,2.0,smoothstep(-.15,2.6,sd));
  vec2 idle=vec2(sin(p.y*3.+p.x*.8+uTime*.7),sin(p.x*2.6-p.y*.4-uTime*.52))*.019;
  idle*=1.+min(0.,w.a);
  vec2 grad=w.gb+idle;
  vec3 N=normalize(vec3(-grad.x,1.,-grad.y));
  vec3 sun=normalize(vec3(-.5,.82,-.35));
  vec3 r=reflect(vec3(0,-1,0),N);
  float F=.0204+.9796*pow(1.-max(N.y,0.),5.);
  vec2 fp=p+grad*.45*depth;
  float texH=max(20.55,max(uHalf.y*2.18,uHalf.x*3.27));
  vec2 uv=vec2(.5+(fp.x-uCenter.x)/(texH/1.5),.5+(fp.y-uCenter.y)/texH);
  vec3 bed=texture(uBed,clamp(uv,.001,.999)).rgb;
  vec3 col=bed*vec3(.91,1.05,1.06);
  float e=.21;
  float lap=(field(p+vec2(e,0)).g-field(p-vec2(e,0)).g+field(p+vec2(0,e)).b-field(p-vec2(0,e)).b)/(2.*e);
  float caustic=clamp(1.-lap*.32,.45,1.85);
  col*=caustic*(.96+.045*sin(p.x*6.+p.y*3.+uTime*.6));
  float deeper=smoothstep(.0,2.6,sd);
  col=mix(col,col*vec3(.50,.77,.86)+vec3(.007,.055,.073),deeper*.66);
  col=mix(col,vec3(.68,.85,.88),clamp(F*1.1,0.,.65));
  float spec=pow(max(dot(r,sun),0.),90.);
  col+=vec3(.91,.98,1.)*spec*.32;
  col+=vec3(.07,.12,.10)*max(w.r,0.)*.8;
  col*=1.+min(w.r,0.)*.28;
  // underwater cast shadows and waterline: generated from current physics positions, not static artwork
  for (int i=0; i<32; i++) {
    if(i>=uBN)break;
    vec4 b=uBodies[i];
    float d=length(p-(b.xy+vec2(.29,.26)));
    col*=1.-.44*b.w*(1.-smoothstep(b.z*.35,b.z*1.5,d));
    float m=abs(length(p-b.xy)-b.z*.96);
    col+=vec3(.55,.82,.84)*exp(-m*m*310.)*.19*b.w;
  }
  for (int i=0; i<6; i++) {
    if(i>=uHN)break;
    vec4 h=uHoles[i];
    vec2 d=p-h.xy;
    float q=length(d)/h.z;
    float swirl=sin(atan(d.y,d.x)*3.+q*9.-uTime*1.5);
    vec3 hole=mix(vec3(.011,.045,.058),uHC[i]*.33,.32+.15*swirl);
    hole*=.48+.52*smoothstep(.02,.9,q);
    col=mix(col,hole,1.-smoothstep(.86,.99,q));
  }
  // a subtle broken light contour marks the interaction area without physical walls
  float stripe=pow(.5+.5*sin(atan(p.y,p.x)*62.+length(p)*10.),2.);
  float line=exp(-sd*sd*2200.)*(.34+.24*stripe);
  col=mix(col,vec3(.89,1.,.91),line);
  col=mix(col,vec3(.94,.99,1.),smoothstep(.23,.85,w.a)*.60);
  float vign=1.-.24*pow(length((vUV-.5)*vec2(1.,.75))*1.2,2.);
  outColor=vec4(clamp(col*vign,0.,1.),1.);
}`;
const vertMesh = `#version 300 es
precision highp float;
in vec3 aPos,aNormal;
in vec3 aInstancePos,aInstanceScale,aInstanceColor,aInstanceAngles;
in vec2 aInstanceMaterial;
uniform highp int uInstanced;
out vec3 vInstanceColor;
out vec2 vInstanceMaterial;
in vec4 aDonor;
in float aRig;
uniform int uRigged;
uniform mat4 uRig[9];
out vec4 vDonor;
uniform vec3 uPos,uScale;
uniform vec2 uCenter,uHalf;
uniform float uYaw;
uniform vec2 uTilt;
out vec3 vN,vW,vLocal;
void main(){
  vec3 pos=uInstanced==1?aInstancePos:uPos,scale=uInstanced==1?aInstanceScale:uScale;
  float yaw=uInstanced==1?aInstanceAngles.x:uYaw;
  vec2 tilt=uInstanced==1?aInstanceAngles.yz:uTilt;
  vInstanceColor=aInstanceColor;
  vInstanceMaterial=aInstanceMaterial;
  float c=cos(yaw),s=sin(yaw);
  float cp=cos(tilt.x),sp=sin(tilt.x),cr=cos(tilt.y),sr=sin(tilt.y);
  mat3 m=mat3(c,0.,-s,0.,1.,0.,s,0.,c)*mat3(1.,0.,0.,0.,cp,sp,0.,-sp,cp)*mat3(cr,sr,0.,-sr,cr,0.,0.,0.,1.);
  vec3 local=aPos,normal=aNormal;
  if(uRigged==1){
    mat4 bone=uRig[int(aRig+.5)];
    local=(bone*vec4(aPos*(32767./16000.),1.)).xyz*(16000./32767.);
    normal=mat3(bone)*aNormal;
  }
  vec3 w=pos+m*(local*scale);
  vN=normalize(m*(normal/scale));
  vW=w;
  vLocal=aPos;
  vDonor=aDonor;
  gl_Position=vec4((w.x-uCenter.x)/uHalf.x,-(w.z-uCenter.y-w.y*.38)/uHalf.y,-w.y*.065,1.);
}`;
const fragMesh = `#version 300 es
precision highp float;
in vec3 vN,vW,vLocal;
in vec3 vInstanceColor;
in vec2 vInstanceMaterial;
uniform highp int uInstanced;
in vec4 vDonor;
out vec4 outColor;
uniform int uModel;
uniform vec3 uColor;
uniform float uWet,uGloss,uTier,uAlpha;
uniform int uSymbol,uClip;
uniform sampler2D uField;
float height(vec2 p){
  vec2 f=clamp((p-vec2(${OX.toFixed(6)},${OZ.toFixed(6)}))/${GRID.dx.toFixed(7)},vec2(0),vec2(${GRID.nx - 1}.0,${GRID.nz - 1}.0)-.001);
  ivec2 i=ivec2(f);
  vec2 t=fract(f);
  return mix(mix(texelFetch(uField,i,0).r,texelFetch(uField,i+ivec2(1,0),0).r,t.x),mix(texelFetch(uField,i+ivec2(0,1),0).r,texelFetch(uField,i+ivec2(1,1),0).r,t.x),t.y);
}
float sym(vec2 q){
  if(uSymbol==0){
    return 1.-smoothstep(.04,.09,max(abs(q.x)*1.72+q.y*.95,-q.y-.52)-.42);
  }
  if(uSymbol==1){
    float a=atan(q.y,q.x);
    float r=length(q);
    float rr=.53+.18*cos(a*5.+1.57);
    return 1.-smoothstep(rr-.035,rr+.025,r);
  }
  if(uSymbol==2)return 1.-smoothstep(.49,.55,max(abs(q.x),abs(q.y)));
  return 1.-smoothstep(.67,.73,abs(q.x)+abs(q.y));
}
void main(){
  float h=height(vW.xz);
  if(uClip==1&&vW.y<h-.035)discard;
  vec3 n=normalize(vN),sun=normalize(vec3(-.46,.86,-.38)),view=vec3(0,1,0);
  float nd=max(dot(n,sun),0.);
  vec3 base=uInstanced==1?vInstanceColor:(uModel==1?vDonor.rgb*uColor:uColor);
  float gloss=uInstanced==1?vInstanceMaterial.x:uGloss;
  if(uSymbol>=0&&vLocal.y>.65){
    vec2 q=vLocal.xz;
    float a=sym((q-vec2(0,-.12))*1.65);
    float pip=0.;
    for (int i=0; i<8; i++) {
      if(float(i)>=uTier)break;
      float px=(float(i)-(uTier-1.)*.5)*.15;
      pip=max(pip,1.-smoothstep(.035,.060,length(q-vec2(px,.42))));
    }
    base=mix(base,vec3(.99,.98,.91),max(a,pip)*.86);
  }
  float spec=pow(max(dot(n,normalize(sun+view)),0.),mix(20.,100.,uModel==1?vDonor.a:gloss));
  float sky=pow(max(dot(n,normalize(vec3(.65,.8,.2))),0.),9.);
  float rim=pow(1.-max(n.y,0.),2.4);
  vec3 col=base*(.45+.58*nd)+vec3(.75,.90,.94)*(sky*.14+rim*.11)+vec3(1.,.98,.88)*spec*(.18+.65*(uModel==1?vDonor.a:gloss));
  if(uClip==1)col*=.80+.20*smoothstep(0.,.16,vW.y-h);
  outColor=vec4(clamp(col,0.,1.),uInstanced==1?vInstanceMaterial.y:uAlpha);
}`;

module.exports = { vertWater, fragWater, vertMesh, fragMesh };
