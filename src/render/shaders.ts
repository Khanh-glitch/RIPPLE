// Water surface shader. Techniques (credit in SOURCES.md): heightfield normals + analytic caustics from the
// surface Laplacian (after Evan Wallace's WebGL Water, MIT), Beer–Lambert absorption, Schlick Fresnel,
// refracted seabed lookup and sun glints (in the spirit of Aureliengmz/clearwater and skywalkerqqq/water-three-js, MIT).
import { GRID, OX, OZ } from "../game/water";

export const waterVert = /* glsl */ `
varying vec3 vW;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const waterFrag = /* glsl */ `
precision highp float;
#define NX ${GRID.nx}.0
#define NZ ${GRID.nz}.0
#define DX ${GRID.dx.toFixed(6)}
#define OX ${OX.toFixed(5)}
#define OZ ${OZ.toFixed(5)}
#define ZK 0.9
uniform sampler2D uHeight;
uniform sampler2D uBed;
uniform float uTime;
uniform vec3 uSun;
uniform vec4 uZ[3];
uniform vec2 uZR[3];
uniform int uZN;
uniform vec4 uHoles[6];
uniform vec3 uHoleCol[6];
uniform int uHoleN;
uniform vec4 uBodies[32];
uniform int uBodyN;
uniform float uQ;
varying vec3 vW;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<3;i++){ s += a*noise(p); p = p*2.03 + 7.1; a *= 0.5; } return s; }

float sdPrim(int i, vec2 p){
  vec4 z = uZ[i]; vec2 d = p - z.xy;
  if (uZR[i].y < 0.5) return length(d) - z.z;
  vec2 q = abs(d) - (z.zw - uZR[i].x);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uZR[i].x;
}
float zoneSd(vec2 p){
  float d = sdPrim(0, p);
  for (int i = 1; i < 3; i++){
    if (i >= uZN) break;
    float e = sdPrim(i, p);
    float h = max(ZK - abs(d - e), 0.0) / ZK;
    d = min(d, e) - h*h*ZK*0.25;
  }
  return d;
}
vec4 H(vec2 p){
  vec2 uv = vec2((p.x - OX) / DX + 0.5, (p.y - OZ) / DX + 0.5) / vec2(NX, NZ);
  return texture2D(uHeight, uv);
}

vec3 sky(vec3 d){
  float y = max(d.y, 0.03);
  vec3 c = mix(vec3(0.70, 0.84, 0.97), vec3(0.14, 0.36, 0.80), pow(y, 0.55));
  if (uQ > 0.5){
    vec2 cp = d.xz / (y + 0.55) * 0.9 + vec2(uTime * 0.01, 0.0);
    float cl = fbm(cp * 1.1);
    c = mix(c, vec3(1.0), smoothstep(0.50, 0.86, cl) * 0.7);
  }
  float s = max(dot(d, uSun), 0.0);
  c += vec3(1.0, 0.86, 0.62) * pow(s, 8.0) * 0.22 + vec3(1.0, 0.95, 0.85) * pow(s, 500.0) * 9.0;
  return c;
}

vec3 floorCol(vec2 p, float sd){
  float n = fbm(p * 0.9);
  vec3 sand = mix(vec3(0.74, 0.62, 0.40), vec3(0.55, 0.43, 0.27), n);
  sand *= 0.93 + 0.07 * sin(p.x * 4.0 + n * 7.0 + p.y * 1.5);
  vec2 g = floor(p * 1.5), f = fract(p * 1.5) - 0.5;
  vec2 off = (vec2(hash(g + 3.1), hash(g + 7.7)) - 0.5) * 0.45;
  float pr = 0.17 + 0.2 * hash(g);
  vec2 q = f - off;
  float d = length(q) - pr;
  float peb = smoothstep(0.03, -0.03, d) * step(0.55, hash(g + 11.3));
  vec3 pc = mix(vec3(0.50, 0.46, 0.42), vec3(0.78, 0.68, 0.56), hash(g + 5.0));
  pc *= 0.7 + 0.5 * smoothstep(-pr, pr, -q.y + q.x * 0.4);
  sand = mix(sand, pc, peb * 0.55);
  sand *= 1.0 - 0.35 * smoothstep(0.0, 0.18, -d) * step(0.42, hash(g + 11.3)) * 0.0;
  // plateau of the active zone: lighter, warmer sand with a darker lip at the drop-off
  float inZ = smoothstep(0.5, -0.4, sd);
  sand = mix(sand * vec3(0.8, 0.85, 0.95), sand * vec3(0.9, 0.9, 0.85), inZ);
  sand *= 1.0 - 0.28 * smoothstep(0.55, 0.0, abs(sd - 0.35));
  return sand;
}

