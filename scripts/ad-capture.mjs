/**
 * RIPPLE ad capture: the untouched renderer/game produces all images and events.
 * Run from RIPPLE checkout with a Vite dev server; images/video stay outside Git.
 * Requires Node, FFmpeg and an externally-installed Playwright or npm module.
 */
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync, writeFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const pw = await import(process.env.RIPPLE_PLAYWRIGHT_MODULE ?
  pathToFileURL(process.env.RIPPLE_PLAYWRIGHT_MODULE).href : 'playwright');
const ROOT = resolve(process.env.RIPPLE_CAPTURE_DIR || '../ad-selects');
const URL = process.env.RIPPLE_CAPTURE_URL || 'http://127.0.0.1:5187';
const FPS = 30;
const captures = {
  '01-one-tap-two-balls': { scene:'merge', frames:105, text:'Tap → merge → pocket', hud:false },
  '02-drag-aim-release': { scene:'drag', frames:116, text:'Native tray drag and ballistic release', hud:true },
  '03-three-bomb-chain': { scene:'chain', frames:96, text:'Detonate one; the next two follow', hud:false },
  '04-sailing-breeze': { scene:'sail', frames:115, text:'Sailboat tacking into live wind; Level 16 scenery', hud:false },
  '05-sky-regatta': { scene:'chute', frames:122, text:'Level 15: actual gift canopy descent and puff', hud:true },
  '06-frog-skip': { scene:'frog', frames:100, text:'Three directed hops, surface impacts', hud:false },
};
const requested = process.argv.slice(2);
for(const k of requested) if(k!=='--runtime'&&!captures[k]) throw Error('Unknown scene: '+k);
const names = requested.length ? requested.filter(n=>captures[n]) : Object.keys(captures);
const errors=[], cwd=process.cwd();
const mut=process.env.RIPPLE_CHROME || undefined;
const browser=await pw.chromium.launch({headless:true,executablePath:mut,args:[
  '--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling',
  '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'
]});
const report = {
  sourceCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',cwd}).trim(),
  fps:FPS, viewport:[1920,1080], mode:'native WebGL2 + app UI; offline camera and fixture only',
  takes:[], errors
};
const ff=(args)=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-y',...args],{cwd,stdio:'inherit'});
mkdirSync(resolve(ROOT,'frames'),{recursive:true});
mkdirSync(resolve(ROOT,'selects'),{recursive:true});
mkdirSync(resolve(ROOT,'proof'),{recursive:true});
async function open() {
  const p=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1,reducedMotion:'no-preference'});
  p.on('pageerror',e=>errors.push(e.stack||String(e)));
  p.on('crash',()=>errors.push('Chromium page crash'));
  await p.addInitScript(()=>localStorage.setItem('ripple.revision3.save.v1',JSON.stringify({
    v:1,tutorial:1,breezeOpen:true,
    levels:Object.fromEntries([...Array(11)].map((_,i)=>['1-'+(i+1),{stars:3,best:999}]).concat([...Array(9)].map((_,i)=>['2-'+(i+1),{stars:3,best:999}]))),
    loadout:[],seen:[],settings:{lang:'en',quality:'high',sfx:0,music:0,haptics:false}
  })));
  await p.goto(URL,{waitUntil:'domcontentloaded',timeout:60000});
  await p.locator('.home').waitFor({timeout:60000});
  await p.locator('#boot').waitFor({state:'detached',timeout:60000});
  await p.evaluate(async()=>{
    const modules=performance.getEntriesByType('resource').map(e=>e.name);
    const matching=base=>modules.find(x=>new URL(x).pathname==='/src/'+base+'.ts');
    if(!matching('game'))throw Error('Use the Vite development server for instrumentation, not a different build');
    const [{game},{World},{ALL_LEVELS},{OBJ_ORDER},{audio}]=await Promise.all(
      ['game','engine/world','engine/levels','engine/defs','audio/audio'].map(k=>import(matching(k)||'/src/'+k+'.ts')));
    if(!game.renderer)throw Error('Production renderer not attached');
    window.RA={game,World,ALL_LEVELS,OBJ_ORDER,audio};
    await document.fonts.ready;
  });
  return p;
}
async function runtime(p) {
  const out=[];
  for(const [id,idx] of [['Stillwater',8],['Breeze / Boomerang Loop',16]]) {
    await p.locator('.home-link').first().click();
    await p.locator('.lvcard').nth(idx).click();
    await p.locator('.brief h2').waitFor();
    const brief=await p.locator('.brief h2').innerText();
    await p.locator('.brief .btn-primary').click();
    await p.locator('.play-hud').waitFor();
    await p.waitForTimeout(450);
    const mark=await p.evaluate(()=>{const g=RA.game,r=g.renderer,gl=r.g;return{now:performance.now(),submitted:r.framesSubmitted,deferred:r.framesDeferred,renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)};});
    await p.waitForTimeout(2250);
    const end=await p.evaluate(()=>{const g=RA.game,r=g.renderer;return{actual:r.framesSubmitted,now:performance.now(),deferred:r.framesDeferred,pixels:[r.w,r.h],gl:r.g.getError(),lost:r.g.isContextLost(),screen:g.screen};});
    out.push({id,brief,route:'Home > Levels > Brief > Start',fps:Math.round((end.actual-mark.submitted)*10000/(end.now-mark.now))/10,deferred:end.deferred-mark.deferred,renderer:mark.renderer,...end});
    await p.screenshot({path:resolve(ROOT,'proof','runtime-'+idx+'.jpg'),type:'jpeg',quality:95});
    await p.reload({waitUntil:'domcontentloaded'});await p.locator('#boot').waitFor({state:'detached',timeout:60000});await p.locator('.home').waitFor();
    await p.evaluate(async()=>{const path=performance.getEntriesByType('resource').find(e=>new URL(e.name).pathname==='/src/game.ts').name;window.RA={game:(await import(path)).game};});
  }
  report.runtime=out;console.log('Runtime '+JSON.stringify(out));
}
async function stage(p, meta) {
  const {scene}=meta;
  if(!meta.hud) await p.addStyleTag({content:'.ui{visibility:hidden!important}'});
  await p.evaluate(({scene,hud})=>{
    const {game:g,World,ALL_LEVELS,OBJ_ORDER}=RA,r=g.renderer;
    const last=requestAnimationFrame(()=>{});for(let i=0;i<=last;i++)cancelAnimationFrame(i);
    let seed=14600;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const drop=(w,k,x,z)=>{ w.drop(k,x,z,{y:.002}); for(let j=0;j<5;j++)w.step(); return w.bodies.findLast(b=>b.kind===k&&!b.dead); };
    if(scene==='drag') g.startLab();
    else if(scene==='chute') {g.openLevel(14);g.playCurrent();}
    else {
      let lv={id:'lab-ad-'+scene,name:{en:'Water Lab',vi:'Water Lab'},zone:[{t:'c',x:0,z:0,a:5.4,b:5.4,r:0}],balls:[],holes:[],
        time:999,budget:99,objects:OBJ_ORDER,minScore:0,stars:[[],[],[]],hints:[]};
      if(scene==='merge')lv.holes=[{x:2.53,z:0,c:2,t:2}];
      if(scene==='sail')lv={...ALL_LEVELS[15],id:'lab-ad-sail',balls:[],holes:[],budget:99,objects:OBJ_ORDER};
      const w=new World(lv,true,false,4242);g.setWorld(w);g.screen='play';g.lab=true;g.paused=false;g.selected=OBJ_ORDER.slice();
      if(scene==='merge'){w.addBall(-1.5,0,2,1);w.addBall(-.3,0,2,1);}
      if(scene==='chain'){
        for(const x of [-1.9,0,1.9])drop(w,'bomb',x,0);
        for(const [x,z,c] of [[-2.2,-1,0],[-.2,1.3,1],[2,-1.05,2],[2.4,1.3,3]])w.addBall(x,z,c,1);
        for(const b of w.bodies){if(b.kind==='bomb')b.fuse=8;}
      }
      if(scene==='frog'){const b=drop(w,'frog',-3,0);w.aim(b.id,3,0);w.addBall(.7,1,1,1);w.addBall(2.6,-1.4,3,1);}
      if(scene==='sail'){for(let j=0;j<92;j++)w.step();const b=drop(w,'sail',-1.9,-2.2);w.aim(b.id,-2,3.3);w.addBall(-1.45,-1,0,1);w.addBall(1.35,1.4,2,1);}
    }
    const w=g.world;
    w.started=true; w.events=[]; RA.origFit=r.fit.bind(r);
    let step=0;const rev=[r.w,r.h];
    if(!hud)r.fit=()=>{
      const u=1-Math.exp(-step*.82), target=scene==='merge'?[-.12+.66*u,0,3.92-.25*u]:
        scene==='chain'?[.10+.24*u,-.03,4.45-.26*u]:scene==='frog'?[-.65+1.08*u,.13,4.75]:
        [-.6+.52*u,-.21+.36*u,5.68-.29*u];
      target[2]=Math.max(3.5,target[2]);
      r.target={c:[target[0],target[1]],h:[target[2],target[2]*1080/1920]};
      r.center=r.target.c.slice();r.half=r.target.h.slice();
    };
    RA.baseTick=w.tick;RA.events=[]; RA.hold=[]; RA.phys=[];RA.now=50000;g.last=RA.now-1000/30;
    RA.setStep=(x)=>step=x; RA.scene=scene; RA.logicalFrame=0;
    const ev=w.ev.bind(w);
    w.ev=(event,x,z,data)=>{RA.events.push({event,x,z,tick:w.tick,frame:RA.logicalFrame,...data});ev(event,x,z,data);};
    for(let j=0;j<3;j++){r.render(w,0,{...g.ui,mode:'play'},42);r.g.finish();}
    w.events=[];RA.events=[]; g.refresh();
  },meta);
}
async function record(p,id,meta) {
  if(meta.scene==='drag')await p.locator('[data-tray] button').first().waitFor();
  if(meta.scene==='chute')await p.locator('.play-hud').waitFor();
  const dir=resolve(ROOT,'frames',id);mkdirSync(dir,{recursive:true});
  let from=null,target=null;
  if(meta.scene==='drag'){
    const toy=p.locator('[data-tray] button[aria-label^="Rubber Duck"]').first();
    const b=await toy.boundingBox();
    if(!b)throw Error('Duck tray hit did not have a position');
    from={ x:b.x+b.width/2, y:b.y+b.height/2 };
    target=await p.evaluate(()=>{const q=RA.game.renderer.project(.75,.18);return{x:q.x,y:q.y+30};});
  }
  for(let i=0;i<meta.frames;i++){
    if(meta.scene==='drag'){
      if(i===6){await p.mouse.move(from.x,from.y);await p.mouse.down();}
      if(i>=7&&i<=29){
        const u=(i-6)/23,s=u*u*(3-2*u);
        await p.mouse.move(from.x+(target.x-from.x)*s,target.y+(from.y-target.y)*(1-s)-58*Math.sin(Math.PI*u));
      }
      if(i===51)await p.mouse.up();
    }
    const info=await p.evaluate(({i,scene})=>{
      const {game:g}=RA,w=g.world,r=g.renderer;
      RA.logicalFrame=i;
      RA.setStep(i/30);
      if(scene==='merge'&&[6,37,64].includes(i)&&w.aliveBalls().length){
        const b=w.aliveBalls().sort((a,b)=>a.x-b.x)[0];w.tap(b.x-.8,b.z);
      }
      if(scene==='chain'&&i===10)w.use(-1.9,0);
      if(scene==='sail'&&i===5){const b=w.bodies.find(x=>x.kind==='sail');if(b)w.aim(b.id,-1.55,2.4);}
      if(scene==='chute'&&i>=70&&i<=94&&i%6===4){const a=w.air.find(x=>x.chute>0);if(a)w.puff(a,a.x-1,a.z);}
      const before=r.framesSubmitted;
      g.frame(RA.now+i*1000/30);
      r.g.finish();
      if(r.framesSubmitted<=before)throw Error('Not a fresh render at frame '+i);
      const ge=r.g.getError();if(r.blocked||r.g.isContextLost()||ge)throw Error('WebGL frame '+i+': '+ge);
      if(scene==='drag'){
        const h=g.hand; if(i<=52) RA.hold.push({i,kind:h?.kind,valid:h?.valid,active:h?.active,land:h?.land??null,x:h?.x,z:h?.z});
        const entity=w.air.find(x=>x.kind==='duck')||w.bodies.findLast(x=>x.kind==='duck');
        if(entity&&i>=50&&i<=85)RA.phys.push({i,x:entity.x,z:entity.z,y:entity.y});
      }
      return [r.w,r.h];
    },{i,scene:meta.scene});
    if(info[0]!==1920||info[1]!==1080)throw Error('Unexpected frame dimensions: '+info.join('x'));
    await p.screenshot({path:resolve(dir,String(i).padStart(4,'0')+'.jpg'),type:'jpeg',quality:94,timeout:30000});
    if(i%35===0)console.log(id+' '+i+'/'+meta.frames);
  }
  const events=await p.evaluate(()=>({events:RA.events,stats:RA.game.world.stats,hold:RA.hold,drop:RA.phys,framesSubmitted:RA.game.renderer.framesSubmitted,glError:RA.game.renderer.g.getError(),contextLost:RA.game.renderer.g.isContextLost()}));
  const test={merge:['merge','capture'],drag:['drop','land'],chain:['explode'],sail:['sail_trim'],chute:['gift','puff'],frog:['hop']}[meta.scene];
  for(const e of test){ if(!events.events.some(x=>x.event===e))console.warn(id+' has no '+e+' in captured segment (see journal)'); }
  const out=resolve(ROOT,'selects',id+'.mp4');
  ff(['-framerate',String(FPS),'-start_number','0','-i',resolve(dir,'%04d.jpg'),'-an','-c:v','libx264','-preset','veryfast','-crf','15','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-movflags','+faststart',out]);
  const key=({merge:25,drag:46,chain:36,sail:54,chute:78,frog:30})[meta.scene];
  const proof=resolve(ROOT,'proof',id+'.jpg');
  ff(['-i',resolve(dir,String(key).padStart(4,'0')+'.jpg'),'-vf','scale=960:-2:flags=lanczos','-frames:v','1','-q:v','2',proof]);
  report.takes.push({id,frames:meta.frames,variant:meta.text,pixels:[1920,1080],fps:FPS,length:meta.frames/FPS,bytes:statSync(out).size,mode:meta.hud?'native HUD':'capture-only closer camera, clean plate',...events});
  writeFileSync(resolve(ROOT,id+'.json'),JSON.stringify(report.takes.at(-1),null,2)+'\n');
  console.log('DONE '+id+' '+statSync(out).size+' bytes '+JSON.stringify(events.stats));
}
try{
  if(requested.includes('--runtime')){const p=await open();try{await runtime(p);}finally{await p.close();}}
  for(const id of names){const p=await open();try{await stage(p,captures[id]);await record(p,id,captures[id]);}finally{await p.close();}}
  if(errors.length)throw Error(errors.join('\n'));
}finally{
  writeFileSync(resolve(ROOT,'capture-report.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
