
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const file = pathToFileURL(resolve(process.argv[2] || 'dist/index.html')).href;
const out = resolve(process.argv[3] || 'qa-tray-drag');
mkdirSync(out, { recursive: true });
const key = 'ripple.revision2.save.v1';
const seed = {v:1,levels:{'1-1':{stars:3,best:30},'1-2':{stars:3,best:25}},loadout:[],seen:[],settings:{quality:'low',lang:'en',sfx:0,music:0,haptics:false}};
const toy = (page,kind) => page.locator('.trayitem[data-action="arm:'+kind+'"]');
const state = page => page.evaluate(k=>{
  const w=window.__ripple.world();
  return {coins:w.coins, started:w.started, actions:w.actions.slice(), count:window.qaDrops.length, saved:localStorage.getItem(k)};
},key);
const assertSame = async (page,prev) => assert.deepEqual(await state(page),prev);
const drag = page => page.locator('.drag-preview:not([hidden])');
const testMessage = async (page,expected) => {
  await page.waitForFunction(expected=>{const el=document.querySelector('.drag-preview');return el&&!el.hidden&&el.dataset.valid===String(expected)},expected,{timeout:5000});
};
async function center(loc){const b=await loc.boundingBox();assert(b);return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)}}
async function point(page,x,z) {
  return page.evaluate(({x,z})=>{
    const p=window.__ripple.project(x,z),b=document.querySelector('#pond').getBoundingClientRect();
    return {x:Math.round(b.left+p.x),y:Math.round(b.top+p.y)};
  },{x,z});
}
async function verifyReticle(page,p) {
  await page.waitForFunction(p=>{
    const box=document.querySelector('.drag-preview:not([hidden]) .drag-target')?.getBoundingClientRect(),aim=window.qaAim;
    if(!box||!aim)return false;const r=__ripple.renderer(),c=r.canvas.getBoundingClientRect(),q=r.project(aim.x,aim.z);
    const touch=navigator.maxTouchPoints>0,px=p.x-c.left,py=p.y-c.top;
    const expectedX=c.left+Math.max(12,Math.min(c.width-12,px+Math.tanh((c.width/2-px)/80)*(touch?42:32)));
    const expectedY=c.top+Math.max(12,Math.min(c.height-12,py-(touch?18:12)));
    return Math.hypot(box.x+box.width/2-expectedX,box.y+box.height/2-expectedY)<1&&Math.hypot(box.x+box.width/2-c.left-q.x,box.y+box.height/2-c.top-q.y)<1;
  },p,{timeout:5000});
}
async function verifyDrop(page,prev,kind,cost,at) {
  const expected=await page.evaluate(p=>{const a=__ripple.world().actions.at(-1);return a.k==='tap'?__ripple.renderer().unproject(p.x,p.y):(window.qaWasDragging?window.qaAim:__ripple.renderer().unproject(p.x,p.y))},at);
  await drag(page).waitFor({state:'detached'});
  const after=await state(page), a=after.actions.at(-1);
  assert.equal(after.coins,prev.coins-cost);
  assert.equal(after.count,prev.count+1);
  assert.equal(after.actions.length,prev.actions.length+1);
  assert.equal(after.saved,prev.saved);
  assert.equal(a.k,kind);
  assert(Math.abs(a.x-expected.x)<1e-8&&Math.abs(a.z-expected.z)<1e-8,'must release at reticle, not raised preview sprite');
  assert.equal(await toy(page,kind).getAttribute('aria-pressed'),'false');
}
function controls(page,touch,cdp) {
  async function send(type,p) {
    if(!touch){if(p)await page.mouse.move(p.x,p.y);if(type==='touchStart')await page.mouse.down();if(type==='touchEnd')await page.mouse.up();return}
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{id:0,x:p.x,y:p.y}]:[]});
  }
  return {
    press:p=>send('touchStart',p), move:p=>send('touchMove',p),
    release:()=>send('touchEnd'),
    cancel:touch?()=>send('touchCancel'):()=>page.keyboard.press('Escape')
  };
}
async function cta(page,selector) {
  const geometry=await page.locator(selector).evaluate(b=>{
    const b0=b.getBoundingClientRect(), arrow=b.querySelector('.arrow');
    const a=arrow.getBoundingClientRect(), range=document.createRange();
    range.selectNodeContents(b.firstChild);
    const txt=range.getBoundingClientRect();
    return {buttonX:b0.left+b0.width/2,buttonY:b0.top+b0.height/2,midX:(txt.left+a.right)/2,
      arrowY:a.top+a.height/2,visible:b0.height>=44&&b0.left>=0&&b0.right<=innerWidth};
  });
  assert(geometry.visible,JSON.stringify(geometry));
  assert(Math.abs(geometry.buttonX-geometry.midX)<=2,JSON.stringify(geometry));
  assert(Math.abs(geometry.buttonY-geometry.arrowY)<=1,JSON.stringify(geometry));
}

