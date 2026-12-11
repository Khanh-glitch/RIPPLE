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
const cinema=process.argv.includes('--cinema');
const portrait=cinema||process.argv.includes('--portrait');
const css=portrait?{width:540,height:960}:{width:1920,height:1080};
const dpr=portrait?2:1;
const pixels=[css.width*dpr,css.height*dpr];
const ROOT = resolve(process.env.RIPPLE_CAPTURE_DIR || (cinema?'../ad-selects-cinema':portrait?'../ad-selects-portrait':'../ad-selects'));
const URL = process.env.RIPPLE_CAPTURE_URL || 'http://127.0.0.1:5187';
const FPS = 30;
const captures = {
  '01-one-tap-two-balls': { scene:'merge', frames:105, text:'Tap → merge → pocket', hud:false },
  '02-drag-aim-release': { scene:'drag', frames:116, text:'Native tray drag and ballistic release', hud:true },
  '03-three-bomb-chain': { scene:'chain', frames:96, text:'Detonate one; the next two follow', hud:false },
  '04-sailing-breeze': { scene:'sail', frames:115, text:'Sailboat tacking into live wind; Level 16 scenery', hud:false },
  '05-sky-regatta': { scene:'chute', frames:122, text:'Level 15: actual gift canopy descent and puff', hud:true },
  '06-frog-skip': { scene:'frog', frames:100, text:'Three directed hops, surface impacts', hud:false },
  ...(cinema?{
    '07-bowling-and-sponge':{scene:'gather',frames:202,text:'Bowling trough groups the balls; sponge absorbs and releases a stored wave',hud:false},
    '08-windbreak-shelter':{scene:'shelter',frames:222,text:'Windbreak swings broadside, diverting the wind and making a sheltered lane',hud:false},
    '09-duck-bank-and-pocket':{scene:'bank',frames:196,text:'Drop the duck, bank the moving ball sideways, then score in the pocket',hud:false}
  }:{}),
};
const mobileFrames={merge:186,drag:198,chain:186,sail:210,chute:225,frog:186,gather:202,shelter:222,bank:196};
if(portrait)for(const c of Object.values(captures)){c.hud=true;c.frames=mobileFrames[c.scene];}
if(cinema)for(const c of Object.values(captures)){c.hud=false;c.frames=({drag:165,merge:162,chain:156,sail:189,chute:207,frog:168,gather:202,shelter:222,bank:196})[c.scene];}
const requested = process.argv.slice(2).filter(x=>!['--portrait','--cinema'].includes(x));
for(const k of requested) if(k!=='--runtime'&&!captures[k]) throw Error('Unknown scene: '+k);
const names = requested.length ? requested.filter(n=>captures[n]) : Object.keys(captures).filter(n=>n!=='09-duck-bank-and-pocket');
const errors=[], cwd=process.cwd();
const mut=process.env.RIPPLE_CHROME || undefined;
const browser=await pw.chromium.launch({headless:true,executablePath:mut,args:[
  '--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling',
  '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',
  ...(process.env.RIPPLE_SOFTWARE_GL==='1'?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[])
]});
const report = {
  sourceCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',cwd}).trim(),
  fps:FPS, viewport:pixels, layout:{...css,dpr,touch:portrait}, mode:'native WebGL2 + app UI; offline camera and fixture only',
  takes:[], errors
};
const ff=(args)=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-y',...args],{cwd,stdio:'inherit'});
mkdirSync(resolve(ROOT,'frames'),{recursive:true});
mkdirSync(resolve(ROOT,'selects'),{recursive:true});
mkdirSync(resolve(ROOT,'proof'),{recursive:true});
const pageCDP=new WeakMap();
async function open() {
  const p=await browser.newPage({viewport:css,deviceScaleFactor:dpr,isMobile:portrait,hasTouch:portrait,reducedMotion:'reduce'});
  const cdp=await p.context().newCDPSession(p);
  pageCDP.set(p,cdp);
  const safe=portrait&&await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:40,right:50,bottom:98,left:24}}).then(()=>true,()=>false);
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
  if(portrait){
    const actual=await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--sab').trim());
    if(!safe||actual==='0px')await p.addStyleTag({content:':root{--sat:40px;--sar:50px;--sab:98px;--sal:24px}'});
  }
  await p.evaluate(async()=>{
    const modules=performance.getEntriesByType('resource').map(e=>e.name);
    const matching=base=>modules.find(x=>new URL(x).pathname==='/src/'+base+'.ts');
    if(!matching('game'))throw Error('Use the Vite development server for instrumentation, not a different build');
    const [{game},{World},{ALL_LEVELS},{OBJ_ORDER},{audio}]=await Promise.all(
      ['game','engine/world','engine/levels','engine/defs','audio/audio'].map(k=>import(matching(k)||'/src/'+k+'.ts')));
    if(!game.renderer)throw Error('Production renderer not attached');
    window.RA={game,World,ALL_LEVELS,OBJ_ORDER,audio,baseFit:game.renderer.fit.bind(game.renderer),baseConsume:game.renderer.consume.bind(game.renderer),baseHudInsets:game.setHudInsets.bind(game),baseProject:game.renderer.project.bind(game.renderer),baseUnproject:game.renderer.unproject.bind(game.renderer),baseOverlay:game.renderer.drawOverlay.bind(game.renderer)};
    for(const type of ['pointerdown','pointermove','pointerup'])document.addEventListener(type,e=>{
      if(RA.recordInput)RA.input.push({type,pointerType:e.pointerType,trusted:e.isTrusted,x:e.clientX,y:e.clientY,frame:RA.logicalFrame});
    },true);
    await document.fonts.ready;
  });
  if(cinema&&!await p.evaluate(()=>{const r=RA.game.renderer;return !!r.g.getUniformLocation(r.wpCalm,'uCinema');}))throw Error('Start scripts/ad-cinema-vite.mjs for --cinema');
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
  meta={...meta,portrait,cinema};
  if(!meta.hud) await p.addStyleTag({content:'.ui{visibility:hidden!important}'});
  await p.evaluate(({scene,hud,portrait,cinema})=>{
    const {game:g,World,ALL_LEVELS,OBJ_ORDER}=RA,r=g.renderer;
    const last=requestAnimationFrame(()=>{});for(let i=0;i<=last;i++)cancelAnimationFrame(i);
    r.fit=RA.baseFit;r.consume=RA.baseConsume;g.setHudInsets=RA.baseHudInsets;
    r.project=RA.baseProject;r.unproject=RA.baseUnproject;r.drawOverlay=RA.baseOverlay;window.__RIPPLE_CINEMA=null;
    // Offline recording already synchronizes every frame. Drain real-time GL fences
    // before fixed stepping so software compositors cannot defer a presentation.
    if(portrait){r.g.finish();r.frameQueue.disable(r.g);}
    RA.recordInput=false;g.cancelHold();g.armed=null;g.commanding=null;g.commandPoint=null;g.endAt=0;g.result=null;
    const silk=portrait?{merge:'soft',chain:'spray',drag:'landing',bank:'landing',frog:'landing'}[scene]:null;
    if(silk)r.consume=(evs,w)=>{
      RA.baseConsume(evs,w);
      for(const e of evs){
        if(silk==='soft'&&e.e==='merge')r.droplets(e.x,e.z,16,2.35,3.8,.22,.065,false);
        if(silk==='landing'&&e.e==='splash'&&(e.kind==='duck'||e.kind==='frog'))r.droplets(e.x,e.z,12,2.65,3.5,.19,.065,false);
        if(silk==='spray'&&e.e==='explode')r.droplets(e.x,e.z,10,3.4,4.1,.29,.09,false);
      }
      if(silk==='spray'){r.shake=Math.min(.045,r.shake);r.flashT=Math.min(.04,r.flashT);}
    };
    let seed=14600;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const drop=(w,k,x,z)=>{ w.drop(k,x,z,{y:.002}); for(let j=0;j<5;j++)w.step(); return w.bodies.findLast(b=>b.kind===k&&!b.dead); };
    if(scene==='drag'&&!cinema) g.startLab();
    else if(scene==='chute') {g.openLevel(14);g.playCurrent();}
    else {
      let lv={id:'lab-ad-'+scene,name:{en:'Water Lab',vi:'Water Lab'},zone:[{t:'c',x:0,z:0,a:5.4,b:5.4,r:0}],balls:[],holes:[],
        time:999,budget:99,objects:OBJ_ORDER,minScore:0,stars:[[],[],[]],hints:[]};
      if(scene==='bank')lv.holes=[{x:1.34,z:-.81,c:2,t:1}];
      if(scene==='merge')lv.holes=[portrait?{x:-.35,z:2.40,c:2,t:2}:{x:2.53,z:0,c:2,t:2}];
      if(scene==='shelter')lv={...ALL_LEVELS[12],id:'lab-ad-shelter',balls:[],holes:[],budget:99,objects:OBJ_ORDER,
        wind:{...ALL_LEVELS[12].wind,dir:0,keys:[[0,4.6]],gusts:[{at:1.4,amp:1.5,width:3.4,speed:3.1}],turb:.17}};
      if(scene==='sail')lv={...ALL_LEVELS[15],id:'lab-ad-sail',balls:[],holes:[],budget:99,objects:OBJ_ORDER};
      const w=new World(lv,true,false,4242);g.setWorld(w);g.screen='play';g.lab=true;g.paused=false;g.selected=OBJ_ORDER.slice();
      if(scene==='bank')w.addBall(-.12,-2.12,2,1);
      if(scene==='merge'){
        if(portrait){w.addBall(-.35,-1.62,2,1);w.addBall(-.35,-.42,2,1);}
        else{w.addBall(-1.5,0,2,1);w.addBall(-.3,0,2,1);}
      }
      if(scene==='gather'){
        drop(w,'sponge',.52,1.23);
        for(const [x,z,c] of [[-2.1,.34,0],[-.62,-1.7,2],[.6,.02,1],[1.8,1.48,3]])w.addBall(x,z,c,1);
      }
      if(scene==='shelter'){
        for(let n=0;n<42;n++)w.step();
        const b=drop(w,'vane',-.95,1.43);w.aim(b.id,b.x,b.z+2);
        for(const [x,z,c] of [[.95,1.44,0],[1.1,-.41,1],[-.65,3.26,2]])w.addBall(x,z,c,1);
      }
      if(scene==='chain'){
        for(const [x,z] of (portrait?[[-1.12,-1.52],[0,0],[1.12,1.52]]:[[-1.9,0],[0,0],[1.9,0]]))drop(w,'bomb',x,z);
        for(const [x,z,c] of [[-2.2,-1,0],[-.2,1.3,1],[2,-1.05,2],[2.4,1.3,3]])w.addBall(x,z,c,1);
        for(const b of w.bodies){if(b.kind==='bomb')b.fuse=8;}
      }
      if(scene==='frog'){const b=drop(w,'frog',... (portrait?[-2.5,-2.5]:[-3,0]));if(!portrait)w.aim(b.id,3,0);else b.st=1.35;w.addBall(.7,1,1,1);w.addBall(2.6,-1.4,3,1);}
      if(scene==='sail'){for(let j=0;j<92;j++)w.step();const b=drop(w,'sail',-1.9,-2.2);w.aim(b.id,-2,3.3);w.addBall(-1.45,-1,0,1);w.addBall(1.35,1.4,2,1);}
    }
    const w=g.world;
    w.started=true; w.events=[]; RA.origFit=RA.baseFit;
    let step=0;const rev=[r.w,r.h];
    if(!hud&&!cinema)r.fit=()=>{
      const u=1-Math.exp(-step*.82), target=scene==='merge'?[-.12+.66*u,0,3.92-.25*u]:
        scene==='chain'?[.10+.24*u,-.03,4.45-.26*u]:scene==='frog'?[-.65+1.08*u,.13,4.75]:
        [-.6+.52*u,-.21+.36*u,5.68-.29*u];
      target[2]=Math.max(3.5,target[2]);
      r.target={c:[target[0],target[1]],h:[target[2],target[2]*1080/1920]};
      r.center=r.target.c.slice();r.half=r.target.h.slice();
    };
    if(cinema){
      const ease=(x)=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
      const profiles={
        drag:[-.24,.54,18,2.42,-.25,-.38,-.24,.08,.92],
        merge:[-1.18,.74,21,2.69,-.33,-.82,-.20,1.02,.86],
        chain:[-.42,1.05,27,4.34,.12,.02,.18,.31,.96],
        sail:[.42,.76,23,3.55,-.86,-.21,-.70,1.64,.90],
        chute:[-.25,.75,29,4.24,-.22,.12,-.15,.68,.91],
        frog:[-.62,.67,23,3.46,-.88,-1.20,.70,1.12,.91],
        bank:[-.50,.61,21,3.19,-.18,-.65,.34,-.38,.91],
        gather:[-.82,.85,23,3.68,-.62,.08,.42,.96,.94],
        shelter:[-1.08,.88,27,3.88,-.14,1.10,.35,1.20,.90]
      };
      let trail=null,trailStep=-1;
      r.fit=()=>{
        const [yaw,pitch,D,hx,x0,z0,x1,z1,end]=profiles[scene];
        const c=ease((step-(scene==='drag'?.35:.1))/(scene==='merge'?3.05:4.75));
        const theta=pitch+(scene==='drag'?.06:.025)*c;
        const h=hx*(1-c+c*end);
        const anchor=[x0+(x1-x0)*c,z0+(z1-z0)*c];
        const subject=scene==='sail'||scene==='frog'?w.bodies.find(b=>b.kind===scene&&!b.dead):
          scene==='chute'?w.air.find(a=>a.gift&&a.chute>0):null;
        if(step!==trailStep){
          trailStep=step;
          trail??=anchor.slice();
          if(subject){trail[0]+=(subject.x-trail[0])*.054;trail[1]+=(subject.z-trail[1])*.054;}
        }
        const weight=scene==='sail'?.48:scene==='frog'?.37:scene==='chute'&&step>1.7?.52:0;
        r.center=[anchor[0]*(1-weight)+trail[0]*weight,anchor[1]*(1-weight)+trail[1]*weight];
        r.half=[h,h*960/540];
        r.target={c:r.center.slice(),h:r.half.slice()};
        window.__RIPPLE_CINEMA=[yaw+c*(scene==='chain'?.22:.13),theta,D,1];
      };
      r.project=(x,z,y=0)=>{
        const [a,e,d]=window.__RIPPLE_CINEMA,c=Math.cos(a),s=Math.sin(a),se=Math.sin(e),ce=Math.cos(e);
        const dx=x-r.center[0],dz=z-r.center[1],f=s*dx+c*dz,side=c*dx-s*dz;
        const depth=Math.max(.12,1-(f*ce+y*se)/d);
        return{x:(.5+side/r.half[0]/depth/2)*r.w,y:(.5+(f*se-y*ce)/r.half[1]/depth/2)*r.h};
      };
      r.unproject=(x,y)=>{
        const b=r.canvas.getBoundingClientRect(), [a,e,d]=window.__RIPPLE_CINEMA;
        const s=Math.sin(a),c=Math.cos(a), h=(2*(y-b.top)/b.height-1)*r.half[1];
        const f=h/Math.max(.045,Math.sin(e)+h*Math.cos(e)/d);
        const side=(2*(x-b.left)/b.width-1)*r.half[0]*(1-f*Math.cos(e)/d);
        return{x:r.center[0]+c*side+s*f,z:r.center[1]-s*side+c*f};
      };
      r.drawOverlay=(_w,ui)=>{
        const c=r.ctx,d=r.dpr;
        c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,r.w,r.h);
        if((scene==='drag'||scene==='bank')&&ui.held?.land&&ui.held.valid){
          const L=ui.held.land;
          c.lineWidth=1.25;c.strokeStyle='rgba(228,255,246,.67)';c.beginPath();
          for(let i=0;i<=44;i++){
            const a=i/44*Math.PI*2,q=r.project(L.x+Math.cos(a)*.31,L.z+Math.sin(a)*.31);
            if(i===0)c.moveTo(q.x,q.y);else c.lineTo(q.x,q.y);
          }
          c.stroke();
        }
      };
      r.shake=0;r.fit();
    }
    RA.baseTick=w.tick;RA.events=[]; RA.hold=[]; RA.phys=[];RA.input=[]; RA.recordInput=true;RA.now=50000;g.last=RA.now-1000/30;g.endAt=0;
    g.lastSnap=0;r.fitKey='';
    RA.setStep=(x)=>step=x; RA.scene=scene; RA.logicalFrame=0;
    if(cinema){RA.offlineTouches=[]; RA.metrics=[];}
    const ev=w.ev.bind(w);
    w.ev=(event,x,z,data)=>{RA.events.push({event,x,z,tick:w.tick,frame:RA.logicalFrame,...data});ev(event,x,z,data);};
    for(let j=0;j<3;j++){r.render(w,0,{...g.ui,mode:'play'},42);r.g.finish();}
    w.events=[];RA.events=[]; g.refresh();
  },meta);
}
async function record(p,id,meta) {
  if(meta.scene==='drag'&&!cinema)await p.locator('[data-tray] button').first().waitFor();
  if(meta.hud)await p.locator('.play-hud').waitFor();
  const cdp=pageCDP.get(p);
  const control=await p.evaluate(()=>{
    const g=RA.game,r=g.renderer;
    const a=r.canvas.getBoundingClientRect(), hud=document.querySelector('[data-play-header]')?.getBoundingClientRect();
    const dock=document.querySelector('[data-play-dock]')?.getBoundingClientRect(),tray=document.querySelector('[data-tray]')?.getBoundingClientRect();
    if(innerHeight>innerWidth&&hud&&dock&&getComputedStyle(document.querySelector('[data-play-header]')).visibility!=='hidden'){g.setHudInsets({top:Math.ceil(hud.bottom-a.top),bottom:Math.ceil(a.bottom-dock.top)+16,left:20,right:49});r.fit(g.world,g.hudInsets,'play',true);g.setHudInsets=()=>{};}
    const rect=b=>b?{x:b.x,y:b.y,w:b.width,h:b.height}:null;
    const pond=g.world.lv.zone.map(z=>[r.project(z.x-z.a,z.z-(z.t==='c'?z.a:z.b)),r.project(z.x+z.a,z.z+(z.t==='c'?z.a:z.b))]);
    return {touch:navigator.maxTouchPoints,css:[innerWidth,innerHeight],rect:rect(a),hud:rect(hud),tray:rect(tray),hudVisible:!!hud&&getComputedStyle(document.querySelector('[data-play-header]')).visibility!=='hidden',pond};
  });
  const fingers=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,radiusX:7,radiusY:7,id:0}]});
  const count=cinema?(meta.scene==='bank'?{start:5,end:25,release:45}:{start:5,end:42,release:68}):portrait?{start:27,end:62,release:90}:{start:6,end:29,release:51};
  const timing=[];
  const dir=resolve(ROOT,'frames',id);mkdirSync(dir,{recursive:true});
  let from=null,target=null;
  if(meta.scene==='drag'&&!cinema){
    const toy=p.locator('[data-tray] button[aria-label^="Rubber Duck"]').first();
    const b=await toy.boundingBox();
    if(!b)throw Error('Duck tray hit did not have a position');
    from={ x:b.x+b.width/2, y:b.y+b.height/2 };
    target=await p.evaluate(touch=>{const q=RA.game.renderer.project(.60,.25);return{x:q.x,y:q.y+(touch?58:30)};},portrait);
    if(portrait&&(!control.tray||control.tray.y+control.tray.h>css.height-45||target.y>=control.tray.y))throw Error('Portrait tray framing is not safely usable: '+JSON.stringify({control,target}));
  }
  for(let i=0;i<meta.frames;i++){
    if(meta.scene==='drag'&&!cinema){
      if(i===count.start){if(portrait)await fingers('touchStart',from.x,from.y);else{await p.mouse.move(from.x,from.y);await p.mouse.down();}}
      if(i>count.start&&i<=count.end){
        const u=(i-count.start)/(count.end-count.start),s=u*u*(3-2*u);
        const x=from.x+(target.x-from.x)*s,y=target.y+(from.y-target.y)*(1-s)-30*Math.sin(Math.PI*u);
        if(portrait)await fingers('touchMove',x,y);else await p.mouse.move(x,y);
      }
      if(i===count.release){if(portrait)await fingers('touchEnd');else await p.mouse.up();}
    }
    if(portrait&&!cinema&&((meta.scene==='merge'&&[26,63,109].includes(i))||(meta.scene==='chain'&&i===41))){
      const q=await p.evaluate(({i,scene})=>{
        const w=RA.game.world,r=RA.game.renderer;
        if(scene==='chain')return r.project(-1.12,-1.52);
        const b=w.aliveBalls().sort((a,b)=>a.z-b.z)[0];if(!b)return null;
        return r.project(b.x,b.z-.8);
      },{i,scene:meta.scene});
      if(q)await p.touchscreen.tap(Math.round(q.x),Math.round(q.y));
    }
    const info=await p.evaluate(({i,scene,portrait,cinema,release})=>{
      const {game:g}=RA,w=g.world,r=g.renderer;
      RA.logicalFrame=i;
      RA.setStep(i/30);
      if(cinema){
        r.fit();
        if(scene==='drag'||scene==='bank'){
          const smooth=(x)=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
          const f=smooth((i-5)/(scene==='bank'?20:37));
          const ground=r.project(-1.47+ .91*f,-.29+.64*f);
          const event={isPrimary:true, pointerType:'mouse', pointerId:11, clientX:ground.x, clientY:ground.y+30};
          if(i===3){g.beginHold('duck',{...event,clientX:event.clientX-24},null);RA.offlineTouches.push({i,act:'beginHold'});}
          if(i>=4&&i<release){g.onMove(event);}
          if(i===release){g.onUp(event);RA.offlineTouches.push({i,act:'onUp'});}
          if(scene==='bank'&&i===66){const ball=w.aliveBalls()[0];if(ball)w.tap(ball.x,ball.z-.82);}
        }
        if(scene==='merge'&&[29,66].includes(i)){
          const b=w.aliveBalls().sort((a,b)=>a.z-b.z)[0];if(b)w.tap(b.x,b.z-.8);
        }
        if(scene==='chain'&&i===28)w.use(-1.12,-1.52);
        if(scene==='gather'){
          const b=w.bodies.find(x=>x.kind==='sponge');
          if(i===28)w.drop('bowling',-.92,-.68,{y:3.35,yaw:.42,wy:1.54});
          if(i===92&&b)w.tap(b.x-.49,b.z-.37);
          if(i===113&&b)w.tap(b.x+.53,b.z-.2);
          if(i===134&&b){RA.metrics.push({i,stored:b.stored});w.use(b.x,b.z);}
        }
        if(scene==='shelter'){
          const b=w.bodies.find(x=>x.kind==='vane');
          if(i===57&&b)w.aim(b.id,b.x+2,b.z);
          if([20,48,72,100,132,180].includes(i)){
            const u=w.wind.at(1.7,1.43),local=Math.hypot(u.x,u.z);
            const v=w.wind.at(1.7,-1.42),outside=Math.hypot(v.x,v.z);
            RA.metrics.push({i,shelter:w.wind.shelter(1.7,1.43),local,outside,yaw:b?.yaw});
          }
        }
      }
      if(!portrait&&scene==='merge'&&[6,37,64].includes(i)&&w.aliveBalls().length){
        const b=w.aliveBalls().sort((a,b)=>a.x-b.x)[0];w.tap(b.x-.8,b.z);
      }
      if(!portrait&&scene==='chain'&&i===10)w.use(-1.9,0);
      if(portrait&&scene==='frog'&&i===31){const b=w.bodies.find(x=>x.kind==='frog');if(b)w.aim(b.id,2.45,2.45);}
      if(scene==='sail'&&i===(portrait?31:5)){ const b=w.bodies.find(x=>x.kind==='sail');if(b)w.aim(b.id,-1.55,2.4);}
      if(scene==='chute'&&(portrait?[84,101,121,149].includes(i):i>=70&&i<=94&&i%6===4)){const a=w.air.find(x=>x.chute>0);if(a)w.puff(a,a.x-1,a.z);}
      const before=r.framesSubmitted;
      g.frame(RA.now+i*1000/30);
      r.g.finish();
      if(r.framesSubmitted<=before)throw Error('Not a fresh render at frame '+i);
      const ge=r.g.getError();if(r.blocked||r.g.isContextLost()||ge)throw Error('WebGL frame '+i+': '+ge);
      if(scene==='drag'||scene==='bank'){
        const h=g.hand; if(i<=release+1) RA.hold.push({i,kind:h?.kind,valid:h?.valid,active:h?.active,touch:h?.touch,land:h?.land??null,x:h?.x,z:h?.z});
        const entity=w.air.find(x=>x.kind==='duck')||w.bodies.findLast(x=>x.kind==='duck');
        if(entity&&i>=release-1&&i<=release+38)RA.phys.push({i,x:entity.x,z:entity.z,y:entity.y});
      }
      return [r.g.drawingBufferWidth,r.g.drawingBufferHeight,g.world.tick];
    },{i,scene:meta.scene,portrait,cinema,release:count.release});
    if(info[0]!==pixels[0]||info[1]!==pixels[1])throw Error('Unexpected native frame dimensions: '+info.join('x'));
    timing.push({frame:i,pts:i/FPS,tick:info[2]});
    const file=resolve(dir,String(i).padStart(4,'0')+'.jpg');
    await p.screenshot({path:file,type:'jpeg',quality:94,scale:'device',timeout:30000});
    if(i===0){
      const size=execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',file],{encoding:'utf8'}).trim();
      if(size!==pixels.join(','))throw Error('Frame capture did not retain native pixels: '+size);
    }
    if(i%35===0)console.log(id+' '+i+'/'+meta.frames);
  }
  const events=await p.evaluate(()=>({events:RA.events,stats:RA.game.world.stats,hold:RA.hold,drop:RA.phys,framesSubmitted:RA.game.renderer.framesSubmitted,glError:RA.game.renderer.g.getError(),contextLost:RA.game.renderer.g.isContextLost(),input:RA.input,offlineInputs:RA.offlineTouches,metrics:RA.metrics,adapter:RA.game.renderer.g.getParameter(RA.game.renderer.g.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??RA.game.renderer.g.RENDERER)}));
  if(portrait&&['drag','bank'].includes(meta.scene)){
    const land=events.events.find(x=>x.event==='land'&&x.kind==='duck');
    const marked=events.hold.find(x=>x.i===count.release-1);
    const fall=events.drop.filter(x=>x.y>0);
    const genuine=cinema?events.offlineInputs?.some(x=>x.act==='onUp'):events.input.some(x=>x.type==='pointerup'&&x.trusted&&x.pointerType==='touch');
    if(!land||(!cinema&&!marked?.touch)||!marked?.land||!genuine||fall.length<8||Math.hypot(land.x-marked.land.x,land.z-marked.land.z)>1e-5)throw Error('Missing natural touch release / ballistic alignment');
  }
  const test={merge:['merge','capture'],drag:['drop','land'],chain:['explode'],sail:['sail_trim'],chute:['gift','puff'],frog:['hop'],gather:['rebound','squeeze'],shelter:['vane_set'],bank:['drop','land','hit','capture']}[meta.scene];
  for(const e of test){ if(!events.events.some(x=>x.event===e))console.warn(id+' has no '+e+' in captured segment (see journal)'); }
  const out=resolve(ROOT,'selects',id+'.mp4');
  ff(['-framerate',String(FPS),'-start_number','0','-i',resolve(dir,'%04d.jpg'),'-an','-c:v','libx264','-preset','veryfast','-crf','15','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-movflags','+faststart',out]);
  const key=(cinema?{merge:47,drag:88,chain:43,sail:96,chute:107,frog:61,gather:140,shelter:121,bank:96}:portrait?{merge:44,drag:85,chain:58,sail:54,chute:111,frog:56}:{merge:25,drag:46,chain:36,sail:54,chute:78,frog:30})[meta.scene];
  const proof=resolve(ROOT,'proof',id+'.jpg');
  ff(['-i',resolve(dir,String(key).padStart(4,'0')+'.jpg'),'-vf','scale=960:-2:flags=lanczos','-frames:v','1','-q:v','2',proof]);
  report.takes.push({id,frames:meta.frames,variant:meta.text,pixels,control,timing,fps:FPS,length:meta.frames/FPS,bytes:statSync(out).size,mode:cinema?'HUD-free native perspective capture pass':meta.hud?'native HUD':'capture-only closer camera, clean plate',...events});
  writeFileSync(resolve(ROOT,id+'.json'),JSON.stringify(report.takes.at(-1),null,2)+'\n');
  console.log('DONE '+id+' '+statSync(out).size+' bytes '+JSON.stringify(events.stats));
}
try{
  if(requested.includes('--runtime')){const p=await open();try{await runtime(p);}finally{await p.close();}}
  if(portrait&&names.length){const p=await open();try{for(const id of names){await stage(p,captures[id]);await record(p,id,captures[id]);}}finally{await p.close();}}
  else for(const id of names){const p=await open();try{await stage(p,captures[id]);await record(p,id,captures[id]);}finally{await p.close();}}
  if(errors.length)throw Error(errors.join('\n'));
}finally{
  writeFileSync(resolve(ROOT,'capture-report.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
