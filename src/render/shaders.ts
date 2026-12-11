import { GRID, OX, OZ } from "../engine/water";
import { WIND_H, WIND_W, WIND_Z0 } from "../engine/wind";

const FIELD_FN = `
vec4 field(vec2 p){
  vec2 f=(p-vec2(${OX.toFixed(6)},${OZ.toFixed(6)}))/${GRID.dx.toFixed(7)};
  f=clamp(f,vec2(0),vec2(${GRID.nx - 1}.0,${GRID.nz - 1}.0)-.001);
#ifdef RIPPLE_FLOAT_LINEAR
  return texture(uField,(f+vec2(.5))/vec2(${GRID.nx}.0,${GRID.nz}.0));
#else
  ivec2 i=ivec2(f);
  vec2 t=fract(f);
  return mix(mix(texelFetch(uField,i,0),texelFetch(uField,i+ivec2(1,0),0),t.x),mix(texelFetch(uField,i+ivec2(0,1),0),texelFetch(uField,i+ivec2(1,1),0),t.x),t.y);
#endif
}`;

export const vertWater = `#version 300 es
precision highp float;
layout(location=0) in vec2 aPos;
out vec2 vUV;
void main(){ vUV=aPos*.5+.5; gl_Position=vec4(aPos,0.96,1.); }`;

