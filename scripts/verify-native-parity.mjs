import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const [nativeFile, releaseFile, output = "qa-native-parity"] = process.argv.slice(2);
if (!nativeFile || !releaseFile) throw Error("usage: node scripts/verify-native-parity.mjs ff93778.html dist/index.html [output]");
const paths = [nativeFile, releaseFile].map(p => resolve(p));
const cases = Array.from({ length: 11 }, (_, i) => JSON.parse(readFileSync("scripts/solutions/1-" + (i + 1) + ".verified.json", "utf8")));
const sha = x => createHash("sha256").update(x).digest("hex");
mkdirSync(output, { recursive: true });
const common = ["--no-sandbox", "--disable-dev-shm-usage"];
const software = [...common, "--disable-webgl", "--disable-gpu"];
const webgl = [...common, "--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
const launch = args => chromium.launch({ executablePath: process.env.RIPPLE_CHROME || undefined, headless: true, args });
const seed = {
  v: 1, levels: {}, loadout: [], seen: [],
  settings: { sfx: .22, music: .45, haptics: false, quality: "low", lang: "en" },
};

async function open(browser, path, { virtual = false, mobile = false } = {}) {
  const c = await browser.newContext({ offline: true, locale: "en-US", deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile,
    viewport: mobile ? { width:390, height:844 } : { width:1440, height:900 } });
  const page = await c.newPage(), errors = [], network = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", req => { if (/^https?:/.test(req.url())) network.push(req.url()); });
  if (virtual) await page.addInitScript(saved => {
    localStorage.setItem("ripple.revision2.save.v1", JSON.stringify(saved));
    let t=0, next=1, hidden=false;
    const queue=new Map();
    Object.defineProperty(performance, "now", { value:()=>t });
    Object.defineProperty(document, "hidden", { get:()=>hidden });
    window.requestAnimationFrame=fn=>{const id=next++;queue.set(id,fn);return id;};
    window.cancelAnimationFrame=id=>queue.delete(id);
    window.__parityClock={
      frame(dt=1000/60+.00000001){t+=dt;const f=[...queue.values()];queue.clear();for(const fn of f)fn(t);},
      hide(on){hidden=on;document.dispatchEvent(new Event("visibilitychange"));},
    };
  },seed);
  await page.goto(pathToFileURL(path).href);
  await page.waitForFunction(() => window.__ripple?.world?.());
  return { c, page, errors, network };
}

function runScript(replays) {
  const d=window.__ripple, clock=window.__parityClock;
  const r=d.renderer();
  // Keep the actual renderer's projection and the original standalone frame loop.
  // Skip expensive paint only for this virtual clock / deterministic physics trace.
  r.render=(world,_time,mode)=>r.fit(world,mode);
  const ev=[], trace=[], ptr=[];
  const p=Object.getPrototypeOf(d.world()), fn=p.ev, tap=p.tap, drop=p.drop, advance=p.advance;
  let frames=0;
  p.ev=function(kind,x,z,info){ev.push([this.lv.id,this.tick,kind,x,z,info??null]);return fn.call(this,kind,x,z,info);};
  p.tap=function(x,z){ptr.push([this.lv.id,this.tick,"tap",x,z]);return tap.call(this,x,z);};
  p.drop=function(kind,x,z){ptr.push([this.lv.id,this.tick,kind,x,z]);return drop.call(this,kind,x,z);};
  p.advance=function(dt,pre){frames++;return advance.call(this,dt,pre);};
  function hash(v){
    const a=new Uint32Array(v.buffer,v.byteOffset,v.length);
    let h=2166136261;
    for(let i=0;i<a.length;i++)h=Math.imul(h^a[i],16777619);
    return h>>>0;
  }
  function frame(n=1){for(let i=0;i<n;i++)clock.frame();}
  function mark(tag){
    const w=d.world(), s=JSON.parse(localStorage.getItem("ripple.revision2.save.v1"));
    trace.push({tag,screen:d.screen(),level:w.lv.id, tick:w.tick, timer:w.timeLeft, phase:w.phase, coins:w.coins, combo:w.combo, frames, score:w.score, started:w.started, body:w.bodies, falling:w.falling, stats:w.stats, result:w.result, wet:[hash(w.water.h),hash(w.water.gx),hash(w.water.gz),hash(w.water.foam)], center:r.center, half:r.half, shell:document.querySelector("#shell").clientWidth, s, modal:!!document.querySelector("#modal")});
    trace[trace.length-1]=JSON.parse(JSON.stringify(trace[trace.length-1]));
  }
  function button(name, expected=true, advanceClock=true){
    const b=[...document.querySelectorAll("button[data-action]")].find(x=>x.dataset.action===name);
    if(expected && !b)throw Error("Missing action "+name);
    if(!expected && b)throw Error("Unexpected action "+name);
    b?.click();if(advanceClock)frame();
  }
  function point(x,z,type="pointerdown") {
    const box=document.querySelector("#pond").getBoundingClientRect(), proj=d.project(x,z);
    document.querySelector("#pond").dispatchEvent(new PointerEvent(type,{ bubbles:true,clientX:box.x+proj.x,clientY:box.y+proj.y,pointerId:1,pointerType:"touch",isPrimary:true }));
  }
  function step(tick){let n=0;while(d.world().tick<tick&&d.world().phase!=="end"&&n++<36000)frame(); if(n>=36000)throw Error("virtual clock stalled");}
  frame(); mark("home-start");
  point(-.8,.5);frame(8);const count=ptr.length;
  point(.6,.5,"pointermove");frame(7);point(.8,0,"pointerup");
  window.dispatchEvent(new KeyboardEvent("keydown",{key:"p"}));
  window.dispatchEvent(new KeyboardEvent("keydown",{key:"1"}));
  window.dispatchEvent(new KeyboardEvent("keydown",{key:" "}));
  frame(2); if(ptr.length!==count)throw Error("hold/move/up/keys added actions");
  mark("home-single-pointerdown");
  button("continue");mark("continue-brief");
  const tickBrief=d.world().tick;frame(6);if(d.world().tick!==tickBrief)throw Error("brief advanced");
  button("start");mark("first-start");
  button("goalinfo");mark("objective-info");
  button("resume");button("pause");button("finish",false);
  const t=d.world().tick;frame(20);if(d.world().tick!==t)throw Error("paused world advanced");
  button("resume");point(0,0);frame(2);
  clock.hide(true);frame(5);mark("background-pauses-play");clock.hide(false);
  button("resume");button("quickrestart");mark("quick-restart");
  button("pause");button("map");mark("map-original-path");
  for(let levelIndex=0;levelIndex<replays.length;levelIndex++){
    const replay=replays[levelIndex];
    button("level:"+levelIndex);
    mark(replay.id+"-brief");
    button("start",true,false);r.fit(d.world(),"play");
    if(d.world().lv.id!==replay.id)throw Error("Campaign progression did not unlock "+replay.id);
    mark(replay.id+"-start");
    for(const a of replay.actions){
      step(a.tick);
      if(d.world().phase==="end")break;
      if(a.k!=="tap")button("arm:"+a.k,true,false);
      // Each action goes through the live standalone canvas pointerdown handler
      // and uses the same world-to-screen mapping in both builds.
      point(a.x,a.z);
      mark(replay.id+"-action");
    }
    let n=0;if(d.world().tick<replay.endTick)step(replay.endTick);
    while(d.world().phase!=="end"&&n++<9000)frame();
    if(!d.world().result?.pass)throw Error("Verified native action series did not clear "+replay.id+" score "+d.world().score);
    frame(46);mark(replay.id+"-result");
    if(levelIndex<replays.length-1){button("map");mark(replay.id+"-map");}
  }
  button("map");button("home");button("sandbox");mark("lab-start");
  for(const [i,kind] of ["pebble","duck","sponge","bomb","fish","frog","bowling"].entries()){
    button("arm:"+kind);point(-2+i*.6,-.9+i*.22);frame(32);mark("lab-"+kind);
  }
  // Settings screen and sandbox retain the original routing; this action must not pause the lab.
  clock.hide(true);const labTime=d.world().tick;frame(14);clock.hide(false);
  if(d.world().tick<=labTime)throw Error("lab got the campaign visibility pause");
  mark("lab-background-simulates");
  button("refill");mark("lab-refill");button("home");button("settings");
  const sfx=document.querySelector('[data-setting="sfx"]'); sfx.value=".4";sfx.dispatchEvent(new Event("input",{bubbles:true}));frame();
  mark("settings-volume");button("home");mark("last-home");
  return {trace, ev, ptr, frames};
}

const audit={baseline:{file:nativeFile,sha256:sha(readFileSync(nativeFile))},candidate:{file:releaseFile,sha256:sha(readFileSync(releaseFile))}};
const browser=await launch(software);
try {
  for (const mobile of [false,true]) {
    const results=[];
    for(const path of paths) {
      const s=await open(browser,path,{virtual:true,mobile});
      try {
        results.push(await s.page.evaluate(runScript,cases));
        assert.deepEqual(s.errors,[]);
        assert.deepEqual(s.network,[]);
      } finally { await s.c.close(); }
    }
    assert.deepEqual(results[1],results[0],mobile?"mobile traces differ":"desktop traces differ");
    const one=results[0];
    const record={checkedWorldSnapshots:one.trace.length,worldEvents:one.ev.length,acceptedInputs:one.ptr.length,advanceCalls:one.frames,traceSha256:sha(JSON.stringify(one))};
    audit[mobile?"mobileVirtual":"desktopVirtual"]=record;
    console.log(mobile?"virtual touch parity":"virtual desktop parity",JSON.stringify(record));
  }
} finally { await browser.close(); }

for(const [kind,args] of [["webgl",webgl],["fallback",software]]) {
  const browser=await launch(args);
  try {
    const s=await open(browser,paths[1],{mobile:true});
    const p=s.page, click = action => p.locator('button[data-action="'+action+'"]').click();
    const point = async (x,z) => {const xy=await p.evaluate(([x,z])=>window.__ripple.project(x,z),[x,z]);await p.locator("#pond").tap({position:xy});};
    await p.screenshot({path:resolve(output,kind+"-home.png")});
    await click("continue");await click("start");await point(0,0);
    await p.waitForFunction(()=>window.__ripple.world().started);
    await p.screenshot({path:resolve(output,kind+"-hud.png")});
    await click("pause");
    const t=await p.evaluate(()=>window.__ripple.world().tick);await p.waitForTimeout(180);
    assert.equal(await p.evaluate(()=>window.__ripple.world().tick),t);
    await click("map");await click("home");await click("sandbox");
    await click("arm:duck");await point(0,.6);
    await p.waitForFunction(()=>window.__ripple.world().coins===48&&window.__ripple.world().bodies.some(b=>b.kind==="duck"));
    const model=await p.evaluate(()=>({kind:window.__ripple.renderer().kind, mesh:window.__ripple.renderer().donorMeshes?.get("duck")?.donor===true,
      tools:Array.from(document.querySelectorAll(".trayitem .toyicon")).filter(img=>img.complete&&img.naturalWidth>0&&img.src.startsWith("data:image/png")).length}));
    assert.equal(model.kind,kind==="webgl"?"webgl2":"canvas2d");
    assert.equal(model.mesh,kind==="webgl");
    assert.equal(model.tools,7);
    await p.screenshot({path:resolve(output,kind+"-lab.png")});
    assert.deepEqual(s.errors,[]);assert.deepEqual(s.network,[]);
    audit[kind]={physicalTouch:true,paused:true,offline:true,duckCoins:48,model,...model};
  } finally { await browser.close(); }
}
writeFileSync(resolve(output,"parity-report.json"),JSON.stringify(audit,null,2)+"\n");

