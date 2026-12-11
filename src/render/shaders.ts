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
  float rough=0.,wlap=0.,wfoam=0.,gustBand=0.,leeEdge=0.,shelterGlow=0.;
#ifdef RIPPLE_BREEZE
  vec2 windDirC=vec2(1.,0.);
  if(uWindOn>.5){
    vec4 wt=texture(uWind,clamp((p-vec2(${OX.toFixed(5)},${WIND_Z0.toFixed(5)}))/vec2(${WIND_W.toFixed(5)},${WIND_H.toFixed(5)}),.001,.999));
    float wU=length(wt.xy);
    vec2 wd=wU>1e-3?wt.xy/max(wU,1e-3):vec2(1.,0.);
    windDirC=wd;
    float fetch=wt.z,turb=wt.w;
    float s=dot(p,wd),q=dot(p,vec2(-wd.y,wd.x));
    float adv=uTime*max(.85,wU*.46);
    // cat's paws: travelling patches of capillary chop born in gusts and stretched lightly across the puff
    float paws=noise(vec2(s*.58-adv,q*.48)+7.3)*.68+noise(vec2(s*1.55-adv*1.32,q*1.25)+3.1)*.32;
    paws=smoothstep(.24,.76,paws+.28*turb);
    float gate=smoothstep(.45,2.3,wU)*smoothstep(.12,.88,fetch);
    gustBand=smoothstep(.58,1.42,turb)*gate;
    shelterGlow=(1.-smoothstep(.18,.68,fetch))*smoothstep(.04,.55,turb);
    leeEdge=smoothstep(.35,.88,turb)*(1.-smoothstep(.28,.82,fetch))*smoothstep(.08,.36,fetch);
    float amp=gate*mix(.46,1.18,paws)*(.85+.18*min(wU,7.))*(1.+.38*gustBand);
    vec2 cg=vec2(0.);
    // three directional capillary-gravity wavelet trains warped organically so crests read direction without tiling
    for(int i=0;i<3;i++){
      float fi=float(i);
      float k=13.5+fi*12.5+fi*fi*3.5;
      float c=1.8+fi*.95+wU*.24;
      float ang=(fi-1.)*.32+.72*(noise(vec2(s*.36+fi*5.,q*.48-uTime*.18))-.5);
      vec2 di=vec2(wd.x*cos(ang)-wd.y*sin(ang),wd.x*sin(ang)+wd.y*cos(ang));
      float ph=k*(dot(p,di)-c*uTime*.36)+2.6*noise(vec2(s*1.5-adv*.4,q*2.3)+fi*9.1);
      float a=amp*.072/(1.+fi*.58);
      cg+=di*a*cos(ph);
      wlap-=a*k*sin(ph);
    }
    grad+=cg;
    rough=clamp(gate*(.42+.58*paws)*min(1.,wU/3.5)+gustBand*.28,0.,1.);
    // faint directional Langmuir wind-streaks in strong breeze and whitewater spindrift in gales
    float streak=noise(vec2(s*1.4-adv*1.5,q*7.6)+2.1);
    float driftLine=smoothstep(.76,.95,streak)*smoothstep(2.6,5.2,wU)*paws*fetch*.16;
    wfoam=smoothstep(.69,.93,noise(vec2(s*2.2-adv*1.75,q*8.8)))*smoothstep(4.3,7.1,wU)*paws*fetch+driftLine;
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
#ifdef RIPPLE_BREEZE
  // real sailor's reading cue: wind-ruffled capillary water reflects deeper zenith teal-blue & breaks pebbles,
  // making adjacent leeward wind shadows glow crisp, warm and mirror-clear by direct optical contrast
  col=mix(col,col*vec3(.74,.90,.99)+vec3(.0,.028,.052),rough*.54);
  col=mix(col,col*vec3(.76,.91,1.)+vec3(.02,.055,.078),gustBand*.32);
  col+=vec3(.04,.095,.085)*shelterGlow*.38;
  col+=vec3(.68,.95,.98)*leeEdge*.24;
#else
  col=mix(col,col*vec3(.9,.97,1.),rough*.5);
#endif
  float spec=pow(max(dot(r,sun),0.),mix(140.,44.,rough));
  col+=vec3(1.,.97,.9)*spec*mix(.55,.52,rough);
  // sparkle glints on the micro-ripples
  float glintDot=max(dot(normalize(vec3(-grad.x*3.,1.,-grad.y*3.)),normalize(sun+V)),0.);
  float glint=pow(glintDot,900.);
  col+=vec3(1.)*glint*.55*(1.-uCalm*.4)*(1.+rough*1.65+gustBand*.95);
  col+=vec3(.96,.99,1.)*pow(glintDot,190.)*(rough*.38+gustBand*.22);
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
    vec2 dp=p-tr.xy;
    float rlen=length(dp);
    float ang=atan(dp.y,dp.x);
    // organic multi-lobe silhouette matching each procedural 3D river stone / islet
    float warp=1.+.075*sin(ang*3.+tr.x*3.7)+.05*cos(ang*5.-tr.y*2.9)+.028*sin(ang*7.+tr.x*1.9+tr.y);
    float td=rlen-tr.z*warp;
    if(td>1.05)continue;
    float isReeds=step(1.5,tr.w)*step(tr.w,2.5);
    if(isReeds>.5){
      // rooted reed bed: soft dappled peat/silt bed shade, NEVER a hard circular border
      float bedD=smoothstep(.65,-.35,td);
      float dap=.65+.35*noise(p*5.5+tr.xy);
      col*=1.-bedD*dap*.34;
    } else {
      // rock or mossy islet: warm shallow gravel shelf + undercut contact AO + directional lapping meniscus
      float shal=smoothstep(1.05,-.08,td);
      col=mix(col,col*vec3(.80,1.06,.97)+vec3(.03,.075,.065),shal*.5);
      float ao=smoothstep(.38,-.12,td);
      col*=1.-ao*.38;
      vec2 rn=rlen>1e-3?dp/rlen:vec2(1.,0.);
      float windFace=.55+.45*clamp(-dot(rn,windDirC),-.4,1.);
      float lap=.5+.5*sin(uTime*1.85-td*14.+ang*3.+tr.x*2.4);
      float foamRim=exp(-pow((td-.035)*9.2,2.))*(.26+.38*lap)*windFace;
      float rippleRing=exp(-pow((td-.24-.06*sin(uTime*1.4+ang*2.))*13.,2.))*.14*lap*windFace;
      w.a=max(w.a,(foamRim+rippleRing)*smoothstep(-.05,.04,td));
    }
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
uniform int uModel,uSymbol,uClip,uMat;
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
float mgrain(vec3 p){
  float a=sin(p.x*21.+sin(p.z*17.+p.y*13.));
  float b=cos(p.z*34.-sin(p.x*29.-p.y*19.));
  return a*.5+b*.5;
}
void main(){
  vec4 wf=field(vW.xz);
  float h=wf.r;
  float below=vW.y-h;
  if(uClip==1&&below<-.03)discard;
  if(uClip==2&&below>.05)discard;
  vec3 n=normalize(uMat>0&&!gl_FrontFacing?-vN:vN);
  vec3 sun=normalize(vec3(-.46,.86,-.38)),view=vec3(0,1,0);
  float nd=max(dot(n,sun),0.);
  float wrap=max(dot(n,sun)*.5+.5,0.);
  vec3 base=uModel==1?vDonor.rgb*uColor:uColor;
  float gloss=uModel==1?vDonor.a:uGloss;
  if(uMat==2){
    // subtle procedural mineral / wood micro-grain for stone boulders and weathered driftwood
    float g1=mgrain(vLocal*2.1);
    float g2=mgrain(vLocal*6.4+vec3(2.7,1.3,4.1));
    base*=1.+g1*.075+g2*.045;
  } else if(uMat==1){
    // organic cellular variation for waxy lily pads, lotus petals and reed culms
    base*=1.+mgrain(vLocal*4.2)*.04;
  } else if(uMat==3){
    // fine woven canvas / maritime linen sheen
    float weave=sin(vLocal.x*58.)*sin(vLocal.y*58.);
    base*=1.+weave*.028;
  }
  if(uSymbol>=0&&uModel==0&&vLocal.y>.62){
    vec2 q=vLocal.xz;
    float a=sym((q-vec2(0,-.12))*1.65);
    float pip=0.;
    for(int i=0;i<8;i++){ if(float(i)>=uTier)break; float px=(float(i)-(uTier-1.)*.5)*.15; pip=max(pip,1.-smoothstep(.035,.060,length(q-vec2(px,.42)))); }
    base=mix(base,vec3(.99,.98,.91),max(a,pip)*.88);
  }
  vec3 refl=reflect(-view,n);
  float wet=uClip==1?1.-smoothstep(.0,uMat==2?.26:.18,below):0.;
  float effGloss=uMat==2?mix(gloss,max(gloss,.88),wet):gloss;
  float spec=pow(max(dot(n,normalize(sun+view)),0.),mix(18.,128.,effGloss));
  float sky=pow(max(dot(n,normalize(vec3(.65,.8,.2))),0.),8.);
  float rim=pow(1.-max(n.y,0.),2.2);
  vec3 env=mix(vec3(.55,.78,.88),vec3(.88,.97,1.),clamp(refl.y*.5+.5,0.,1.));
  vec3 col=base*(.36+.34*wrap+.44*nd)+vec3(.75,.90,.94)*(sky*.12)+env*rim*(.12+.22*effGloss)+vec3(1.,.98,.88)*spec*(.18+.72*effGloss);
  if(uMat==0){
    // subsurface-ish glow for translucent candy balls & original glossy toys
    col+=base*pow(1.-max(n.y,0.),1.5)*.12;
  } else if(uMat==1){
    // physically inspired foliage & lotus petal translucency (SSS backlighting)
    float back=pow(clamp(dot(-n,sun)*.55+.45,0.,1.),2.0);
    col+=base*vec3(1.18,1.12,.68)*back*.24;
    // soft bounce caustic light reflected upward off the turquoise pond surface
    col+=vec3(.08,.26,.24)*clamp(-n.y*.5+.5,0.,1.)*.22;
  } else if(uMat==2){
    // cool turquoise skylight bounce off water onto stone flanks & damp timber undersides
    col+=vec3(.07,.24,.26)*rim*.34;
    // gentle sunlit warm stone bounce on upward facets
    col*=mix(1.,.58,wet*.85);
  } else if(uMat==3){
    // warm translucent sunlit silk / linen canvas glow (sails, parachutes, louvered windbreaks)
    float trans=clamp(dot(-n,sun)*.5+.55,0.,1.);
    col+=base*vec3(1.15,1.02,.82)*trans*.22;
    col+=vec3(.12,.25,.28)*rim*.18;
  }
  if(uClip==1){
    if(uMat!=2) col*=.74+.26*smoothstep(0.,.18,below);
    float meniscus=exp(-pow((below-.012)*30.,2.));
    col=mix(col,vec3(.86,.98,1.),meniscus*(uMat==2?.56:.44));
  }
  float alpha=uAlpha;
  if(uClip==2){
    // submerged partial-submersion pass: Beer-Lambert cyan-teal water attenuation + delicate caustic shimmer
    float dsub=max(0.,-below);
    float att=exp(-dsub*1.9);
    float cs=.5+.5*sin((vW.x+wf.g*.6)*9.+uTime*1.7)*cos((vW.z+wf.b*.6)*9.-uTime*1.3);
    col=mix(vec3(.03,.24,.30),col*vec3(.44,.80,.88)+vec3(.14,.34,.36)*cs*.35,att);
    alpha*=clamp(att*.78+.08,0.,.82);
  }
  if(uDeep>0.) col=mix(col,col*vec3(.42,.74,.86)+vec3(.0,.06,.09),uDeep);
  col=mix(col,vec3(1.),uFlash);
  col+=uGlow;
  outColor=vec4(clamp(col,0.,1.),alpha);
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