for(const [label,mobile] of [['webgl2',false],['canvas2d',true]]) {
  const browser=await chromium.launch({executablePath:process.env.RIPPLE_CHROME||undefined,headless:true,args:[
    '--no-sandbox','--disable-dev-shm-usage',
    ...(label==='webgl2'?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--disable-webgl','--disable-gpu'])
  ]});
  try{
    const context=await browser.newContext({offline:true,locale:'en-US',hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1,
      viewport:mobile?{width:320,height:667}:{width:1440,height:900},reducedMotion:mobile?'reduce':'no-preference'});
    const page=await context.newPage(),errors=[],network=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
    if(!mobile)await page.setDefaultTimeout(12000);
    await page.addInitScript(({key,seed})=>localStorage.setItem(key,JSON.stringify(seed)),{key,seed});
    const cdp=mobile?await context.newCDPSession(page):null;
    const input=controls(page,mobile,cdp);
    await page.goto(file);
    await page.waitForFunction(()=>window.__ripple?.world?.());
    await page.evaluate(async ()=>{
      await document.fonts.ready;
      const d=window.__ripple,p=Object.getPrototypeOf(d.world()),drop=p.drop;
      window.qaDrops=[];
      p.drop=function(...args){window.qaWasDragging=!!window.qaHeld;window.qaHeld=false;window.qaDrops.push(args);return drop.apply(this,args)};
      const r=d.renderer(),air=r.airToy;window.qaPreviewDraws=0;
      r.airToy=function(...args){if(document.querySelector('.drag-preview')?.hasAttribute('data-native')){window.qaPreviewDraws++;window.qaHeld=true;window.qaAim={x:args[2],z:args[3]};}return air.apply(this,args)};
    });
    assert.equal(await page.evaluate(()=>window.__ripple.renderer().kind),label);
    await cta(page,'[data-action="continue"]');
    const home=await page.locator('.homefoot').boundingBox();
    const star=await page.locator('.homeprogress').boundingBox();
    assert(Math.abs(home.x+home.width/2-star.x-star.width/2)<1);
    assert(star.y+star.height<=home.y+home.height);
    if(mobile)await page.locator('#shell').screenshot({path:resolve(out,'RIPPLE-start-portrait.png')});

    // Run campaign inner/outer water drops, cancel, pause and click placement.
    await page.locator('[data-action="continue"]').click();
    await cta(page,'[data-action="start"]');
    await page.locator('[data-action="start"]').click();
    await page.waitForFunction(()=>window.__ripple.screen()==='play'&&window.__ripple.renderer().half[0]<9);
    let first=await state(page);
    const pebble=await center(toy(page,'pebble'));
    const in1=await point(page,-.6,-.8);
    const outside=await page.evaluate(()=>{
      const d=window.__ripple,canvas=document.querySelector('#pond'),b=canvas.getBoundingClientRect();
      for(let y=100;y<Math.round(b.height*.48);y+=12)for(const x of [Math.round(b.left+4),Math.round(b.right-4)]){
        const p=d.renderer().unproject(x,y);
        if(document.elementFromPoint(x,y)===canvas&&!d.world().inZone(p.x,p.z))return {x,y};
      }
      throw Error('No exposed outside-zone position found');
    });
    await input.press(pebble);
    await input.move(in1);
    await testMessage(page,true);
    await verifyReticle(page,in1);
    await assertSame(page,first);
    await input.move(outside);
    await testMessage(page,true);
    await input.release();
    await drag(page).waitFor({state:'detached'});
    await verifyDrop(page,first,'pebble',1,outside);
    await page.locator('[data-action="quickrestart" ]').click();
    first=await state(page);
    assert.equal(await toy(page,'pebble').getAttribute('aria-pressed'),'false');

    await input.press(pebble);
    await input.move(in1);
    await testMessage(page,true);
    await input.cancel();
    if(!mobile)await input.release();
    await drag(page).waitFor({state:'detached'});
    await assertSame(page,first);

    // Force a capture-loss while held; native pause/resume does not receive a stale drop.
    await input.press(pebble);
    await input.move(in1);
    await testMessage(page,true);
    await page.evaluate(()=>document.querySelector('[data-action="pause"]').click());
    await drag(page).waitFor({state:'detached'});
    await input.release();
    await assertSame(page,first);
    await page.locator('[data-action="resume"]').click();

    // A hold commits once, at the precise pointer rather than the animated model.
    await input.press(pebble);
    await input.move(in1);
    await testMessage(page,true);
    await page.waitForTimeout(130);
    await assertSame(page,first);
    await input.release();
    await verifyDrop(page,first,'pebble',1,in1);
    // Stay native: use a short touch tap, or keyboard tray selection then pointer water.
    if(mobile)await toy(page,'pebble').tap();
    else {await toy(page,'pebble').focus();await page.keyboard.press('Enter')}
    assert.equal(await toy(page,'pebble').getAttribute('aria-pressed'),'true');
    const beforeTap=await state(page);
    const in2=await point(page,.2,.8);
    if(mobile)await page.touchscreen.tap(in2.x,in2.y);
    else await page.mouse.click(in2.x,in2.y);
    await verifyDrop(page,beforeTap,'pebble',1,in2);
    if(mobile)await toy(page,'pebble').tap();else await toy(page,'pebble').click();
    assert.equal(await toy(page,'pebble').getAttribute('aria-pressed'),'true');
    const beforeHeld=await state(page);
    await input.press(pebble);
    await input.move(in1);
    await testMessage(page,true);
    const remaining=await page.evaluate(()=>window.__ripple.world().timeLeft);
    await page.waitForFunction(t=>window.__ripple.world().timeLeft<t-.06,remaining);
    const id=await page.evaluate(()=>{
      const b=document.querySelector('.trayitem');
      return Array.from({length:32},(_,i)=>i).find(i=>b.hasPointerCapture(i));
    });
    assert(Number.isInteger(id));
    await page.evaluate(id=>document.querySelector('.trayitem').releasePointerCapture(id),id);
    await input.move(in2);
    await drag(page).waitFor({state:'detached'});
    await input.release();
    await assertSame(page,beforeHeld);
    assert.equal(await toy(page,'pebble').getAttribute('aria-pressed'),'true');
    if(mobile)await toy(page,'pebble').tap();else await toy(page,'pebble').click();
    const beforeWave=await state(page);
    if(mobile)await page.touchscreen.tap(in1.x,in1.y);
    else await page.mouse.click(in1.x,in1.y);
    const afterWave=await state(page);
    assert.equal(afterWave.count,beforeWave.count);
    assert.equal(afterWave.actions.at(-1).k,'tap');

    await page.locator('[data-action="pause"]').click();
    await page.locator('#modal [data-action="map"]').click();
    await page.locator('[data-action="home"]').click();
    await page.locator('[data-action="sandbox"]').click();
    await page.waitForFunction(()=>window.__ripple.screen()==='sandbox'&&document.querySelector('.trayitem img')?.complete);
    assert.equal(await page.locator('.trayitem img').count(),7);
    assert.match(await toy(page,'fish').locator('img').getAttribute('src'),/^data:image\/png/);
    const lab=await state(page);
    const duck=await center(toy(page,'duck'));
    const p1=await point(page,-1.5,.8),p2=await point(page,1.4,-1.9);
    await input.press(duck);
    await input.move(p1);
    await testMessage(page,true);
    await verifyReticle(page,p1);
    await input.move(p2);
    await testMessage(page,true);
    await verifyReticle(page,p2);
    const model=await drag(page).locator('img').boundingBox();
    assert(model.y+model.height/2<p2.y-35);
    if(mobile) {
      assert.equal(await drag(page).locator('img').evaluate(el=>getComputedStyle(el).animationName),'none');
      assert.equal(await drag(page).getAttribute('data-mesh'),null);
    } else {
      await page.waitForFunction(()=>document.querySelector('.drag-preview').hasAttribute('data-mesh')&&window.qaPreviewDraws>1);
    }
    await page.locator('#shell').screenshot({path:resolve(out,'RIPPLE-drag-'+label+'.png')});
    await assertSame(page,lab);
    await input.release();
    await verifyDrop(page,lab,'duck',2,p2);
    // No synthetic arming click, even when releasing over the origin itself.
    const beforeBack=await state(page);
    await input.press(duck);
    await input.move(p1);
    await testMessage(page,true);
    await input.move(duck);
    await testMessage(page,false);
    await input.release();
    await assertSame(page,beforeBack);
    assert.equal(await toy(page,'duck').getAttribute('aria-pressed'),'false');

    assert.deepEqual(errors,[]);
    assert.deepEqual(network,[]);
    console.log('PASS '+label+' '+(mobile?'320x667 CDP touch + reduced motion':'1440x900 mouse + keyboard')+': centered Start/stars; 1:1 aim tracking; valid/invalid/cancel/pause; one native drop; tap preserved; campaign & lab; 7 previews; zero errors/network.');
    await context.close();
  } finally { await browser.close() }
}
