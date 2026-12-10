import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';
const url=pathToFileURL(resolve(process.argv[2]||'dist/index.html')).href;
for(const fallback of [false,true]){
 const browser=await chromium.launch({executablePath:process.env.RIPPLE_CHROME,headless:true,args:fallback?['--disable-webgl','--disable-gpu']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{for(const viewport of [{width:320,height:667},{width:390,height:844},{width:320,height:1300},{width:1440,height:900}]){
  const ctx=await browser.newContext({viewport}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);await p.waitForFunction(()=>!!window.__ripple);await p.locator('[data-action="sandbox"]').click();
  const points=await p.evaluate(()=>{const r=__ripple.renderer(),w=__ripple.world(),c=r.canvas.getBoundingClientRect();return [[4,4],[c.width-4,4],[4,c.height-4],[c.width-4,c.height-4]].map(([x,y])=>({pixel:{x:c.left+x,y:c.top+y},world:r.unproject(c.left+x,c.top+y),valid:w.canDrop(r.unproject(c.left+x,c.top+y).x,r.unproject(c.left+x,c.top+y).z)}))});
  // Pixel coordinates and world coordinates deliberately stay separate.
  assert(points.every(p=>p.valid),'all four visible corners must be inside the simulation');
  const rect=await p.locator('#pond').boundingBox();const corners=[[rect.x+4,rect.y+4],[rect.x+rect.width-4,rect.y+4],[rect.x+4,rect.y+rect.height-4],[rect.x+rect.width-4,rect.y+rect.height-4]];
  for(const [x,y] of corners){
   const box=await p.locator('[data-action="arm:pebble"]').boundingBox();await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(x,y,{steps:3});
   assert.equal(await p.locator('.drag-preview').getAttribute('data-valid'),'true','corner should offer a valid drop');
   await p.mouse.up();
  }
  assert.equal(await p.evaluate(()=>__ripple.world().actions.filter(a=>a.k==='pebble').length),4);assert.equal(await p.evaluate(()=>__ripple.world().coins),46);
  assert.deepEqual(errors,[]);console.log('PASS',fallback?'Canvas2D':'WebGL2',viewport.width+'×'+viewport.height,'drag-to-drop succeeds at all four water corners.');await ctx.close();
 }}finally{await browser.close()}
}
