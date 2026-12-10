import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
const {chromium}=createRequire(resolve(process.env.RIPPLE_MEDIA_DEPS))('playwright');
const out=resolve('../work/ripple/readme-v2'),errors=[],reports=[];
const browser=await chromium.launch({executablePath:process.env.RIPPLE_CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
async function page(width=900,height=600){
 const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('ripple.revision2.save.v1',JSON.stringify({v:1,tutorial:1,levels:Object.fromEntries(Array.from({length:11},(_,i)=>['1-'+(i+1),{stars:3,best:400}])),settings:{lang:'vi',quality:'high',sfx:0,music:0}}));let time=0,id=0,q=new Map();Object.defineProperty(performance,'now',{value:()=>time});window.requestAnimationFrame=fn=>{q.set(++id,fn);return id};window.nextFrame=()=>{time+=1000/60+.000001;let a=[...q.values()];q.clear();a.forEach(fn=>fn(time))}});
 await p.goto(pathToFileURL(resolve('dist/index.html')).href);await p.waitForFunction(()=>window.__ripple?.renderer()?.bedReady);await p.evaluate(async()=>{await document.fonts.ready;nextFrame()});return p;
}
try{
 for(const name of ['fish','frog','chain','gather']){
  const p=await page();await p.locator('[data-action="sandbox"]').evaluate(el=>el.click());
  await p.addStyleTag({content:'#shell{max-width:none}#ui,#fx{display:none!important}'});
  await p.evaluate(name=>{
   const w=__ripple.world(),r=__ripple.renderer();Object.assign(w,new w.constructor({...w.lv,balls:[],holes:[],budget:99,time:999},true));
   const fit=r.fit;r.fit=function(...a){fit.apply(this,a);this.half=[5.4,3.6];this.center=[0,0]};
   window.sceneEvents=[];const ev=w.ev;w.ev=function(e,x,z,d){sceneEvents.push({e,x,z,...d,tick:this.tick});return ev.call(this,e,x,z,d)};
   const drop=(k,x,z)=>{const id=w.nextId;w.drop(k,x,z);while(w.falling.length)w.step();return w.bodies.find(b=>b.id===id)};
   if(name==='fish'){let f=drop('fish',-2.8,0);f.x=-2.8;f.z=0;f.vx=f.vz=0;f.hx=1;f.hz=0;f.age=0;w.addBall(-1.8,0,0,2);w.addBall(3,2.7,3,1)}
   if(name==='frog'){let f=drop('frog',-3,0);f.x=-3;f.z=0;f.vx=f.vz=0;w.aim(f.id,3,0);w.addBall(1,1,1,1);w.addBall(3,-2.8,3,1)}
   if(name==='chain'){for(const x of [-2,0,2]){let b=drop('bomb',x,0);b.fuse=2}for(const [x,z,c]of[[-2,-1.2,0],[0,1.4,1],[2,-1.3,2],[3,2.6,3]])w.addBall(x,z,c,1);for(const b of w.bodies)if(b.kind==='bomb')b.fuse=2}
   if(name==='gather'){drop('sponge',0,.9);for(const [x,z,c]of[[-2,-1.5,0],[2,-1.5,1],[-2.2,1.5,2],[2.2,1.5,3]])w.addBall(x,z,c,1)}
   for(const k of ['h','v','gx','gz','foam'])w.water[k].fill(0);w.events=[];w.actions=[];w.started=true;nextFrame();window.startTick=w.tick;
  },name);
  mkdirSync(resolve(out,'scenes',name),{recursive:true});
  for(let n=0;n<48;n++){
   await p.evaluate(({name,n})=>{const w=__ripple.world();if(name==='chain'&&n===10)w.use(-2,0);if(name==='gather'&&n===1)w.drop('bowling',0,-.3);if(name==='gather'&&n===28){let s=w.bodies.find(b=>b.kind==='sponge');w.use(s.x,s.z)}for(let i=0;i<3;i++)w.step();nextFrame()},{name,n});
   await p.screenshot({path:resolve(out,'scenes',name,String(n).padStart(3,'0')+'.png')});
  }
  reports.push(await p.evaluate(name=>({name,renderer:__ripple.renderer().kind,events:sceneEvents,actions:__ripple.world().actions,stats:__ripple.world().stats,bodies:__ripple.world().bodies.map(b=>({kind:b.kind,x:b.x,z:b.z,stored:b.stored})),noSymbols:__ripple.effects().forceArrows===0}),name));await p.close();console.log('captured',name);
 }
 const p=await page(1050,780);await p.evaluate(()=>__ripple.goLevel(8));await p.locator('[data-action="start"]').evaluate(el=>el.click());await p.evaluate(()=>{for(let i=0;i<4;i++)nextFrame()});await p.screenshot({path:resolve(out,'media','mode-stillwater.png')});await p.close();
 const lab=await page(1050,780);await lab.locator('[data-action="sandbox"]').evaluate(el=>el.click());await lab.evaluate(()=>{const w=__ripple.world();for(const[k,x,z]of[['duck',-2,0],['sponge',0,-1.5],['fish',-1.5,1.7],['frog',1.5,1.7]]){w.drop(k,x,z);while(w.falling.length)w.step()}for(let i=0;i<3;i++)nextFrame()});await lab.screenshot({path:resolve(out,'media','mode-lab.png')});await lab.close();
 if(errors.length)throw Error(errors.join('\n'));writeFileSync(resolve(out,'scene-capture.json'),JSON.stringify({source:'0a2ae6d3a929bf146604dc391d5fb95b5427e550',notes:'Native WebGL2, 900x600 pixels, 60 Hz simulation captured every four ticks. Camera framed tightly for showcase; all object geometry, physics and water effects unchanged. Scripted arrangements and real drop/use/aim actions in Water Lab.',reports,errors},null,2));
}finally{await browser.close()}

