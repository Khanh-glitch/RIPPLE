// Capture the actual Vite renderer at fixed simulation steps. No game code is changed.
// RIPPLE_PLAYWRIGHT_MODULE / RIPPLE_TEST_CHROMIUM_EXECUTABLE select local tooling.
// PNG sequences stay outside the repository; publication assets are exported separately.
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const pw=await import(process.env.RIPPLE_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.RIPPLE_PLAYWRIGHT_MODULE).href : 'playwright');
const root=resolve(process.env.RIPPLE_CAPTURE_DIR || '../readme-capture');
const url=process.env.RIPPLE_CAPTURE_URL || 'http://127.0.0.1:5173';
const browser=await pw.chromium.launch({headless:true,executablePath:process.env.RIPPLE_TEST_CHROMIUM_EXECUTABLE});
const errors=[],reports=[];
async function page(width,height,dpr=1) {
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr});
  p.on('pageerror',e=>errors.push(e.stack||String(e)));
  await p.addInitScript(()=>localStorage.setItem('ripple.revision3.save.v1',JSON.stringify({v:1,tutorial:1,breezeOpen:true,
    levels:Object.fromEntries([...Array(11)].map((_,i)=>[`1-${i+1}`,{stars:3,best:300}]).concat([...Array(9)].map((_,i)=>[`2-${i+1}`,{stars:3,best:300}]))),
    loadout:[],seen:[],settings:{lang:'en',quality:'high',sfx:0,music:0,haptics:false}})));
  await p.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
  await p.locator('.home').waitFor({timeout:60000});await p.locator('#boot').waitFor({state:'detached',timeout:60000});
  await p.evaluate(async()=>{
    const id=requestAnimationFrame(()=>{});for(let i=0;i<=id;i++)cancelAnimationFrame(i);
    // Reuse the module attached by React, including Vite's observed HMR query.
    const gameUrl=performance.getEntriesByType('resource').find(e=>/\/src\/game\.ts(?:\?|$)/.test(new URL(e.name).pathname+new URL(e.name).search))?.name;
    if(!gameUrl)throw Error('Attached game module URL was not observed');
    const [{game},{World},{ALL_LEVELS},{OBJ_ORDER}]=await Promise.all([import(gameUrl),import('/src/engine/world.ts'),import('/src/engine/levels.ts'),import('/src/engine/defs.ts')]);
    if(!game.renderer)throw Error('Capture must use the attached game instance');
    window.capture={game,World,ALL_LEVELS,OBJ_ORDER};await document.fonts.ready;
  });return p;
}
const stillOnly=process.argv.includes('stills')||process.argv.includes('water-only');
const sceneNames=process.argv.slice(2).filter(x=>!['stills','water-only'].includes(x));
try {
  if(!stillOnly) {
    const p=await page(720,480);
    await p.addStyleTag({content:'.ui{display:none!important}'});
    for(const name of sceneNames.length?sceneNames:['gameplay','fish','frog','chain','gather','sail','windbreak','anchor','garden','chutes']) {
      await p.setViewportSize(name==='garden'?{width:1080,height:640}:{width:720,height:480});
      const dir=resolve(root,'frames',name);mkdirSync(dir,{recursive:true});
      await p.evaluate(name=>{
        const {game:g,World,ALL_LEVELS,OBJ_ORDER}=capture,r=g.renderer;
        const windy=['sail','windbreak','anchor','garden'].includes(name);
        let lv={id:`showcase-${name}`,name:{en:'Water Lab',vi:'Water Lab'},zone:[{t:'c',x:0,z:0,a:5.4,b:5.4,r:0}],balls:[],holes:[],time:999,budget:99,objects:OBJ_ORDER,minScore:0,stars:[[],[],[]],hints:[]};
        if(windy)lv.wind={dir:0,keys:[[0,name==='windbreak'?5.2:name==='anchor'?5:3.6]],turb:.22};
        if(name==='garden')lv={...lv,zone:[{t:'c',x:0,z:0,a:3.5,b:3.5,r:0}],terrain:[
          {kind:'rock',x:-2.1,z:-.9,r:.95,seed:23},{kind:'isle',x:2.2,z:.8,r:.8,seed:17},
          {kind:'reeds',x:-3,z:1.6,r:.65,seed:12},{kind:'driftwood',x:.1,z:.1,r:.23,len:1.1,angle:.5,seed:7,slack:.7}],wind:{dir:.1,keys:[[0,3.2]],turb:.24}};
        if(name==='chutes')lv={...ALL_LEVELS[14],time:999,budget:99,balls:[],holes:[],gifts:{...ALL_LEVELS[14].gifts,from:.4,every:[.45,.65],altitude:3.5}};
        if(name==='gameplay')lv.holes=[{x:2.6,z:0,c:2,t:2}];
        const w=new World(lv,true,false,4242);w.started=true;g.setWorld(w);g.screen='play';g.lab=true;
        r.fit=()=>{r.center=name==='sail'?[0,.6]:name==='garden'?[0,-.2]:[0,0];r.half=name==='garden'?[7.6,4.5037]:name==='chutes'?[6.6,4.4]:[5.4,3.6];};
        capture.events=[];const ev=w.ev.bind(w);w.ev=(e,x,z,data)=>{capture.events.push({event:e,x,z,tick:w.tick,...data});ev(e,x,z,data);};
        const drop=(kind,x,z)=>{w.drop(kind,x,z,{y:.001});for(let i=0;i<4;i++)w.step();return w.bodies.findLast(b=>b.kind===kind&&!b.dead);};
        if(name==='gameplay'){w.addBall(-1.5,0,2,1);w.addBall(-.3,0,2,1);}
        if(name==='fish'){const b=drop('fish',-2.8,0);w.aim(b.id,3,0);w.addBall(-1.55,0,0,2);w.addBall(3,2.5,3,1);}
        if(name==='frog'){const b=drop('frog',-3,0);w.aim(b.id,3,0);w.addBall(.7,1.3,1,1);w.addBall(3,-2.5,3,1);}
        if(name==='chain'){for(const x of [-2,0,2])drop('bomb',x,0);for(const [x,z,c]of[[-2,-1.1,0],[0,1.4,1],[2,-1.3,2],[3,2.5,3]])w.addBall(x,z,c,1);for(const b of w.bodies)if(b.kind==='bomb')b.fuse=2;}
        if(name==='gather'){drop('sponge',0,.9);for(const [x,z,c]of[[-2,-1.5,0],[2,-1.5,1],[-2.2,1.5,2],[2.2,1.5,3]])w.addBall(x,z,c,1);}
        if(name==='sail'){for(let i=0;i<90;i++)w.step();const b=drop('sail',-2,-2.2);w.aim(b.id,-2,4);w.addBall(-1.7,-.9,0,1);w.addBall(2,1.8,2,1);}
        if(name==='windbreak'){const b=drop('vane',-.7,0);w.aim(b.id,4,0);w.addBall(1,.5,0,1);w.addBall(1,-.6,1,1);}
        if(name==='anchor'){const b=drop('drogue',-.5,-.5);w.addBall(-1.1,.4,0,1);w.addBall(.2,.4,1,1);capture.anchor=b.id;}
        for(let i=0;i<(windy&&name!=='sail'?90:0);i++)w.step();
        capture.startTick=w.tick;capture.scene=name;g.refresh();
      },name);
      for(let frame=0;frame<64;frame++) {
        await p.evaluate(({name,frame})=>{
          const {game:g}=capture,w=g.world,r=g.renderer;
          if(name==='gameplay'&&frame%15===0&&w.aliveBalls().length){const b=w.aliveBalls().sort((a,b)=>a.x-b.x)[0];w.tap(b.x-.8,b.z);}
          if(name==='chain'&&frame===10)w.use(-2,0);
          if(name==='gather'&&frame===2)w.drop('bowling',0,-.4);
          if(name==='gather'&&frame===38){const b=w.bodies.find(b=>b.kind==='sponge');if(b)w.use(b.x,b.z);}
          if(name==='anchor'&&frame===38){const b=w.bodies.find(b=>b.id===capture.anchor);w.use(b.x,b.z);}
          if(name==='windbreak'&&frame===36){const b=w.bodies.find(b=>b.kind==='vane');w.aim(b.id,4,3);}
          if(name==='chutes'&&frame===28){const a=w.air.find(a=>a.chute>0);if(a)w.puff(a,a.x-1,a.z);}
          for(let i=0;i<3;i++)w.step();
          r.render(w,.05,{...g.ui,held:null,commandId:null,commandPoint:null,insets:{top:0,bottom:0,left:0,right:0},mode:'play'},42+frame*.05);
          r.g.finish();if(r.blocked||r.g.getError())throw Error('WebGL capture failed');
        },{name,frame});
        await p.screenshot({path:resolve(dir,`${String(frame).padStart(3,'0')}.png`)});
      }
      reports.push(await p.evaluate(()=>({scene:capture.scene,frames:64,ticks:capture.game.world.tick-capture.startTick,stats:capture.game.world.stats,events:capture.events,
        bodies:capture.game.world.bodies.map(b=>({kind:b.kind,x:b.x,z:b.z,links:b.links,drive:b.drive})),glError:capture.game.renderer.g.getError()})));
      console.log(`Captured ${name}: 64 native frames`);
    }await p.close();
  }
  if(stillOnly||!sceneNames.length) {
    mkdirSync(resolve(root,'stills'),{recursive:true});
    for(const mode of process.argv.includes('water-only')?['water']:process.env.RIPPLE_CAPTURE_STILLS?.split(',')||['stillwater','breeze','lab','phone','map','water']) {
      const p=await page(mode==='phone'?390:mode==='water'?1600:560,mode==='phone'?844:mode==='water'?600:780,mode==='phone'?2:mode==='water'?1:1.5);
      await p.evaluate(mode=>{
        const {game:g}=capture;
        if(mode==='map')g.go('map');else if(mode==='lab'||mode==='water'){g.labWind=mode==='water'?0:1;g.startLab();}else{g.openLevel(mode==='stillwater'?8:15);g.playCurrent();}
      },mode);
      await p.waitForTimeout(120);
      await p.evaluate(mode=>{
        const {game:g}=capture,w=g.world,r=g.renderer;
        if(mode==='water'){w.bodies=[];w.air=[];w.buoys=[];w.holes=[];w.tap(-4,0);r.fit=()=>{r.center=[0,0];r.half=[9,3.375];};document.querySelector('.ui').style.display='none';}
        if(mode==='lab')for(const[k,x,z]of[['duck',-2,0],['sail',-.7,-1.5],['vane',1.8,1.5],['drogue',-1.4,1.8]])w.drop(k,x,z,{y:.001});
        if(mode==='breeze'||mode==='phone')w.drop('sail',-1.6,.8,{y:.001});
        for(let i=0;i<84;i++)w.step();
        for(let i=0;i<20;i++){r.render(w,.05,{...g.ui,insets:mode==='map'?{top:110,bottom:120}:g.hudInsets,mode:mode==='map'?'home':'play'},42+i*.05);r.g.finish();}
        g.refresh();
      },mode);
      await p.waitForTimeout(180);
      if(mode==='map')await p.evaluate(()=>{
        const scroller=document.querySelector('.levels'),chapter=document.querySelectorAll('.chapter-block')[1];
        scroller.scrollTop+=chapter.getBoundingClientRect().top-scroller.getBoundingClientRect().top-8;
      });
      await p.screenshot({path:resolve(root,'stills',`${mode}.png`)});await p.close();console.log(`Captured ${mode} UI`);
    }
  }
  if(errors.length)throw Error(errors.join('\n'));
  writeFileSync(resolve(root,'capture'+(process.argv.includes('water-only')?'-water':stillOnly?'-stills':sceneNames.length?'-'+sceneNames.join('-'):'')+'.json'),JSON.stringify({
    sourceCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),viewport:[720,480],fps:20,ticksPerFrame:3,
    notes:'Actual WebGL2 rendering, unchanged meshes/materials/water physics. Toy closeups are scripted Water Lab arrangements with a tighter camera and hidden HUD. Mode/phone/map stills retain actual UI. Frame readback uses finish() only in this capture tool. Animation encoding is a documentation export, not an in-game quality setting.',reports,errors},null,2)+'\n');
} finally {await browser.close();}
