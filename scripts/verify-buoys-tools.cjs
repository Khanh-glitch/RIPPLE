// Verify the boundary port and the sponge's added fast-ball brake without rendering.
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
const cache={};function load(name){if(cache[name])return cache[name].exports;const m={exports:{}};cache[name]=m;const source=name==='buoys'?fs.readFileSync('offline/buoys.js','utf8'):ts.transpileModule(fs.readFileSync('src/game/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('module','exports','require',source)(m,m.exports,id=>load(id.replace(/^\.\//,'')));return m.exports}
const {ALL_LEVELS}=load('levels'),{zoneSd}=load('defs'),{boundary}=load('buoys'),{World}=load('world');
for(const lv of ALL_LEVELS){const pts=boundary(lv.zone);assert(pts.length>12,lv.id+' boundary is missing');for(const p of pts)assert(Math.abs(zoneSd(lv.zone,p.x,p.z))<.001,lv.id+' buoy off boundary')}
const w=new World({...ALL_LEVELS[0],objects:['sponge'],budget:20},true);assert(w.drop('sponge',0,0));for(let i=0;i<18;i++)w.step();const sponge=w.bodies.find(b=>b.kind==='sponge');assert(sponge);sponge.x=0;sponge.z=0;
const b=w.aliveBalls()[0];b.x=.8;b.z=0;b.vx=5;b.vz=0;w.updateObjects();assert(b.vx>3.2&&b.vx<5,'fast ball should slow without reversing');assert.equal(b.vz,0);
b.vx=2;w.updateObjects();assert(b.vx<2&&b.vx>0,'the stronger sponge must brake slow balls too');b.x=3;b.vx=5;w.updateObjects();assert.equal(b.vx,5,'outside the sponge must be unchanged');
console.log('PASS: buoys match all 11 zone boundaries; sponge brakes balls only inside its effect area.');

const outer=new World({...ALL_LEVELS[0],objects:['duck'],budget:5});
assert(!outer.inZone(5,0));assert(outer.tap(5,0),'outer water must also accept waves');
assert(outer.drop('duck',5,0),'toys may land in outer water');assert.equal(outer.coins,3);
for(let i=0;i<18;i++)outer.step();assert(outer.bodies.some(b=>b.kind==='duck'),'outer drop must actually land');
const coins=outer.coins;assert(!outer.drop('duck',NaN,0));assert(!outer.drop('duck',100,0));assert.equal(outer.coins,coins);
outer.finish();assert(!outer.drop('duck',5,0));assert.equal(outer.coins,coins);
console.log('PASS: outer-water drops land and cost once; invalid coordinates and ended rounds stay blocked.');

// A real float collision rebounds a fast ball, but water travels through that same line.
const wall=new World({...ALL_LEVELS[0],balls:[],holes:[]},true);
const post=wall.buoys[0],ball=wall.addBall(post.x-.7,post.z,0,1);ball.vx=6;
let bounced=false;for(let i=0;i<80;i++){wall.step();if(ball.vx<-.1)bounced=true}
assert(bounced,'ball must rebound from a visible buoy');assert(wall.inZone(ball.x,ball.z),'ball must remain inside');
const waves=new World({...ALL_LEVELS[0],balls:[],holes:[]},true);waves.water.bump(post.x-.5,post.z,.55,.3);
let crossed=0;for(let i=0;i<60;i++){waves.step();crossed=Math.max(crossed,Math.abs(waves.water.sample(waves.water.h,post.x+.65,post.z)))}assert(crossed>.005,'buoys must not mask or stop waves');
for(const lv of ALL_LEVELS){for(let angle=0;angle<16;angle++){
 const test=new World({...lv,balls:[],holes:[]},true),a=angle/16*Math.PI*2;
 const cx=lv.zone.reduce((s,p)=>s+p.x,0)/lv.zone.length,cz=lv.zone.reduce((s,p)=>s+p.z,0)/lv.zone.length;
 const b=test.addBall(cx,cz,0,1);
 for(let i=0;i<130;i++){b.vx=Math.cos(a)*6;b.vz=Math.sin(a)*6;test.step()}
 assert(test.inZone(b.x,b.z),lv.id+' ball escaped the buoy line at '+angle);
}}
console.log('PASS: fast-ball rebounds and 176 outward pressure cases stay inside; waves cross the buoy line.');

const {BuoyMotion}=load('buoys');const calm=new World({...ALL_LEVELS[0],balls:[],holes:[]},true),spring=new BuoyMotion(calm,0);
calm.water.h.fill(.25);let pose;for(let i=1;i<=120;i++)pose=spring.step(calm,i/120);
assert(pose[0].y>.25,'buoys must follow a rising water surface');
calm.water.h.fill(0);for(let i=121;i<=360;i++)spring.step(calm,i/120);
spring.hit({index:0,s:2,nx:-1,nz:0});let maxShift=0,maxCompression=0,neighbor=0;
for(let i=361;i<=420;i++){pose=spring.step(calm,i/120);maxShift=Math.max(maxShift,Math.abs(pose[0].x-calm.buoys[0].x));maxCompression=Math.max(maxCompression,pose[0].compression);neighbor=Math.max(neighbor,Math.abs(pose[1].x-calm.buoys[1].x));}
assert(maxShift>.01&&maxShift<=.086);assert(maxCompression>.1&&neighbor>.001,'impact should compress the float and tug the adjacent tether');
for(let i=421;i<=840;i++)pose=spring.step(calm,i/120);
assert(Math.abs(pose[0].x-calm.buoys[0].x)<.001&&Math.abs(pose[0].y-.065)<.001,'tether must settle back to its anchor');
console.log('PASS: buoy springs follow waves, compress on impact, tug neighbors and settle without drift.');