export const fragWater = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 outColor;
uniform highp sampler2D uField;
uniform sampler2D uBed;
uniform vec2 uCenter,uHalf;
uniform float uTime,uCalm;
uniform int uZN,uHN,uBN,uRN;
uniform vec4 uZones[3],uHoles[6],uBodies[40],uRings[16];
#ifdef RIPPLE_BREEZE
uniform highp sampler2D uWind;
uniform float uWindOn;
uniform int uTN;
uniform vec4 uTer[8];
#endif
uniform float uLift[40],uHoleOpen[6];
uniform vec2 uZR[3];
uniform vec3 uHC[6];
${FIELD_FN}
float sdPrim(int i,vec2 p){
  vec4 z=uZones[i]; vec2 d=p-z.xy;
  if(uZR[i].y<.5)return length(d)-z.z;
  vec2 q=abs(d)-(z.zw-uZR[i].x);
  return length(max(q,0.))+min(max(q.x,q.y),0.)-uZR[i].x;
}
float zone(vec2 p){
  float d=sdPrim(0,p);
  for(int i=1;i<3;i++){ if(i>=uZN)break; float e=sdPrim(i,p),h=max(.9-abs(d-e),0.)/.9; d=min(d,e)-h*h*.225; }
  return d;
}
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+vec2(7.3,3.1); a*=.5; } return s; }
// two-layer warped sine caustics (cheap, animated, tileable look)
float caust(vec2 p,float t){
  vec2 q=p;
  float c=0.;
  for(int i=0;i<3;i++){
    float fi=float(i);
    q+=vec2(sin(q.y*1.3+t*(.5+fi*.13)+fi),cos(q.x*1.1-t*(.43+fi*.1)+fi*1.7))*.55;
    c+=abs(sin(q.x*2.1)*sin(q.y*2.3+fi))*(1./3.);
  }
  return pow(1.-clamp(c,0.,1.),5.);
}
vec3 skyCol(vec3 r,vec3 sun,vec2 p){
  float up=clamp(r.y,0.,1.);
  vec3 c=mix(vec3(.62,.80,.88),vec3(.16,.42,.74),pow(up,.6));
  vec2 cp=r.xz/(r.y+.35)*1.4+p*.02+vec2(uTime*.015,0.);
  float cl=smoothstep(.5,.78,fbm(cp*1.5));
  c=mix(c,vec3(1.),cl*.7);
  c+=vec3(1.,.93,.78)*pow(max(dot(r,sun),0.),700.)*6.;
  return c;
}
void main(){
  vec2 p=uCenter+vec2((vUV.x*2.-1.)*uHalf.x,(1.-vUV.y*2.)*uHalf.y);
  vec4 w=field(p);
  float sd=zone(p);
  float depth=mix(.7,2.0,smoothstep(-.15,2.6,sd));
  // idle surface life: two drifting octaves of micro ripples, calmer where the player has not disturbed it
  vec2 q1=p*vec2(2.7,2.4)+vec2(uTime*.25,-uTime*.19);
  vec2 q2=p*vec2(5.3,5.9)+vec2(-uTime*.33,uTime*.21);
  vec2 idle=vec2(noise(q1+3.1)-noise(q1-3.1)+.5*(noise(q2+1.7)-noise(q2-1.7)),noise(q1.yx+8.)-noise(q1.yx-8.)+.5*(noise(q2.yx+5.)-noise(q2.yx-5.)))*.05;
  idle*=1.+min(0.,w.r);
  vec2 grad=w.gb+idle;
  // ---- Breeze: the same air the simulation uses roughens the surface below the grid resolution ----
  float rough=0.,wlap=0.,wfoam=0.;
#ifdef RIPPLE_BREEZE
  if(uWindOn>.5){
    vec4 wt=texture(uWind,clamp((p-vec2(${OX.toFixed(5)},${WIND_Z0.toFixed(5)}))/vec2(${WIND_W.toFixed(5)},${WIND_H.toFixed(5)}),.001,.999));
    float wU=length(wt.xy);
    // Below this threshold gate and whitecaps are exactly zero. Crosswind's
    // still lane must not evaluate an unused direction or capillary trains.
    if(wU>.45){
    vec2 wd=wt.xy/max(wU,.45);
    float fetch=wt.z,turb=wt.w;
    float s=dot(p,wd),q=dot(p,vec2(-wd.y,wd.x));
    // cat's paws: patches of ruffled water born in gusts and carried by the air
    float paws=noise(vec2(s*.5-uTime*wU*.38,q*.75)+7.3)*.75+noise(vec2(s*1.3-uTime*wU*.5,q*1.9)+3.1)*.25;
    paws=smoothstep(.26,.74,paws+.32*turb);
    float gate=smoothstep(.45,2.4,wU)*(.3+.7*fetch);
    float amp=gate*mix(.4,1.,paws)*(.8+.14*min(wU,6.));
    vec2 cg=vec2(0.);
    // three capillary-gravity trains (about 0.42, 0.22 and 0.12 units), spread around the wind and warped so crests break up
    for(int i=0;i<3;i++){
      float fi=float(i);
      float k=15.+fi*14.+fi*fi*4.;
      float c=1.5+fi*.8+wU*.16;
      float ang=(fi-1.)*.4+.9*(noise(vec2(s*.35+fi*5.,q*.4-uTime*.15))-.5);
      vec2 di=vec2(wd.x*cos(ang)-wd.y*sin(ang),wd.x*sin(ang)+wd.y*cos(ang));
      float ph=k*(dot(p,di)-c*uTime*.3)+3.2*noise(p*1.9+fi*9.1+uTime*.1);
      float a=amp*.05/(1.+fi*.7);
      cg+=di*a*cos(ph);
      wlap-=a*k*sin(ph);
    }
    grad+=cg;
    rough=clamp(gate*(.35+.65*paws)*min(1.,wU/4.)+turb*.1*gate,0.,1.);
    wfoam=smoothstep(.74,.95,noise(vec2(s*2.1-uTime*wU*.55,q*9.)))*smoothstep(4.6,7.4,wU)*paws*fetch;
    }
  }
#endif
  // rings (cosmetic returns of falling spray)
  float ringSh=0.;
  for(int i=0;i<16;i++){
    if(i>=uRN)break;
    vec4 rg=uRings[i];
    float d=length(p-rg.xy);
    float rad=rg.z*2.4+.05;
    float m=d-rad;
    if(abs(m)>.32)continue; // Gaussian tail < 3e-12
    float k=exp(-m*m*260.)*rg.w*exp(-rg.z*2.2);
    grad+=normalize(p-rg.xy+1e-4)*k*sin(m*60.)*.35;
    ringSh+=k;
  }
  vec3 N=normalize(vec3(-grad.x,1.,-grad.y));
  vec3 sun=normalize(vec3(-.5,.82,-.35));
  vec3 V=vec3(0,1,0);
  vec3 r=reflect(-V,N);
  float F=.0204+.9796*pow(1.-max(N.y,0.),5.);
  // refraction offset (chromatic split) into the pond bed
  vec2 off=grad*.5*depth;
  float texH=max(20.55,max(uHalf.y*2.18,uHalf.x*3.27));
  vec2 base=p-uCenter;
  vec3 bed;
  { vec2 u0=vec2(.5+(base.x+off.x*.92)/(texH/1.5),.5+(base.y+off.y*.92)/texH);
    vec2 u1=vec2(.5+(base.x+off.x)/(texH/1.5),.5+(base.y+off.y)/texH);
    vec2 u2=vec2(.5+(base.x+off.x*1.08)/(texH/1.5),.5+(base.y+off.y*1.08)/texH);
    bed=vec3(texture(uBed,clamp(u0,.001,.999)).r,texture(uBed,clamp(u1,.001,.999)).g,texture(uBed,clamp(u2,.001,.999)).b); }
  vec3 col=bed*vec3(.90,1.04,1.07);
  float e=.21;
  float lap=(field(p+vec2(e,0)).g-field(p-vec2(e,0)).g+field(p+vec2(0,e)).b-field(p-vec2(0,e)).b)/(2.*e);
  float caustic=clamp(1.-(lap+wlap*.11)*.34,.4,1.9);
  float cp=caust(p*.9+off*3.,uTime*.55);
  col*=caustic*(.9+.02*sin(p.x*6.+p.y*3.+uTime*.6));
  col+=vec3(.55,.9,.85)*cp*.17*(.6+.6*caustic);
  float deeper=smoothstep(.0,2.6,sd);
  col=mix(col,col*vec3(.45,.74,.86)+vec3(.006,.05,.07),deeper*.7);
  // sky + sun reflection
  vec3 sk=skyCol(r,sun,p);
  col=mix(col,sk*vec3(.95,1.,1.02),clamp(F*1.25,0.,.8));
  col=mix(col,col*vec3(.9,.97,1.),rough*.5);
  float spec=pow(max(dot(r,sun),0.),mix(140.,52.,rough));
  col+=vec3(1.,.97,.9)*spec*mix(.55,.44,rough);
  // sparkle glints on the micro-ripples
  float glintDot=max(dot(normalize(vec3(-grad.x*3.,1.,-grad.y*3.)),normalize(sun+V)),0.);
  float glint=pow(glintDot,900.);
  col+=vec3(1.)*glint*.55*(1.-uCalm*.4)*(1.+rough*1.2);
  col+=vec3(1.,.98,.92)*pow(glintDot,240.)*rough*.3;
  col+=vec3(.07,.12,.10)*max(w.r,0.)*.8;
  col*=1.+min(w.r,0.)*.3;
  col+=vec3(.7,.95,1.)*ringSh*.32;
  // underwater cast shadows (flying bodies cast bigger, softer, more offset shadows)
  for(int i=0;i<40;i++){
    if(i>=uBN)break;
    vec4 b=uBodies[i];
    float lf=uLift[i];
    vec2 o=vec2(.29,.26)*(1.+lf*.55);
    vec2 delta=p-(b.xy+o);
    float soft=b.z*(.35+lf*.5),far=b.z*(1.5+lf*1.4);
    if(dot(delta,delta)<far*far){
      float d=length(delta);
      col*=1.-.46*b.w*(1.-smoothstep(soft,far,d))/(1.+lf*.7);
    }
    // The original meniscus is zero for flying objects and below 4e-13
    // beyond this support radius. No visible shadow or reflection is culled.
    vec2 md=p-b.xy;
    float mr=b.z*.96;
    if(lf<=.05 && dot(md,md)<(mr+.31)*(mr+.31)){
      float m=abs(length(md)-mr);
      if(m<=.31)col+=vec3(.55,.82,.84)*exp(-m*m*310.)*.19*b.w;
    }
  }
  // whirlpool drains
  for(int i=0;i<6;i++){
    if(i>=uHN)break;
    vec4 h=uHoles[i];
    float open=uHoleOpen[i];
    vec2 d=p-h.xy;
    float R=h.z*open;
    float rr=length(d);
    float q=rr/max(R,1e-3);
    if(q>2.6)continue; // all drain contributions are zero or below 2e-18
    float ang=atan(d.y,d.x);
    float sw=sin(ang*3.-q*11.+uTime*(-2.1)+q*q*5.);
    float sw2=sin(ang*5.+q*17.-uTime*3.1);
    vec3 hole=mix(vec3(.01,.06,.08),uHC[i]*.75,.22+.2*sw+.1*sw2);
    hole*=.3+.8*smoothstep(.0,.9,q);
    hole+=uHC[i]*.18*exp(-q*q*6.);
    float inside=1.-smoothstep(.84,1.,q);
    col=mix(col,hole,inside*clamp(open*1.5,0.,1.));
    // coloured rim: it tells you which ball belongs here
    float rim=exp(-pow((q-.96)*7.,2.));
    col+=(uHC[i]*.8+.25)*rim*1.0*step(rr,h.z*1.1)*open;
    col+=uHC[i]*exp(-pow((q-1.18)*4.5,2.))*.12*open;
    // flow lines spiralling into the drain
    float spiral=.5+.5*sin(ang*2.+log(max(q,.05))*7.-uTime*2.6);
    col+=uHC[i]*spiral*.10*smoothstep(1.7,1.,q)*smoothstep(.85,1.,q)*open;
  }
  // gently animated light-line marking the play area (no physical walls)
  if(abs(sd)<.15){
    float stripe=pow(.5+.5*sin(atan(p.y,p.x)*62.+length(p)*10.-uTime*.4),2.);
    float line=exp(-sd*sd*2200.)*(.3+.22*stripe);
    col=mix(col,vec3(.89,1.,.91),line);
  }
  // foam: lacy noise gated by the simulated whitewater amount
  // landscape: shallows glow, spent waves lap the shore, and the ring of foam breathes with the surf
#ifdef RIPPLE_BREEZE
  for(int i=0;i<8;i++){
    if(i>=uTN)break;
    vec4 tr=uTer[i];
    float td=length(p-tr.xy)-tr.z;
    if(td>.95)continue; // shoreline foam tail < 8e-22
    float shal=smoothstep(.95,-.05,td);
    col=mix(col,col*vec3(.78,1.05,.98)+vec3(.04,.1,.08),shal*(tr.w>1.5?.2:.45));
    float lap2=.5+.5*sin(uTime*1.3+atan(p.y-tr.y,p.x-tr.x)*3.+tr.x*2.);
    w.a=max(w.a,exp(-pow((td-.02)*7.5,2.))*(.35+.35*lap2)*step(0.,td));
  }
#endif
  float fo=min(1.,w.a+wfoam*.55);
  // The second smoothstep is exactly zero here; avoid four noise octaves
  // on pixels that cannot display foam. At visible foam, shading is unchanged.
  if(fo>.04){
    float lace=fbm(p*9.+grad*4.+vec2(uTime*.05));
    float foamA=smoothstep(.18,.75,fo*1.15+(lace-.5)*.7*fo)*smoothstep(.04,.2,fo);
    col=mix(col,vec3(.93,.985,1.)*(.88+.12*lace),clamp(foamA*.82,0.,1.));
  }
  float vign=1.-.22*pow(length((vUV-.5)*vec2(1.,.75))*1.2,2.);
  outColor=vec4(clamp(col*vign,0.,1.),1.);
}`;

export const vertMesh = `#version 300 es
precision highp float;
in vec3 aPos,aNormal;
in vec4 aDonor;
in float aRig;
uniform int uRigged;
uniform mat4 uRig[9];
#ifdef RIPPLE_INSTANCED
in mat3 aInstanceM;
in vec3 aInstancePos,aInstanceColor;
out vec3 vInstanceColor;
#define uM aInstanceM
#define uPos aInstancePos
#else
uniform mat3 uM;
uniform vec3 uPos;
#endif
uniform vec3 uScale;
uniform float uQ;
uniform vec2 uCenter,uHalf;
out vec3 vN,vW,vLocal;
out vec4 vDonor;
void main(){
#ifdef RIPPLE_INSTANCED
  vInstanceColor=aInstanceColor;
#endif
  vec3 local=aPos*uQ,normal=aNormal;
  if(uRigged==1){
    mat4 bone=uRig[int(aRig+.5)];
    local=(bone*vec4(local,1.)).xyz;
    normal=mat3(bone)*aNormal;
  }
  vec3 w=uPos+uM*(local*uScale);
  vN=normalize(uM*(normal/uScale));
  vW=w; vLocal=local; vDonor=aDonor;
  gl_Position=vec4((w.x-uCenter.x)/uHalf.x,-(w.z-uCenter.y-w.y*.38)/uHalf.y,-w.y*.05,1.);
}`;

export const fragMesh = `#version 300 es
precision highp float;
in vec3 vN,vW,vLocal;
in vec4 vDonor;
out vec4 outColor;
uniform highp sampler2D uField;
uniform int uModel,uSymbol,uClip;
#ifdef RIPPLE_INSTANCED
in vec3 vInstanceColor;
#define uColor vInstanceColor
#else
uniform vec3 uColor;
#endif
uniform vec3 uGlow;
uniform float uGloss,uTier,uAlpha,uFlash,uDeep,uTime;
${FIELD_FN}
float sym(vec2 q){
  if(uSymbol==0) return 1.-smoothstep(.04,.09,max(abs(q.x)*1.72+q.y*.95,-q.y-.52)-.42);
  if(uSymbol==1){ float a=atan(q.y,q.x),r=length(q),rr=.53+.18*cos(a*5.+1.57); return 1.-smoothstep(rr-.035,rr+.025,r); }
  if(uSymbol==2) return 1.-smoothstep(.49,.55,max(abs(q.x),abs(q.y)));
  return 1.-smoothstep(.67,.73,abs(q.x)+abs(q.y));
}
void main(){
  float h=field(vW.xz).r;
  float below=vW.y-h;
  if(uClip==1&&below<-.03)discard;
  vec3 n=normalize(vN),sun=normalize(vec3(-.46,.86,-.38)),view=vec3(0,1,0);
  float nd=max(dot(n,sun),0.);
  float wrap=max(dot(n,sun)*.5+.5,0.);
  vec3 base=uModel==1?vDonor.rgb*uColor:uColor;
  float gloss=uModel==1?vDonor.a:uGloss;
  if(uSymbol>=0&&uModel==0&&vLocal.y>.62){
    vec2 q=vLocal.xz;
    float a=sym((q-vec2(0,-.12))*1.65);
    float pip=0.;
    for(int i=0;i<8;i++){ if(float(i)>=uTier)break; float px=(float(i)-(uTier-1.)*.5)*.15; pip=max(pip,1.-smoothstep(.035,.060,length(q-vec2(px,.42)))); }
    base=mix(base,vec3(.99,.98,.91),max(a,pip)*.88);
  }
  vec3 refl=reflect(-view,n);
  float spec=pow(max(dot(n,normalize(sun+view)),0.),mix(18.,120.,gloss));
  float sky=pow(max(dot(n,normalize(vec3(.65,.8,.2))),0.),8.);
  float rim=pow(1.-max(n.y,0.),2.2);
  vec3 env=mix(vec3(.55,.78,.88),vec3(.88,.97,1.),clamp(refl.y*.5+.5,0.,1.));
  vec3 col=base*(.38+.34*wrap+.42*nd)+vec3(.75,.90,.94)*(sky*.12)+env*rim*(.12+.2*gloss)+vec3(1.,.98,.88)*spec*(.2+.7*gloss);
  // subsurface-ish glow for translucent candy balls
  col+=base*pow(1.-max(n.y,0.),1.5)*.12;
  if(uClip==1){
    col*=.74+.26*smoothstep(0.,.18,below);       // wet darkening near the waterline
    float meniscus=exp(-pow((below-.012)*28.,2.));
    col=mix(col,vec3(.85,.97,1.),meniscus*.45);
  }
  if(uDeep>0.) col=mix(col,col*vec3(.45,.72,.85)+vec3(.0,.05,.08),uDeep);
  col=mix(col,vec3(1.),uFlash);
  col+=uGlow;
  outColor=vec4(clamp(col,0.,1.),uAlpha);
}`;

export const vertPart = `#version 300 es
precision highp float;
in vec3 aPos;
in vec2 aSize;
in vec4 aCol;
in float aKind;
uniform vec2 uCenter,uHalf;
uniform float uPx;
out vec4 vCol;
out float vKind;
void main(){
  vCol=aCol; vKind=aKind;
  gl_PointSize=max(1.,aSize.x*uPx);
  gl_Position=vec4((aPos.x-uCenter.x)/uHalf.x,-(aPos.z-uCenter.y-aPos.y*.38)/uHalf.y,-aPos.y*.05-.01,1.);
}`;

export const fragPart = `#version 300 es
precision highp float;
in vec4 vCol;
in float vKind;
out vec4 outColor;
void main(){
  vec2 c=gl_PointCoord*2.-1.;
  float d=dot(c,c);
  if(d>1.)discard;
  int k=int(vKind+.5);
  if(k==0){ // droplet: lit transparent sphere
    vec3 n=vec3(c.x,-c.y,sqrt(1.-d));
    float spec=pow(max(dot(n,normalize(vec3(-.4,.6,.7))),0.),28.);
    float fres=pow(1.-n.z,2.);
    vec3 col=mix(vec3(.55,.82,.92),vec3(.96,1.,1.),fres*.8+.15)+spec;
    float a=vCol.a*(.55+.4*fres)*smoothstep(1.,.82,d);
    outColor=vec4(col*a,a);
  } else if(k==1){ // additive glow
    float g=exp(-d*3.2);
    outColor=vec4(vCol.rgb*g*vCol.a,0.);
  } else if(k==2){ // bubble ring
    float rim=smoothstep(.55,.95,d)*smoothstep(1.,.9,d);
    float hi=pow(max(1.-length(c-vec2(-.35,.35))*2.2,0.),2.);
    float a=(rim*.7+hi*.8)*vCol.a;
    outColor=vec4(vec3(.85,.97,1.)*a,a*.6);
  } else if(k==3){ // soft mist/puff
    float g=exp(-d*2.4);
    float a=g*vCol.a;
    outColor=vec4(vCol.rgb*a,a);
  } else { // confetti chip
    float a=vCol.a*smoothstep(1.,.7,d);
    outColor=vec4(vCol.rgb*a,a);
  }
}`;
