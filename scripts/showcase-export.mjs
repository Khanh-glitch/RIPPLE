// FFmpeg + Playwright export of captured frames and the established README design.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.env.RIPPLE_CAPTURE_DIR||'../readme-capture');
const out=resolve('docs/showcase/readme-v4');mkdirSync(out,{recursive:true});
const ff=(...args)=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{maxBuffer:2e6});
const still=(source,target)=>ff('-i',source,'-frames:v','1','-c:v','libwebp','-lossless','1','-compression_level','6',target);
const mode=process.argv[2]||'all';
if(mode==='motion'||mode==='all') {
  const chosen=process.argv.slice(3);
  for(const name of chosen.length?chosen:['gameplay','fish','frog','chain','gather','sail','windbreak','anchor','garden','chutes']) {
    if(!existsSync(resolve(root,'frames',name,'063.png')))throw Error(`Incomplete ${name} sequence`);
    const target=resolve(out,name+'.webp');
    // Full-resolution PNGs stay in the capture folder. README loops have a
    // separate download budget; static reduced-motion alternatives are lossless.
    const width=name==='gameplay'?720:name==='garden'?1080:600;
    if(name!=='garden')ff('-framerate','20','-i',resolve(root,'frames',name,'%03d.png'),'-vf',`fps=12,scale=${width}:-2:flags=lanczos,tpad=stop_mode=clone:stop_duration=0.5`,'-c:v','libwebp_anim','-lossless','0','-quality','78','-compression_level','5','-loop','0',target);
    const key={gameplay:15,fish:20,frog:18,chain:18,gather:44,sail:25,windbreak:25,anchor:24,garden:24,chutes:40}[name];
    still(resolve(root,'frames',name,String(key).padStart(3,'0')+'.png'),resolve(out,name+'-still.webp'));
    console.log(name==='garden'?'Exported garden still':`Exported ${name}: ${(statSync(target).size/1e6).toFixed(2)} MB`);
  }
  if(existsSync(resolve(root,'capture.json'))) {
    const capture=JSON.parse(readFileSync(resolve(root,'capture.json'),'utf8'));
    for(const scene of capture.reports.map(r=>r.scene)) {
      const revision=resolve(root,`capture-${scene}.json`);
      if(existsSync(revision))capture.reports=capture.reports.map(r=>r.scene===scene?JSON.parse(readFileSync(revision,'utf8')).reports[0]:r);
    }
    for(const report of capture.reports)report.viewport=report.scene==='garden'?[1080,640]:[720,480];
    capture.export={fps:12,cardWidth:600,gameplayWidth:720,quality:78,static:'lossless WebP; garden 1080x640',closingHoldSeconds:.5};
    writeFileSync(resolve(out,'capture.json'),JSON.stringify(capture,null,2)+'\n');
  }
}
if(mode==='design'||mode==='all') {
  for(const name of ['stillwater','breeze','lab','map'])still(resolve(root,'stills',name+'.png'),resolve(out,'mode-'+name+'.webp'));
  const ref='6b86b122244390388681da6b79deaac6f9143132';
  writeFileSync(resolve(out,'ripple-mark.png'),execFileSync('git',['show',`${ref}:docs/brand/ripple-v1/ripple-mark-128.png`]));
  let runtime=execFileSync('git',['show',`${ref}:docs/showcase/readme-v3/runtime.svg`],{encoding:'utf8'});
  runtime=runtime.replace('One simulation / Two renderers','One world / Water meets wind').replace('Canvas2D · Fallback','Canvas2D · Effects').replace('Water: 160 × 320 cells','Water 160 × 320 · Wind 64 × 82').replace('font-size="25" font-weight="700" fill="#073642">Water','font-size="22" font-weight="700" fill="#073642">Water').replace('Input · Playable guide','Ripples · Drag &amp; throw').replace('Mouse and touch feed a 60 Hz World. A 160 x 320 water grid is shared by physics, WebGL2 and Canvas2D. Audio follows game events.','Mouse and touch feed the 60 Hz World. Water and wind drive physics and WebGL2 scenery; Canvas2D draws effects. Audio follows events.');
  writeFileSync(resolve(out,'runtime.svg'),runtime);
  const font=execFileSync('git',['show',`${ref}:docs/showcase/readme-v3/authoring/BeVietnamPro-SemiBold.ttf`],{maxBuffer:5e6}).toString('base64');
  writeFileSync(resolve(out,'play.svg'),execFileSync('git',['show',`${ref}:docs/showcase/readme-v3/play.svg`]));
  const pw=await import(process.env.RIPPLE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.RIPPLE_PLAYWRIGHT_MODULE).href:'playwright');
  const browser=await pw.chromium.launch({headless:true,executablePath:process.env.RIPPLE_TEST_CHROMIUM_EXECUTABLE});
  const fonts=`@font-face{font-family:Editorial;src:url(data:font/ttf;base64,${font});font-weight:600}`;
  const data=(file,type='image/png')=>'data:'+type+';base64,'+readFileSync(file).toString('base64');
  const render=async(html,width,height,path,dpr=2)=>{
    const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr});
    await p.setContent(html);await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()));});
    await p.screenshot({path});await p.close();
  };
  try {
    const sections=[['gameplay','THE GAMEPLAY','Let the water lead'],['toybox','THE TOYBOX','Small toys, big possibilities'],['breeze','CHAPTER 02 / BREEZE','Learn to read the wind'],['worlds','STILLWATER / BREEZE / WATER LAB','Solve a pond or just play'],['engineering','THE RUNTIME','Under the surface'],['run','PLAY & BUILD','Bring the pond home']];
    for(const[i,[name,kicker,title]]of sections.entries())for(const compact of [false,true]){
      const path=resolve(root,`heading-${name}${compact?'-compact':''}.png`);
      await render(`<style>${fonts}*{box-sizing:border-box}body{margin:0;background:#fff8e5;color:#073642;font-family:Editorial;padding:${compact?'19px 23px':'19px 30px'};height:100vh;border-bottom:3px solid #20bec0}.top{display:flex;align-items:center;gap:16px;font-size:${compact?13:15}px;letter-spacing:.16em;color:#256d70}.n{background:#ff7868;padding:3px 9px;border-radius:5px;letter-spacing:.04em}.line{height:1px;background:#0b606333;flex:1}h1{font-size:${compact?37:51}px;letter-spacing:-.025em;line-height:1.12;margin:11px 0 0}svg{width:44px;height:15px;flex:none}</style><div class="top"><span class="n">0${i+1}</span><span>${kicker}</span><span class="line"></span><svg viewBox="0 0 44 15"><path d="M1 6Q6 0 12 6T23 6T34 6T45 6M1 13Q6 7 12 13T23 13T34 13T45 13" fill="none" stroke="#149fa4" stroke-width="2"/></svg></div><h1>${title}</h1>`,compact?640:1100,compact?150:138,path);
      still(path,resolve(out,`heading-${name}${compact?'-compact':''}.webp`));
    }
    for(const[name,label]of [['gameplay','GAMEPLAY'],['toybox','THE TOYBOX'],['breeze','BREEZE'],['engineering','RUNTIME']])writeFileSync(resolve(out,`nav-${name}.svg`),`<svg xmlns="http://www.w3.org/2000/svg" width="224" height="68" viewBox="0 0 224 68"><title>${label}</title><rect x="2" y="8" width="220" height="56" rx="16" fill="#0b7479"/><rect x="2" y="2" width="220" height="56" rx="16" fill="#fff3c3" stroke="#073642" stroke-width="3"/><path d="M18 31h11" stroke="#ff7868" stroke-width="5" stroke-linecap="round"/><text x="124" y="36" text-anchor="middle" fill="#073642" font-family="Segoe UI,Arial,sans-serif" font-size="20" font-weight="800" letter-spacing="1">${label}</text></svg>`);
    for(const compact of [false,true]){
      const width=compact?900:1600,height=compact?540:600;
      const path=resolve(root,`cover-${compact?'compact':'wide'}.png`),pw=compact?215:254,ph=pw*844/390;
      await render(`<style>${fonts}*{box-sizing:border-box}body{margin:0;overflow:hidden;background:#07515a}.water{position:absolute;width:100%;height:100%;object-fit:cover}.shade{position:absolute;inset:0;background:linear-gradient(90deg,#07364270,transparent 80%)}.logo{position:absolute;width:${compact?530:770}px;left:${compact?24:76}px;top:${compact?112:93}px;filter:drop-shadow(0 8px 11px #00343b66)}.edition,.tag{position:absolute;left:${compact?38:99}px;font-family:Editorial;color:#fff3c3;text-shadow:0 2px 6px #00343b}.edition{top:${compact?62:50}px;font-size:${compact?16:19}px;letter-spacing:.24em}.tag{top:${compact?415:498}px;font-size:${compact?16:23}px;letter-spacing:.02em}.phone{position:absolute;left:${compact?640:1110}px;top:${compact?18:14}px;width:${pw+22}px;height:${ph+26}px;border-radius:40px;background:linear-gradient(110deg,#a3c9c7,#314e55 8%,#091d25 30%,#1e454c 80%,#87b5b6);padding:13px 11px;box-shadow:18px 24px 28px #00292c66,0 2px 0 2px #b2d4cc inset,0 0 0 1px #073642}.screen{width:${pw}px;height:${ph}px;border-radius:30px;overflow:hidden;box-shadow:0 0 0 4px #061a20}.screen img{display:block;width:100%;height:100%}.camera{position:absolute;top:4px;left:50%;width:32px;height:3px;border-radius:8px;background:#09242a;transform:translateX(-50%)}.key{position:absolute;right:-3px;top:111px;height:49px;width:4px;background:#426d72;border-radius:2px}.volume{position:absolute;left:-3px;top:90px;width:4px;height:35px;background:#3b646b;border-radius:2px}</style><img class="water" src="${data(resolve(root,'stills','water.png'))}"><div class="shade"></div><div class="edition">STILLWATER &amp; BREEZE</div><img class="logo" src="${data(resolve('src/assets/ripple-logo.webp'),'image/webp')}"><div class="tag">20 ponds · 10 toys · One living lake.</div><div class="phone"><span class="camera"></span><span class="key"></span><span class="volume"></span><div class="screen"><img src="${data(resolve(root,'stills','phone.png'))}"></div></div>`,width,height,path,1.5);
      still(path,resolve(out,`cover-${compact?'compact':'wide'}.webp`));
    }
  }finally{await browser.close();}
}
