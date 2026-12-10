import {createRequire} from 'node:module';import {readFileSync,writeFileSync}from'node:fs';import {resolve}from'node:path';
const {chromium}=createRequire(resolve(process.env.RIPPLE_MEDIA_DEPS))('playwright'),out=resolve('../work/ripple/readme-v2/media');
const fonts=`@font-face{font-family:Fredoka;src:url(data:font/ttf;base64,${readFileSync(resolve(out,"../BeVietnamPro-SemiBold.ttf")).toString("base64")});font-weight:100 900}`;
const sections=[['gameplay','THE GAMEPLAY','Let the water lead'],['toybox','THE TOYBOX','Small toys, big possibilities'],['worlds','STILLWATER / WATER LAB','Solve a pond or just play'],['engineering','THE RUNTIME','Under the surface'],['run','PLAY & BUILD','Bring the pond home']];
const b=await chromium.launch({executablePath:process.env.RIPPLE_CHROME,headless:true});try{const p=await b.newPage({deviceScaleFactor:2});
 for(const [i,[name,kicker,title]]of sections.entries())for(const compact of [false,true]){
  const width=compact?640:1100,height=compact?150:138;await p.setViewportSize({width,height});
  await p.setContent(`<style>${fonts}*{box-sizing:border-box}body{margin:0;background:#fff8e5;color:#073642;font-family:Fredoka;padding:${compact?'19px 23px':'19px 30px'};height:100vh;border-bottom:3px solid #20bec0}.top{display:flex;align-items:center;gap:16px;font-size:15px;letter-spacing:.18em;font-weight:550;color:#256d70}.n{background:#ff7868;color:#073642;padding:3px 9px;border-radius:5px;letter-spacing:.04em;font-weight:650}.line{height:1px;background:#0b606333;flex:1}h1{font-size:${compact?39:51}px;letter-spacing:-.025em;line-height:1.12;font-weight:600;margin:11px 0 0}svg{width:44px;height:15px;flex:none}</style><div class="top"><span class="n">0${i+1}</span><span>${kicker}</span><span class="line"></span><svg viewBox="0 0 44 15"><path d="M1 6Q6 0 12 6T23 6T34 6T45 6M1 13Q6 7 12 13T23 13T34 13T45 13" fill="none" stroke="#149fa4" stroke-width="2"/></svg></div><h1>${title}</h1>`);
  await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:resolve(out,`heading-${name}${compact?'-compact':''}.png`)});
 }
}finally{await b.close()}
for(const[name,label]of[['gameplay','GAMEPLAY'],['toybox','THE TOYBOX'],['engineering','RUNTIME']])writeFileSync(resolve(out,`nav-${name}.svg`),`<svg xmlns="http://www.w3.org/2000/svg" width="224" height="68" viewBox="0 0 224 68"><title>${label}</title><rect x="2" y="8" width="220" height="56" rx="16" fill="#0b7479"/><rect x="2" y="2" width="220" height="56" rx="16" fill="#fff3c3" stroke="#073642" stroke-width="3"/><path d="M18 31h11" stroke="#ff7868" stroke-width="5" stroke-linecap="round"/><text x="124" y="36" text-anchor="middle" fill="#073642" font-family="Segoe UI,Arial,sans-serif" font-size="20" font-weight="800" letter-spacing="1">${label}</text></svg>`);
console.log('Typeset five responsive section headers and three linked navigation tabs');


