import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { ASMR_BANK } from '../src/audio/asmr-bank.ts';

const root=resolve(process.env.RIPPLE_CAPTURE_DIR || '../ad-selects');
const selects=resolve(root,'selects'), out=resolve(root,'selects-with-game-audio');
mkdirSync(out,{recursive:true});
const ff=(args,options={})=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-nostdin',...args],{maxBuffer:24e6,...options});
const hz=48000, cache=new Map();
const variants={};
const cycle=(name,n)=>(name+(((variants[name]??=-1),++variants[name])%n));
function decode(key){
  if(!cache.has(key)){
    if(!ASMR_BANK[key])return null;
    const p=ff(['-f','mp3','-i','pipe:0','-f','f32le','-ac','2','-ar',String(hz),'pipe:1'],{input:Buffer.from(ASMR_BANK[key],'base64')});
    cache.set(key,new Float32Array(p.buffer,p.byteOffset,p.byteLength/4));
  }
  return cache.get(key);
}
function cue(e){
  const k=e.event;
  if(k==='tap')return [cycle('tap',3),.86];
  if(['hit','terrainhit','buoyhit','wood_knock'].includes(k))return [cycle('hit',3),.18+Math.min(Math.max(e.s??1,0),3)*.11];
  if(k==='land')return [ASMR_BANK[e.kind]?e.kind:'splash',e.kind==='ball'?.30:.76];
  if(k==='merge')return ['merge',.72,.88+Math.min(6,e.tier??1)*.075];
  if(k==='capture')return [e.ok?'capture':'lost',.72,.98+(Math.min(6,e.tier??1)-1)*.045];
  if(k==='explode')return[k,.75];
  if(k==='rebound')return ['bowling',.64];
  if(k==='squeeze')return ['sponge',.61];
  if(k==='vane_set')return [cycle('ui',2),.22];
  if(['hop','bonk','drop','swap','badtap','lost'].includes(k))return[k,.57];
  if(k==='catch'&&e.inside)return['star',.7];
  if(['aim','sail_trim','anchor'].includes(k))return [cycle('ui',2),.24];
  return null;
}
function synthMix(output,start,e){
  let noise=723,e0=0;const gift=e.event==='gift';
  const s=gift?.30:.20, span=Math.min(output.length/2-start, Math.round(s*hz));
  const pan=Math.min(.22,Math.max(-.22,(e.x??0)/9));
  for(let j=0;j<span;j++){
    noise=(Math.imul(noise,1664525)+1013904223)>>>0;
    const t=j/hz, u=t/s, taper=Math.sin(Math.PI*u)**2, n=(noise/4294967296-.5);
    e0=(gift?.90:.85)*e0+(gift?.10:.15)*n;
    const v=(e0*1.3+(gift?.06:.035)*Math.sin(2*Math.PI*t*(gift?950-500*u:390-190*u)))*taper*(gift?.17:.20);
    output[(start+j)*2]+=v*(1-pan);output[(start+j)*2+1]+=v*(1+pan);
  }
}
function render(journal){
  const n=Math.round(journal.length*hz);
  const dst=new Float32Array(n*2);
  const bed=decode('waterbed');
  for(let j=0;j<dst.length;j++)dst[j]=bed[j%bed.length]*.16;
  const last={};
  for(const e of journal.events){
    const start=Math.min(n-1,Math.round(e.frame/journal.fps*hz));
    if(e.event==='puff'||e.event==='gift'){synthMix(dst,start,e);continue;}
    const q=cue(e);if(!q)continue;
    const [key,amp,rate=1]=q, clip=decode(key);if(!clip)continue;
    const kinds=['explode','hit','sail_trim','land'];
    const group=kinds.includes(e.event)?e.event:key;
    if(e.event!=='explode' && start-(last[group]??-Infinity)<hz*.042) continue;
    last[group]=start;
    const pan=Math.min(.26,Math.max(-.26,(e.x??0)/8));
    const size=Math.min(n-start,Math.floor(clip.length/2/rate)-1);
    for(let j=0;j<size;j++){
      const t=j*rate, a=Math.floor(t), f=t-a;
      const tail=Math.min(1,(size-j)/96);
      for(let k=0;k<2;k++){
        const mix=clip[a*2+k]*(1-f)+clip[a*2+2+k]*f;
        dst[(start+j)*2+k]+=mix*amp*(1+(k?1:-1)*pan)*tail;
      }
    }
  }
  for(let j=0;j<n;j++)for(let k=0;k<2;k++){
    const i=j*2+k;
    dst[i]=Math.tanh(dst[i]*1.25)*.91*Math.min(1,j/(hz*.006),(n-j)/(hz*.07));
  }
  return Buffer.from(dst.buffer);
}
const requested=new Set(process.argv.slice(2));
for(const f of readdirSync(selects).filter(x=>x.endsWith('.mp4')).sort()){
  const id=f.slice(0,-4);if(requested.size&&!requested.has(id))continue;
  const journal=JSON.parse(readFileSync(resolve(root,id+'.json'),'utf8'));
  const output=resolve(out,f);
  ff(['-y','-i',resolve(selects,f),'-f','f32le','-ar',String(hz),'-ac','2','-i','pipe:0','-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','224k','-movflags','+faststart','-shortest',output],{input:render(journal),stdio:['pipe','inherit','inherit']});
  console.log(id+' '+statSync(output).size+' B');
}
