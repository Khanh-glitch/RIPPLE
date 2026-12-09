
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const {chromium}=createRequire(import.meta.url)('playwright');
const [before,after,dir='qa-asmr']=process.argv.slice(2);
if(!before||!after)throw Error('Usage: node scripts/verify-asmr.mjs BASELINE.html CANDIDATE.html [out]');
mkdirSync(dir,{recursive:true});
const paths=[before,after].map(p=>pathToFileURL(resolve(p)).href);
const browser=await chromium.launch({executablePath:process.env.RIPPLE_CHROME||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl','--disable-gpu','--autoplay-policy=no-user-gesture-required']});
const sequence=[
 [0.55,'ui'],[1,'tap'],[1.28,'tap'],[1.62,'tap'],[2.13,'badtap'],
 [2.7,'drop'],[2.92,'land',{kind:'pebble'}],[3.72,'land',{kind:'duck'}],
 [4.54,'land',{kind:'sponge'}],[5.33,'land',{kind:'bomb'}],[6.12,'land',{kind:'fish'}],
 [6.94,'land',{kind:'frog'}],[7.70,'land',{kind:'bowling'}],
 [9.34,'hit',{v:2}],[9.55,'bonk'],[9.78,'hop'],[10.28,'swap'],
 [10.84,'merge',{tier:3}],[11.76,'capture',{combo:1,tier:2}],
 [12.47,'capture',{combo:4,tier:3}],[13.65,'explode'],[15.45,'star',{v:2}],
 [16.15,'win'],[17.68,'lost'],[18.55,'fail'],[19.7,'tick'],[20.008,'splash']
];
const report={};
function wavStereo(left,right,rate){
 const n=left.length,buf=Buffer.alloc(44+n*4);
 buf.write('RIFF',0);buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8);buf.writeUInt32LE(16,16);
 buf.writeUInt16LE(1,20);buf.writeUInt16LE(2,22);buf.writeUInt32LE(rate,24);buf.writeUInt32LE(rate*4,28);
 buf.writeUInt16LE(4,32);buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(n*4,40);
 for(let i=0;i<n;i++){
   buf.writeInt16LE(Math.round(Math.max(-1,Math.min(1,left[i]))*32767),44+i*4);
   buf.writeInt16LE(Math.round(Math.max(-1,Math.min(1,right[i]))*32767),46+i*4);
 }
 return buf;
}
async function open(url,{offline=false}={}){
 const ctx=await browser.newContext({offline:true,deviceScaleFactor:1,viewport:{width:380,height:740}});
 const p=await ctx.newPage(),errors=[],network=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='warning'&&m.text().includes('could not decode'))errors.push(m.text())});
 p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
 if(offline)await p.addInitScript(()=>{
   let scheduled=0,random=3254847;
   const real=window.OfflineAudioContext;const ctx=new real(2,44e3*22,44e3);
   Object.defineProperty(ctx,'currentTime',{get:()=>scheduled});
   window.OfflineTestCtx=ctx;window.OfflineTestTime=t=>{scheduled=t};
   window.AudioContext=function(){return ctx};
   window.setInterval=()=>0;
   Math.random=()=>{random=(Math.imul(random,1664525)+1013904223)>>>0;return random/2**32};
 });
 await p.goto(url);
 return {ctx,p,errors,network}
}
try{
 for(const [i,url] of paths.entries()){
  const {ctx,p,errors,network}=await open(url,{offline:true});
  const raw=await p.evaluate(async({sq,candidate})=>{
   const a=window.__require('audio').audio,c=window.OfflineTestCtx;
   a.init();if(a.ready)await a.ready;
   a.setVolumes(.8,0);
   for(const [t,name,p] of sq){window.OfflineTestTime(t);a.play(name,p)}
   // A short isolated bed after the last cue, using its original control.
   a.music.gain.setValueAtTime(0,0);a.music.gain.setValueAtTime(.25,21);
   const ab=await c.startRendering(),L=ab.getChannelData(0),R=ab.getChannelData(1);
   const pack=a=>{const b=new Uint8Array(a.buffer);let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)};
   const energy=(t0,t1)=>{
     const u=Math.floor(t0*ab.sampleRate),v=Math.floor(t1*ab.sampleRate);
     let sum=0,pk=0;for(let i=u;i<v;i++){sum+=L[i]*L[i]+R[i]*R[i];pk=Math.max(pk,Math.abs(L[i]),Math.abs(R[i]))}
     return {rms:Math.sqrt(sum/(2*(v-u))),peak:pk};
   };
   const assets=candidate?[...a.buffers].map(([key,b])=>[key,b.duration,b.numberOfChannels]):null;
   return {rate:ab.sampleRate,L:pack(L),R:pack(R),max:energy(0,22),bed:energy(21.03,21.95),assets,
     cues:sq.map(([at,id,p])=>[id,p?.kind??null,energy(at+.012,Math.min(at+.33,22))])};
  },{sq:sequence,candidate:i===1});
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  assert(raw.max.peak<.99);
  assert(raw.cues.every(r=>r[2].peak>.004));
  if(i===1){
    assert.equal(raw.assets.length,31);
    assert(raw.assets.every(([,d,ch])=>d>.07&&ch===2));
    assert(raw.bed.rms>.001&&raw.bed.peak<.10);
  }
  const toFloat=s=>{const b=Buffer.from(s,'base64');return new Float32Array(b.buffer,b.byteOffset,b.length/4)};
  writeFileSync(resolve(dir,i===0?'A-original.wav':'B-asmr.wav'),wavStereo(toFloat(raw.L),toFloat(raw.R),raw.rate));
  const {L,R,...details}=raw;report[i===0?'original':'asmr']=details;
  await ctx.close();
 }
 // Actual UI and native game event dispatch with a real AudioContext.
 const {ctx,p,errors,network}=await open(paths[1]);
 await p.locator('[data-action="sandbox"]').click();
 await p.evaluate(async()=>await window.__require('audio').audio.ready);
 await p.evaluate(()=>{
   const a=window.__require('audio').audio;window.qaSounds=[];
   const sample=a.sample;
   a.sample=function(...args){window.qaSounds.push(args[0]);sample.apply(this,args)};
 });
 for (const [i,k] of ['pebble','duck','sponge','bomb','fish','frog','bowling'].entries()){
   await p.locator('.trayitem[data-action="arm:'+k+'"]').click();
   const xy=await p.evaluate(([x,z])=>window.__ripple.project(x,z),[i%2?-.9:.8,-.8+i*.14]);
   await p.locator('#pond').click({position:xy});
   await p.waitForFunction(k=>window.qaSounds.includes(k),k);
 }
 await p.waitForFunction(()=>window.qaSounds.includes('explode'));
 const native=await p.evaluate(()=>{
   const a=window.__require('audio').audio;
   a.setVolumes(0,0);const n=window.qaSounds.length;a.play('capture',{tier:3,combo:3});
   return {running:a.ctx.state,cues:window.qaSounds,sfxMute:a.sfx.gain.value,musicMute:a.music.gain.value,expectedMuteCount:n};
 });
 assert.equal(native.running,'running');assert.equal(native.sfxMute,0);assert.equal(native.musicMute,0);
 assert.equal(native.cues.length,native.expectedMuteCount);assert(native.cues.includes('drop'));assert(native.cues.includes('explode'));
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 report.native= native;
 await ctx.close();
 // Pileup audio stress: deliberately submit 12 near-simultaneous valid cues and 70 weak impacts.
 const stress=await open(paths[1],{offline:true});
 report.stress=await stress.p.evaluate(async()=>{
    const a=window.__require('audio').audio,c=window.OfflineTestCtx;a.init();await a.ready;a.setVolumes(1,0);
    let max=0;
    for(let i=0;i<70;i++){
      window.OfflineTestTime(.5+i*.005);
      a.play('hit',{v:4});a.play('bonk');a.play('hop');
      if(i%4===0){a.play('capture',{combo:5,tier:6});a.play('explode');a.play('land',{kind:'bowling'});}
      max=Math.max(max,a.voices.length);
    }
    const b=await c.startRendering();let peak=0;
    for(let ch=0;ch<2;ch++)for(const x of b.getChannelData(ch))peak=Math.max(peak,Math.abs(x));
    return {voiceLimit:max,peak};
 });
 assert.equal(report.stress.voiceLimit,10);
 assert(report.stress.peak<.99);
 await stress.ctx.close();
 writeFileSync(resolve(dir,'report.json'),JSON.stringify(report,null,2));
 console.log('PASS: same 27-cue schedule A/B, 31 embedded assets decoded, 7 native landings + bomb, exact mute and zero network; stress ',report.stress);
}finally{await browser.close()}
