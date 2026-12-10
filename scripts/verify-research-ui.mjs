import assert from 'node:assert/strict';import {chromium} from 'playwright';import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';import {mkdirSync} from 'node:fs';
const url=pathToFileURL(resolve('dist/index.html')).href,out=resolve('../work/ripple/qa-research');mkdirSync(out,{recursive:true});
for(const touch of [false,true]){
 const browser=await chromium.launch({executablePath:process.env.RIPPLE_CHROME,headless:true,args:touch?['--disable-webgl','--disable-gpu']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{const ctx=await browser.newContext({viewport:touch?{width:320,height:667}:{width:390,height:844},locale:'vi-VN',isMobile:touch,hasTouch:touch}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('ripple.revision2.save.v1',JSON.stringify({v:1,settings:{lang:'vi',quality:'low',sfx:0,music:0}}));let t=0,n=0,q=new Map();Object.defineProperty(performance,'now',{value:()=>t});window.requestAnimationFrame=fn=>{q.set(++n,fn);return n};window.nextFrame=()=>{t+=1000/60+.000001;const list=[...q.values()];q.clear();list.forEach(fn=>fn(t))};});
 await p.goto(url);await p.waitForFunction(()=>!!window.__ripple);await p.evaluate(()=>nextFrame());await p.locator('[data-action="sandbox"]').click();await p.evaluate(()=>{window.originalPond=__ripple.world();window.originalCoins=originalPond.coins});await p.locator('[data-action="trials"]').click();
 const at=async(x,z)=>{const point=await p.evaluate(({x,z})=>{const c=__ripple.renderer().canvas.getBoundingClientRect(),q=__ripple.project(x,z);return {x:c.left+q.x,y:c.top+q.y}},{x,z});if(touch)await p.touchscreen.tap(point.x,point.y);else await p.mouse.click(point.x,point.y)};
 const body=async kind=>p.evaluate(kind=>{const b=__ripple.world().bodies.find(b=>b.kind===kind);return {id:b.id,x:b.x,z:b.z,anchored:b.anchored,stored:b.stored}},kind);
 const advance=async n=>p.evaluate(n=>{for(let i=0;i<n;i++)__ripple.world().step();nextFrame()},n);
 const done=async()=>{assert((await p.locator('#callout').innerText()).includes('✓'));await p.locator('[data-action="trialnext"]').click()};
 await p.locator('[data-action="arm:pebble"]').click();await at(-.55,-.6);await advance(240);await done();
 let duck=await body('duck');await at(duck.x,duck.z);assert.equal((await body('duck')).anchored,false);
 for(let i=0;i<6;i++){duck=await body('duck');const dx=1.6-duck.x,dz=-duck.z,d=Math.hypot(dx,dz)||1;await at(duck.x-dx/d*.95,duck.z-dz/d*.95);await advance(80);duck=await body('duck');if(Math.hypot(duck.x-1.6,duck.z)<.45)break}
 await at(duck.x,duck.z);assert.equal((await body('duck')).anchored,true);await p.evaluate(()=>nextFrame());await done();
 await at(-1.2,0);await advance(100);const sponge=await body('sponge');assert(sponge.stored>=.15);const coins=await p.evaluate(()=>__ripple.world().coins);await at(sponge.x,sponge.z);await advance(2);assert.equal(await p.evaluate(()=>__ripple.world().coins),coins);await done();
 await p.locator('[data-action="arm:bomb"]').click();await at(0,0);await advance(27);const bomb=await body('bomb');await at(bomb.x,bomb.z);await advance(250);await done();
 let fish=await body('fish');await at(fish.x,fish.z);assert(await p.locator('#aimcancel').isVisible());await at(3,1);assert.equal(await p.evaluate(()=>__ripple.world().actions.at(-1).k),'aim');assert.equal(await p.locator('#aimcancel').isVisible(),false);await advance(330);await done();
 const frog=await body('frog');await at(frog.x,frog.z);await at(1.8,0);await p.evaluate(()=>nextFrame());await p.screenshot({path:resolve(out,(touch?'touch':'mouse')+'-route.png')});await advance(300);await done();
 await p.locator('[data-action="arm:bowling"]').click();await at(0,0);await advance(200);assert((await p.locator('#callout').innerText()).includes('✓'));await p.locator('[data-action="trialexit"]').click();assert(await p.evaluate(()=>__ripple.world()===originalPond&&__ripple.world().coins===originalCoins));assert.deepEqual(errors,[]);
 console.log('PASS',touch?'Canvas2D touch':'WebGL2 mouse','all seven playable experiments through real UI; tap-to-use, two-tap commands, no extra charges, return preserves the pond.');await ctx.close();
 }finally{await browser.close()}
}
