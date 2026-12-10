
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=createRequire(import.meta.url)('playwright');
const path=pathToFileURL(resolve(process.argv[2]||'dist/index.html')).href;
const out=resolve(process.argv[3]||'qa-airborne');
mkdirSync(out,{recursive:true});
const results=[];
const file=(name)=>resolve(out,name);
const close=(a,b,tol=1e-5)=>Math.abs(a-b)<=tol;
for(const [label,touch] of [['webgl2',false],['canvas2d',true]]){
 const browser=await chromium.launch({executablePath:process.env.RIPPLE_CHROME||undefined,headless:true,args:label==='webgl2'?['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--no-sandbox','--disable-webgl','--disable-gpu']});
 try{
  const context=await browser.newContext({offline:true,locale:'en-US',isMobile:touch,hasTouch:touch,deviceScaleFactor:1,
    reducedMotion:'no-preference',viewport:touch?{width:320,height:667}:{width:1440,height:900}});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    let t=0,queued=new Map(),n=0;
    Object.defineProperty(performance,'now',{value:()=>t});
    window.requestAnimationFrame=fn=>{queued.set(++n,fn);return n};
    window.cancelAnimationFrame=id=>queued.delete(id);
    window.nextFrame=(dt=1000/60+.000001)=>{t+=dt;const batch=[...queued.values()];queued.clear();batch.forEach(fn=>fn(t));};
    localStorage.setItem('ripple.revision2.save.v1',JSON.stringify({v:1,settings:{lang:'en',quality:'low',sfx:0,music:0,haptics:false}}));
  });
  await page.goto(path);
  await page.waitForFunction(()=>window.__ripple?.world,{},{polling:20});
  await page.evaluate(async ()=>{await document.fonts.ready;nextFrame()});
  const motion=await page.evaluate(label=>{
    const d=window.__ripple,r=d.renderer(),w=d.world(),c=r.canvas,render=r.render;
    // Same fixed screen region across samples, left of the game title and clear of toys.
    const gl=r.gl, samples=[],energies=[];
    r.render=function(...args){
      render.apply(this,args);
      const {width,height}=c;
      if(gl){const a=new Uint8Array(18*18*4);gl.readPixels(Math.round(width*.28),Math.round(height*.57),18,18,gl.RGBA,gl.UNSIGNED_BYTE,a);samples.push(a)}
      else samples.push(r.ctx.getImageData(Math.round(width*.28),Math.round(height*.43)-18,18,18).data);
      energies.push(w.water.h.reduce((a,b)=>a+Math.abs(b),0));
    };
    for(let i=0;i<72;i++)nextFrame();
    r.render=render;
    const mad=(a,b)=>a.reduce((n,x,i)=>n+(i%4!==3?Math.abs(x-b[i]):0),0)/(a.length*.75);
    return {renderer:r.kind,deltas:[mad(samples[0],samples[21]),mad(samples[21],samples[47]),mad(samples[47],samples[71])],
      minHeightEnergy:Math.min(...energies),maxHeightEnergy:Math.max(...energies),homeActions:w.actions.length};
  },label);
  assert.equal(motion.renderer,label);
  assert.equal(motion.homeActions,0);
  assert(motion.deltas.every(m=>m>.15),JSON.stringify(motion));
  assert(motion.minHeightEnergy>1&&motion.maxHeightEnergy>5,JSON.stringify(motion));
  await page.locator('#shell').screenshot({path:file('home-'+label+'.png')});
  await page.locator('[data-action="sandbox"]').click();
  await page.evaluate(()=>{
    const d=window.__ripple,r=d.renderer(),w=d.world(),nativeDraw=r.toy,ev=w.ev;
    window.record=[];window.lands=[];window.frameId=0;window.kind='duck';
    window.paint=()=>{frameId++;nextFrame()};
    r.toy=function(...args){const isGl=!!r.gl;
      const [kind,x,y,z,sz,t,yaw,clip]=isGl?args:[args[1],args[2],args[3],null,args[4],0,Math.PI/2-args[5],null];
      if(kind===window.kind){
        const p=isGl?r.project(x,z):{x,y};
        const inAir=!!r.recordAir;
        record.push({n:frameId,inAir,kind,x:p.x,y:p.y,r:sz,yaw,tilt:isGl?Array.from(r.gl.getUniform(r.mp,r.drawU('uTilt'))):null,
          anchor:inAir?r.recordAir.p:null,lift:inAir?r.recordAir.lift:null});
      }
      return nativeDraw.apply(this,args);
    };
    const air=r.airToy;
    r.airToy=function(w,kind,x,z,lift,yaw,t,pose){r.recordAir={p:r.project(x,z),lift};try{return air.call(this,w,kind,x,z,lift,yaw,t,pose)}finally{r.recordAir=null}};
    w.ev=function(name,x,z,info){if(name==='land'&&info.kind===window.kind)lands.push({n:frameId,x,z,screen:r.project(x,z)});return ev.call(this,name,x,z,info)};
    paint();
  });
  const cdp=touch?await context.newCDPSession(page):null;
  async function input(mode,p){
    if(touch){await cdp.send('Input.dispatchTouchEvent',{type:{start:'touchStart',move:'touchMove',end:'touchEnd'}[mode],touchPoints:p?[{id:0,x:p.x,y:p.y}]:[]});return}
    if(p)await page.mouse.move(p.x,p.y);
    if(mode==='start')await page.mouse.down();
    if(mode==='end')await page.mouse.up();
  }
  const trace=[];
  for(const [kind,edge] of [['duck',false],['fish',true]]){
    const coords=await page.evaluate(({kind,edge})=>{
      window.kind=kind;window.record=[];window.lands=[];
      const r=window.__ripple.renderer(),b=r.canvas.getBoundingClientRect();
      const s=document.querySelector('.trayitem[data-action="arm:'+kind+'"]').getBoundingClientRect();
      const p=edge?{x:b.width-9,y:b.height*.5}:r.project(1.4,-1.9);
      return {source:{x:Math.round(s.x+s.width/2),y:Math.round(s.y+s.height/2)},target:{x:Math.round(b.left+p.x),y:Math.round(b.top+p.y)}};
    },{kind,edge});
    await input('start',coords.source);
    await input('move',coords.target);
    await page.waitForFunction(p=>{
       const drag=document.querySelector('.drag-preview'),b=drag.querySelector('.drag-target').getBoundingClientRect();
       return !drag.hidden&&drag.dataset.valid==='true'&&Math.hypot(b.x+b.width/2-p.x,b.y+b.height/2-p.y)>5;
    },coords.target,{polling:20,timeout:5000});
    await page.evaluate(()=>{paint();paint();paint()});
    const held=await page.evaluate(()=>record.at(-1));
    const priorYaw=await page.evaluate(()=>record.at(-2).yaw);
    assert(held.inAir&&held.lift>=35&&Math.abs(priorYaw-held.yaw)>1e-4,JSON.stringify(held));
    if(!edge)await page.locator('#shell').screenshot({path:file(label+'-01-held.png')});
    if(!edge)await input('move',{x:coords.target.x+8,y:coords.target.y+6});
    await input('end');
    await page.waitForFunction(kind=>window.__ripple.world().actions.at(-1)?.k===kind,kind,{polling:20,timeout:5000});
    await page.evaluate(()=>paint());
    const release=await page.evaluate(()=>record.at(-1));
    assert(release.inAir&&close(held.x,release.x)&&close(held.y,release.y)&&close(held.r,release.r)&&close(held.yaw,release.yaw),JSON.stringify({held,release}));
    if(!edge)await page.locator('#shell').screenshot({path:file(label+'-02-release.png')});
    await page.evaluate(()=>{for(let i=0;i<11;i++)paint()});
    const mid=await page.evaluate(()=>record.at(-1));
    assert(mid.inAir&&mid.y>release.y+7&&mid.y<mid.anchor.y,JSON.stringify({release,mid}));
    if(!edge)await page.locator('#shell').screenshot({path:file(label+'-03-falling.png')});
    const t=await page.evaluate(()=>{
      const w=window.__ripple.world();
      for(let i=0;i<22&&w.falling.length;i++)paint();
      return {record,land:lands[0],actions:w.actions.slice(),coins:w.coins};
    });
    assert(t.land);
    const inAir=t.record.filter(f=>f.inAir&&f.n>=release.n);
    assert(inAir.length>=13&&inAir.every((f,i)=>close(f.x,release.x)&&f.r<=release.r+1e-6&&(!i||(f.r<=inAir[i-1].r+1e-6&&f.y>=inAir[i-1].y-1e-6))));
    assert(mid.r<release.r,'falling toy should shrink toward water');
    if(label==='webgl2')assert(Math.abs(held.tilt[0])>.1&&Math.abs(mid.tilt[0]-held.tilt[0])>.01,'real mesh pitch should change during the fall');
    const last=inAir.at(-1),contact=t.record.find(f=>!f.inAir&&f.n>=t.land.n);
    assert(contact&&contact.r<release.r*.6,'landed toy should be smaller than held toy');
    assert(contact&&Math.hypot(contact.x-t.land.screen.x,contact.y-t.land.screen.y)<.01&&Math.abs(last.yaw-contact.yaw)<.12,JSON.stringify({last,contact,land:t.land}));
    assert(close(t.land.screen.x,release.anchor.x)&&close(t.land.screen.y,release.anchor.y));
    assert(t.land.screen.y-last.y>=0&&t.land.screen.y-last.y<15);
    assert.equal(t.actions.length,edge?2:1);
    assert.equal(t.coins,edge?44:48);
    if(!edge)await page.locator('#shell').screenshot({path:file(label+'-04-contact.png')});
    trace.push({kind,edge,held,release,mid,last,contact,impact:t.land});
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('[data-action="home"]').click();
  const calm=await page.evaluate(()=>{
    for(let i=0;i<65;i++)paint();
    return window.__ripple.world().water.h.reduce((sum,x)=>sum+Math.abs(x),0);
  });
  assert(calm<.001,'reduced motion must not seed the idle water');
  assert.deepEqual(errors,[]);
  console.log('PASS',label,JSON.stringify({water:motion,calm,boards:trace.map(t=>({kind:t.kind,identityDelta:Math.hypot(t.held.x-t.release.x,t.held.y-t.release.y),descent:t.mid.y-t.release.y,finalStep:t.impact.screen.y-t.last.y}))}));
  results.push({label,motion,reducedEnergy:calm,trace});
  await context.close();
 }finally{await browser.close()}
}
writeFileSync(file('continuity-report.json'),JSON.stringify(results,null,2));
