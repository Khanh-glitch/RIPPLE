import assert from 'node:assert/strict';import{chromium,webkit}from'playwright';import{resolve}from'node:path';import{pathToFileURL}from'node:url';import{writeFileSync}from'node:fs';
const reports=[];
for(const[name,type]of[['WebKit',webkit],['Chromium',chromium]]){
 const b=await type.launch(name==='Chromium'?{executablePath:process.env.RIPPLE_CHROME,headless:true,args:['--autoplay-policy=user-gesture-required','--disable-webgl']}:{headless:true});
 try{
 const capability=await b.newPage();const supported=await capability.evaluate(()=>!!(window.AudioContext||window.webkitAudioContext));await capability.close();if(!supported){reports.push({engine:name,skipped:'This Windows browser build does not expose Web Audio'});console.log('SKIP',name,'no Web Audio in this browser build');continue}
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='warning')console.log(m.text())});
 await p.addInitScript(()=>{
  localStorage.setItem('ripple.revision2.save.v1',JSON.stringify({v:1,tutorial:1,settings:{lang:'en',quality:'low',sfx:.8,music:0}}));
  if(!navigator.audioSession)Object.defineProperty(navigator,'audioSession',{value:{type:'auto'}});window.audioChecks={resumes:[],constructors:0};const Native=window.AudioContext||window.webkitAudioContext;
  window.AudioContext=function(...args){const c=new Native(...args);audioChecks.constructors++;let proto=c,desc;while(proto&&!desc){desc=Object.getOwnPropertyDescriptor(proto,'state');proto=Object.getPrototypeOf(proto)}const nativeResume=c.resume.bind(c);let forced='suspended';Object.defineProperty(c,'state',{get:()=>forced||desc.get.call(c)});
   c.resume=function(){audioChecks.resumes.push({state:this.state,trusted:window.lastAudioGesture?.isTrusted??false});forced='';return nativeResume()};window.interruptAudio=async()=>{await c.suspend();forced='interrupted'};return c};
  for(const n of ['touchend','pointerup','click','keydown'])document.addEventListener(n,e=>{window.lastAudioGesture=e},{capture:true});
 });
 await p.goto(pathToFileURL(resolve('dist/index.html')).href);await p.waitForFunction(()=>!!window.__ripple);assert.equal(await p.evaluate(()=>__require('audio').audio.ctx),null);
 await p.locator('[data-action="sandbox"]').tap();await p.evaluate(()=>__require('audio').audio.ready);
 console.log(name,errors,await p.evaluate(()=>({ctx:__require('audio').audio.ctx?.state,loading:__require('audio').audio.loading,checks:audioChecks})));assert.equal(await p.evaluate(()=>__require('audio').audio.buffers.size),31);assert.equal(await p.evaluate(()=>navigator.audioSession.type),'playback');
 assert.equal(await p.evaluate(()=>__require('audio').audio.ctx.state),'running');assert(await p.evaluate(()=>audioChecks.resumes.some(r=>r.state==='suspended'&&r.trusted)));
 // Measure actual decoded audio at the output graph, rather than just resume calls.
 await p.evaluate(()=>{let a=__require('audio').audio;window.meter=a.ctx.createAnalyser();meter.fftSize=256;a.master.connect(meter);window.peak=0;window.measureAudio=()=>{let v=new Float32Array(meter.fftSize);meter.getFloatTimeDomainData(v);peak=Math.max(peak,...v.map(Math.abs));return peak};a.play('tap')});
 for(let i=0;i<8;i++){await p.waitForTimeout(25);await p.evaluate(()=>measureAudio())}assert(await p.evaluate(()=>peak>.001));
 await p.evaluate(()=>interruptAudio());let before=await p.evaluate(()=>audioChecks.resumes.length);await p.touchscreen.tap(190,380);await p.waitForFunction(()=>__require('audio').audio.ctx.state==='running');assert(await p.evaluate(()=>audioChecks.resumes.length)>before);assert.equal(await p.evaluate(()=>__require('audio').audio.ctx.state),'running');
 await p.evaluate(()=>interruptAudio());before=await p.evaluate(()=>audioChecks.resumes.length);await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));assert(await p.evaluate(()=>audioChecks.resumes.length)>before);
 await p.evaluate(()=>interruptAudio());before=await p.evaluate(()=>audioChecks.resumes.length);await p.evaluate(()=>window.dispatchEvent(new Event('pageshow')));assert(await p.evaluate(()=>audioChecks.resumes.length)>before);
 assert.equal(await p.evaluate(()=>audioChecks.constructors),1);assert.deepEqual(errors,[]);
 reports.push({engine:name,decodedClips:31,firstTouchStartsAudio:true,outputPeak:await p.evaluate(()=>peak),interruptedTouchRecovery:true,foregroundRecovery:true,pageShowRecovery:true,singleContext:true,errors});await p.close();
 const muted=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await muted.addInitScript(()=>localStorage.setItem('ripple.revision2.save.v1',JSON.stringify({v:1,tutorial:1,settings:{sfx:0,music:0,quality:'low'}})));await muted.goto(pathToFileURL(resolve('dist/index.html')).href);await muted.waitForFunction(()=>!!window.__ripple);await muted.locator('[data-action="sandbox"]').tap();assert.equal(await muted.evaluate(()=>__require('audio').audio.ctx),null);reports.at(-1).mutedSettingsRespected=true;await muted.close();console.log('PASS',JSON.stringify(reports.at(-1)));
 }finally{await b.close()}
}
writeFileSync(resolve('../work/ripple/runtime-cleanup/mobile-audio-verification.json'),JSON.stringify({note:'Desktop WebKit and touch-emulated Chromium; interruption states are injected. Physical iPhone silent switch and audio route require device confirmation.',reports},null,2));