void main(){
  vec2 p = vW.xz;
  vec4 t = H(p);
  vec2 mic = (vec2(noise(p * 2.3 + uTime * 0.11), noise(p * 2.3 + 17.0 - uTime * 0.09)) - 0.5) * 0.035;
  vec3 N = normalize(vec3(-t.g * 1.25 + mic.x, 1.0, -t.b * 1.25 + mic.y));
  vec3 V = normalize(cameraPosition - vW);
  float cv = clamp(dot(N, V), 0.0, 1.0);
  float F = clamp(0.02 + 0.98 * pow(1.0 - cv, 5.0), 0.0, 1.0);
  F = clamp(F * 2.4 + 0.045, 0.0, 0.9);
  vec3 R = reflect(-V, N); R.y = abs(R.y);
  vec3 refl = sky(R);

  float sd = zoneSd(p);
  float depth = mix(1.0, 4.2, smoothstep(-0.3, 2.2, sd));
  vec3 Rf = refract(-V, N, 0.752);
  vec2 fp = p + Rf.xz / max(-Rf.y, 0.2) * depth;
  float sdF = zoneSd(fp);
  vec3 fc = floorCol(fp, sdF);
  vec2 bedUV = clamp(vec2(0.5 + fp.x / 15.0, 0.5 - (fp.y-1.0) / 23.0),0.001,0.999);
  vec3 photoBed = texture2D(uBed, bedUV).rgb;
  fc = mix(fc, photoBed * vec3(1.5,1.0,0.8), 0.72);

  // caustics: focusing from the surface Laplacian (divergence of the stored slopes)
  float e = 0.16;
  float lap = (H(fp + vec2(e, 0.0)).g - H(fp - vec2(e, 0.0)).g + H(fp + vec2(0.0, e)).b - H(fp - vec2(0.0, e)).b) / (2.0 * e);
  float caus = clamp(1.0 - lap * 0.55, 0.0, 3.0);
  float amb = 0.5 + 0.5 * noise(fp * 3.0 + uTime * 0.12); // very faint idle shimmer
  float lightAmt = 0.82 + 0.30 * pow(caus, 2.2) + 0.06 * amb;
  fc *= lightAmt;

  // floor shadows of floating bodies
  vec2 sh = -uSun.xz / uSun.y;
  for (int i = 0; i < 32; i++){
    if (i >= uBodyN) break;
    vec4 b = uBodies[i];
    vec2 c = b.xy + sh * depth * 0.8;
    float d = length(fp - c);
    fc *= 1.0 - 0.42 * b.w * smoothstep(b.z * 1.25, b.z * 0.35, d);
  }

  vec3 absC = vec3(0.42, 0.12, 0.07);
  vec3 trans = fc * exp(-absC * depth * 0.85) * 0.85;
  vec3 deepCol = mix(vec3(0.02, 0.46, 0.50), vec3(0.008, 0.10, 0.22), smoothstep(0.0, 2.6, sd));
  vec3 under = trans + deepCol * (1.0 - exp(-depth * 0.9)) * 1.0;

  // hole vortices (drawn on the surface, under the rubber rings)
  for (int i = 0; i < 6; i++){
    if (i >= uHoleN) break;
    vec4 h = uHoles[i];
    vec2 dv = p - h.xy;
    float d = length(dv);
    float m = smoothstep(h.z * 0.97, h.z * 0.82, d);
    float a = atan(dv.y, dv.x) + (h.z - d) * 3.0 - uTime * 2.4;
    float s = 0.5 + 0.5 * sin(a * 3.0 + d * 5.0);
    vec3 vc = mix(vec3(0.0, 0.02, 0.05), uHoleCol[i] * 0.55, s * smoothstep(h.z * 0.9, h.z * 0.15, d) * 0.55);
    vc *= 0.35 + 0.65 * smoothstep(0.0, h.z * 0.7, d);
    under = mix(under, vc, m);
    float glow = exp(-max(d - h.z, 0.0) * 3.2) * (1.0 - m);
    under += uHoleCol[i] * glow * 0.32;
  }

  vec3 col = mix(under, refl, F);
  float spec = pow(max(dot(R, uSun), 0.0), 260.0);
  col += vec3(1.0, 0.95, 0.85) * spec * (0.8 + F * 2.0);

  // foam from the wave field + lace noise
  float fn = 0.55 + 0.45 * noise(p * 7.0 + uTime * 0.25);
  col = mix(col, vec3(0.96, 0.99, 1.0), smoothstep(0.22, 0.75, t.a * fn) * 0.8);

  // waterline rings around bodies
  for (int i = 0; i < 32; i++){
    if (i >= uBodyN) break;
    vec4 b = uBodies[i];
    float d = length(p - b.xy);
    float ring = smoothstep(b.z * 1.30, b.z * 0.98, d) * smoothstep(b.z * 0.70, b.z * 0.97, d);
    col = mix(col, vec3(0.93, 0.98, 1.0), ring * 0.38 * b.w);
  }

  // active-zone lip catches a little light
  col += vec3(0.5, 0.8, 0.85) * smoothstep(0.16, 0.0, abs(sd - 0.02)) * 0.07;

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const partVert = /* glsl */ `
attribute float aSize; attribute float aAlpha; attribute vec3 aCol;
varying float vA; varying vec3 vC;
uniform float uScale;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / -mv.z;
  vA = aAlpha; vC = aCol;
  gl_Position = projectionMatrix * mv;
}`;
export const partFrag = /* glsl */ `
precision mediump float;
varying float vA; varying vec3 vC;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.18, d) * vA;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vC, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
