import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
const out=resolve('../work/ripple/qa-visual-functions');mkdirSync(out,{recursive:true});const report=[];
for(const touch of [false,true]){
 const browser=await chromium.launch({executablePath:process.env.RIPPLE_CHROME,headless:true,args:touch?['--disable-webgl','--disable-gpu']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const ctx=await browser.newContext({viewport:touch?{width:320,height:667}:{width:390,height:844},locale:'vi-VN',isMobile:touch,hasTouch:touch,reducedMotion:touch?'reduce':'no-preference'}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{localStorage.setItem('ripple.revision2.save.v1',JSON.stringify({v:1,settings:{lang:'vi',quality:'low',sfx:0,music:0}}));let time=0,n=0,q=new Map();Object.defineProperty(performance,'now',{value:()=>time});window.requestAnimationFrame=fn=>{q.set(++n,fn);return n};window.nextFrame=()=>{time+=1000/60+.000001;const list=[...q.values()];q.clear();list.forEach(fn=>fn(time))};});
  await p.goto(pathToFileURL(resolve('dist/index.html')).href);await p.waitForFunction(()=>!!window.__ripple);await p.evaluate(()=>nextFrame());await p.locator('[data-action="sandbox"]').click();
  const setup=async(toys,balls)=>{await p.locator('[data-action="refill"]').click();await p.evaluate(({toys,balls})=>{const w=__ripple.world(),lv={...w.lv,balls:[],holes:[],time:999,budget:99};Object.assign(w,new w.constructor(lv,true));for(const [kind,x,z] of toys){w.drop(kind,x,z);while(w.falling.length)w.step()}for(const [x,z,c=0,t=1,vx=0,vz=0] of balls){const b=w.addBall(x,z,c,t);b.vx=vx;b.vz=vz}for(const key of ['h','v','gx','gz','foam'])w.water[key].fill(0);w.events=[];w.actions=[];w.coins=99;nextFrame()},{toys,balls})};
  const advance=async n=>p.evaluate(n=>{for(let i=0;i<n;i++)__ripple.world().step();nextFrame()},n);
  const has=async(kind,state)=>assert((await p.evaluate(()=>__ripple.effects().cues)).some(c=>c.kind===kind&&c.state===state),kind+' missing '+state);
  const shot=async name=>p.screenshot({path:resolve(out,(touch?'touch-':'mouse-')+name+'.png')});
  const at=async(x,z)=>{const pt=await p.evaluate(({x,z})=>{const q=__ripple.project(x,z),r=__ripple.renderer().canvas.getBoundingClientRect();return {x:q.x+r.left,y:q.y+r.top}},{x,z});if(touch)await p.touchscreen.tap(pt.x,pt.y);else await p.mouse.click(pt.x,pt.y)};
  await setup([],[[0,0],[0,1.1,2]]);await p.locator('[data-action="arm:pebble"]').click();assert.equal(await p.locator('#toolhelp').innerText(),'');await at(-.55,0);await advance(24);await has('pebble','strike');await advance(8);await shot('stone');
  await setup([['duck',0,0]],[[-1.35,0,0,1,4,0]]);await has('duck','anchored');await advance(12);await has('duck','bounce');await advance(8);await shot('duck');await at(0,0);await p.evaluate(()=>nextFrame());await has('duck','free');
  await setup([['sponge',0,0]],[[1.2,.4,0,1,1,0]]);await p.evaluate(()=>__ripple.world().tap(-1.2,0));await advance(20);await has('sponge','charging');await has('sponge','braking');await shot('sponge-intake');await advance(75);await at(0,0);await p.evaluate(()=>nextFrame());await has('sponge','release');await has('sponge','pulse');await advance(8);await shot('sponge-release');
  await setup([['bomb',-1.2,0],['bomb',1.2,0]],[[0,1.4],[0,-1.4,2]]);await has('bomb','chain-link');await shot('bomb-fuse');await at(-1.2,0);await advance(2);await has('bomb','ignite');await has('bomb','pulse');await advance(8);await shot('bomb-chain');
  await setup([['fish',-1.1,0]],[[0,0,0,2]]);await p.evaluate(()=>{const w=__ripple.world(),b=w.bodies.find(b=>b.kind==='fish');b.hx=1;b.hz=0;b.targetId=w.aliveBalls()[0].id;nextFrame()});await has('fish','motor');await has('fish','force');await shot('fish');
  await setup([['frog',-2,0]],[[-.4,.5],[1,.5]]);await p.evaluate(()=>{const w=__ripple.world(),b=w.bodies.find(b=>b.kind==='frog');w.aim(b.id,2,0);nextFrame()});await has('frog','route');await advance(44);await has('frog','pulse');await advance(8);await shot('frog');
  await setup([['bomb',0,-1.4]],[[-1,0],[1,.3,2]]);await p.evaluate(()=>{__ripple.world().fields.push({kind:'bowling',x:0,z:0,age:.25,burst:false});nextFrame()});await has('bowling','gather');await has('bowling','force');await shot('bowling');
  // A held tool previews a handoff before payment; cancelling leaves the board untouched.
  const box=await p.locator('[data-action="arm:bomb"]').boundingBox(),dest=await p.evaluate(()=>{const r=__ripple.renderer().canvas.getBoundingClientRect(),q=__ripple.project(0,0);return {x:r.left+q.x,y:r.top+q.y}}),before=await p.evaluate(()=>__ripple.world().coins);
  let cdp;if(touch){cdp=await ctx.newCDPSession(p);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[dest]})}else{await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(dest.x,dest.y)}
  await p.evaluate(()=>{nextFrame();nextFrame()});await has('bomb','preview');await has('combination','preview');await shot('preview-handoff');
  if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});else{await p.keyboard.press('Escape');await p.mouse.up()}assert.equal(await p.evaluate(()=>__ripple.world().coins),before);
  await at(0,-1.4);await advance(2);await has('combination','bowling+bomb');await advance(8);await shot('handoff');
  // Nearby inventory is not a recipe: no force on a ball means no handoff badge.
  await setup([['fish',-3,0],['sponge',3,0]],[[0,3]]);assert.equal(await p.evaluate(()=>__ripple.effects().combinations),0);await p.locator('[data-action="refill"]').click();await p.evaluate(()=>nextFrame());assert.equal(await p.evaluate(()=>__ripple.effects().combinations),0);
  assert.deepEqual(errors,[]);report.push({renderer:touch?'Canvas2D':'WebGL2',input:touch?'touch, reduced motion':'mouse',sevenFunctions:true,actualHandoff:true,noProximityCombo:true,noAutomaticTextPanel:true,errors});console.log('PASS',JSON.stringify(report.at(-1)));await ctx.close();
 }finally{await browser.close()}
}
writeFileSync(resolve(out,'verification.json'),JSON.stringify(report,null,2));
