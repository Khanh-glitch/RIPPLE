import assert from 'node:assert/strict';import {chromium} from 'playwright';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {mkdirSync} from 'node:fs';
const url=pathToFileURL(resolve(process.argv[2]||'dist/index.html')).href,out=resolve('../work/ripple/qa-roles');mkdirSync(out,{recursive:true});
for(const fallback of [false,true]){
 const browser=await chromium.launch({executablePath:process.env.RIPPLE_CHROME,headless:true,args:fallback?['--disable-webgl','--disable-gpu']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{const ctx=await browser.newContext({viewport:fallback?{width:320,height:667}:{width:390,height:844},locale:'vi-VN'}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('ripple.revision2.save.v1',JSON.stringify({v:1,settings:{quality:'low',sfx:0,music:0,lang:'vi'}}));let t=0,n=0,q=new Map();Object.defineProperty(performance,'now',{value:()=>t});window.requestAnimationFrame=fn=>{q.set(++n,fn);return n};window.nextFrame=()=>{t+=1000/60+.000001;const list=[...q.values()];q.clear();list.forEach(fn=>fn(t))};});
 await p.goto(url);await p.waitForFunction(()=>!!window.__ripple);await p.evaluate(()=>nextFrame());await p.locator('[data-action="sandbox"]').click();assert.equal(await p.locator('.impact-effects').count(),0,'the rolled-back splash layer must be absent');
 for(const kind of ['pebble','duck','sponge','bomb','fish','frog','bowling']){
  await p.locator('[data-action="refill"]').click();await p.evaluate(()=>nextFrame());await p.locator('[data-action="arm:'+kind+'"]').click();assert.equal(await p.locator('#toolhelp').innerText(),'','function must be shown on the pond rather than an automatic text panel');
  const point=await p.evaluate(()=>__ripple.project(0,0));await p.mouse.click(point.x,point.y);await p.evaluate(()=>{const w=__ripple.world();while(w.falling.length)w.step();nextFrame()});assert.equal(await p.evaluate(k=>__ripple.world().stats.used[k],kind),1);
  if(kind==='bowling'){
   assert.equal(await p.evaluate(()=>__ripple.world().fields.length),1);await p.screenshot({path:resolve(out,(fallback?'canvas2d':'webgl2')+'-gather.png')});await p.evaluate(()=>{for(let i=0;i<66;i++)__ripple.world().step();nextFrame()});assert(await p.evaluate(()=>__ripple.world().fields[0]?.burst));
  }
 }
 assert.deepEqual(errors,[]);await p.locator('[data-action="refill"]').click();assert.equal(await p.evaluate(()=>__ripple.world().fields.length),0);console.log('PASS',fallback?'Canvas2D':'WebGL2','seven wordless tool placements, real placements, gather/settle cues, reset; recent splash update removed; no runtime errors.');await ctx.close();
 }finally{await browser.close()}
}
