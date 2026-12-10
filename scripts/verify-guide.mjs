import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const url=pathToFileURL(resolve(process.argv[2]||'dist/index.html')).href;
for(const fallback of [false,true]){
 const browser=await chromium.launch({executablePath:process.env.RIPPLE_CHROME,headless:true,args:fallback?['--disable-webgl','--disable-gpu']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const ctx=await browser.newContext({viewport:fallback?{width:320,height:667}:{width:390,height:844},hasTouch:fallback,isMobile:fallback,locale:'vi-VN',reducedMotion:fallback?'reduce':'no-preference'});
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{let t=0,n=0,q=new Map();Object.defineProperty(performance,'now',{value:()=>t});window.requestAnimationFrame=fn=>{q.set(++n,fn);return n};window.nextFrame=()=>{t+=50;const callbacks=[...q.values()];q.clear();callbacks.forEach(fn=>fn(t))};});
  await p.goto(url);await p.waitForFunction(()=>!!window.__ripple);await p.evaluate(()=>nextFrame());
  await p.locator('[data-action="continue"]').click();await p.evaluate(()=>nextFrame());
  assert.equal(await p.locator('#modal').count(),0);assert.equal(await p.locator('#shell').getAttribute('data-guide'),'0');
  const tap=async(x,y)=>fallback?p.touchscreen.tap(x,y):p.mouse.click(x,y);
  const cue=()=>p.locator('#learn-cue').evaluate(el=>{const b=el.getBoundingClientRect();return {x:b.x,y:b.y}});
  const progress=async n=>{for(let i=0;i<35;i++){if(await p.locator('#shell').getAttribute('data-guide')!==String(n))break;await p.evaluate(()=>nextFrame())}await p.evaluate(()=>nextFrame())};
  // Nothing advances without a meaningful player action.
  await p.evaluate(()=>{for(let i=0;i<12;i++)nextFrame()});assert.equal(await p.locator('#shell').getAttribute('data-guide'),'0');
  await p.locator('[data-action="learnretry"]').click();await p.evaluate(()=>nextFrame());assert.equal(await p.evaluate(()=>__ripple.world().stats.captured),0);
  for(let stage=0;stage<2;stage++){
   for(let attempt=0;attempt<5;attempt++){
    const pos=await cue();assert(pos.x>=0&&pos.x<= (fallback?320:390)&&pos.y>100&&pos.y<(fallback?600:800),JSON.stringify({stage,attempt,pos}));await tap(pos.x,pos.y);
    const done=await p.evaluate(stage=>{const w=__ripple.world();for(let i=0;i<240;i++)w.step();nextFrame();return stage===0?w.stats.captured>0:w.stats.merges>0&&w.stats.captured>0},stage);if(done)break;
   }
   assert(await p.evaluate(stage=>stage===0?__ripple.world().stats.captured>0:__ripple.world().stats.merges>0&&__ripple.world().stats.captured>0,stage));await progress(stage);assert.equal(await p.locator('#shell').getAttribute('data-guide'),String(stage+1));
  }
  const from=await p.locator('[data-action="arm:duck"]').boundingBox(),to=await cue();
  if(fallback){await p.locator('[data-action="arm:duck"]').tap();await tap(to.x,to.y)}
  else{await p.mouse.move(from.x+from.width/2,from.y+from.height/2);await p.mouse.down();await p.mouse.move(to.x,to.y,{steps:5});await p.evaluate(()=>nextFrame());await p.mouse.up()}
  await p.evaluate(()=>{for(let i=0;i<20;i++)__ripple.world().step();nextFrame()});
  assert.equal(await p.evaluate(()=>__ripple.world().stats.used.duck),1);
  const hit=await cue();await tap(hit.x,hit.y);await p.evaluate(()=>{for(let i=0;i<240;i++)__ripple.world().step();nextFrame()});
  assert(await p.evaluate(()=>__ripple.world().bodies.some(b=>b.kind==='ball'&&b.assisted.duck>0)));await progress(2);
  assert.equal(await p.locator('#shell').getAttribute('data-guide'),null);assert.equal(await p.evaluate(()=>__ripple.screen()),'play');assert.equal(await p.evaluate(()=>__ripple.world().started),false);assert.equal(await p.evaluate(()=>__ripple.world().stats.used.duck||0),0);
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('ripple.revision2.save.v1')).tutorial),1);
  await p.evaluate(()=>{window.savedWorld=__ripple.world();window.savedTick=savedWorld.tick});await p.locator('[data-action="howto"]').click();await p.evaluate(()=>{for(let i=0;i<6;i++)nextFrame()});await p.locator('[data-action="learnskip"]').click();
  assert(await p.evaluate(()=>__ripple.world()===savedWorld&&__ripple.world().tick===savedTick));
  await p.locator('[data-action="quickrestart"]').click();assert.equal(await p.locator('#learn-cue').count(),0);assert.equal(await p.locator('#modal').count(),0);
  assert.deepEqual(errors,[]);console.log('PASS',fallback?'Canvas2D touch 320×667':'WebGL2 drag 390×844','playable capture → merge → duck bounce; retry, skip, save and resume; no text modal or errors.');
  await ctx.close();
 }finally{await browser.close()}
}
