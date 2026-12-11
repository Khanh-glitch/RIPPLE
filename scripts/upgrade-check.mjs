import assert from 'node:assert/strict';
import { build } from 'esbuild';
const bundle = await build({stdin:{contents:'export {World,sailPolar} from "./src/engine/world"; export {ALL_LEVELS} from "./src/engine/levels"; export {OBJ_ORDER,buoyPoints,zoneSd} from "./src/engine/defs";',resolveDir:process.cwd()},bundle:true,format:'esm',platform:'node',write:false});
const {World,sailPolar,ALL_LEVELS,OBJ_ORDER,buoyPoints,zoneSd} = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const tick = (w,n) => {for(let i=0;i<n;i++){w.step();w.events=[];}};
const base = {id:'qa',name:{en:'QA',vi:'QA'},zone:[{t:'c',x:0,z:0,a:5,b:5,r:0}],balls:[{x:3,z:2,c:0,t:1}],holes:[],time:999,budget:999,objects:OBJ_ORDER,minScore:0,stars:[[],[],[]],hints:[],wind:{dir:0,keys:[[0,4]],turb:0}};
const make = (extra={}) => {const w=new World({...base,...extra},true,false,123);w.started=true;return w;};
const drop = (w,kind,x=0,z=0) => {assert(w.drop(kind,x,z,{y:.001}));tick(w,4);const b=w.bodies.find(b=>b.kind===kind&&!b.dead);assert(b,`${kind} did not land`);return b;};
const metrics={};
// New hull mechanics: an actual no-go sector and stronger beam reach.
assert.equal(sailPolar(0),0);assert(sailPolar(Math.PI/2)>sailPolar(Math.PI*.98));
const sailed=make(),sail=drop(sailed,'sail');sailed.aim(sail.id,0,4);tick(sailed,180);
assert(sail.drive>0);assert(Math.hypot(sail.x,sail.z)>.1);metrics.sail={drive:sail.drive,displacement:Math.hypot(sail.x,sail.z)};
// A real placed baffle changes the same field sampled by the renderer.
const sheltered=make();tick(sheltered,6);const exposed=sheltered.wind.at(2,0,{x:0,z:0}).x;
const vane=drop(sheltered,'vane');sheltered.aim(vane.id,4,0);tick(sheltered,90);
const lee=sheltered.wind.at(2,0,{x:0,z:0}).x;
assert(lee<exposed*.75,`windbreak failed: ${lee} versus ${exposed}`);metrics.vane={exposed,lee};
// Anchor hooks both nearby balls and releases links on the player's tap.
const tethered=make({wind:{dir:0,keys:[[0,0]],turb:0},balls:[{x:-.7,z:.4,c:0,t:1},{x:.7,z:.4,c:1,t:1}]});
const anchor=drop(tethered,'drogue',0,-.5);tick(tethered,30);
assert.equal(anchor.links.length,2);assert(tethered.use(anchor.x,anchor.z));assert.equal(anchor.links.length,0);metrics.drogue={hooks:2,released:true};
// Variant (1)'s gate uses exactly the same missing buoys for art and collision.
const gate={t:'c',x:5,z:0,a:1.3,b:1.3,r:0};
const full=buoyPoints(base.zone),open=buoyPoints(base.zone,[gate]);assert(open.length<full.length);assert(open.every(p=>zoneSd([gate],p.x,p.z)>=0));
const escaped=make({gaps:[gate],drain:.6,wind:{dir:0,keys:[[0,0]],turb:0}});const ball=escaped.bodies.find(b=>b.kind==='ball');ball.x=6;ball.z=0;tick(escaped,1);assert.equal(escaped.stats.lost,1);metrics.gate={full:full.length,open:open.length,escaped:true};
// Full array scans catch unstable fields, rather than sampling a few cells.
for(let index=11;index<20;index++){
  const w=new World(ALL_LEVELS[index],false,true,123+index);w.started=true;
  for(let t=0;t<480;t++){
    if(t%90===20)w.tap(-1,1);
    if(t===150&&w.lv.objects.length)w.drop(w.lv.objects[0],.2,.2,{y:.1});
    w.step();w.events=[];
    for(const b of w.bodies)assert([b.x,b.y,b.z,b.vx,b.vz].every(Number.isFinite),`nonfinite body at ${index+1}`);
  }
  for(const key of ['h','v','gx','gz','foam'])assert(w.water[key].every(Number.isFinite),`nonfinite water ${key} at ${index+1}`);
  assert(w.wind.data.every(Number.isFinite));
  for(const l of w.logs)assert([l.x,l.z,l.angle,l.vx,l.vz].every(Number.isFinite));
  console.log(`PASS chapter 2 level ${index+1}: finite water/wind/bodies/logs`);
}
console.log(JSON.stringify(metrics,null,2));
// Existing saves remain readable, with original scores/settings/loadout intact.
const oldSave={v:1,levels:{'1-4':{stars:2,best:180},'2-4':{stars:1,best:200}},loadout:['pebble','duck'],seen:['duck'],settings:{lang:'vi',quality:'high',sfx:.4,music:.2,haptics:false}};
globalThis.localStorage={getItem:()=>JSON.stringify(oldSave)};
const saveBundle=await build({entryPoints:['src/engine/save.ts'],bundle:true,format:'esm',platform:'node',write:false});
const saveApi=await import(`data:text/javascript;base64,${Buffer.from(saveBundle.outputFiles[0].text).toString('base64')}`);
const loaded=saveApi.loadSave();
for(const key of Object.keys(oldSave))assert.deepEqual(loaded[key],oldSave[key]);
assert.equal(saveApi.loadoutSlots(loaded),5);
console.log('PASS: existing save scores, settings and loadout preserved');
