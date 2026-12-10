const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict'),cache={};
function load(n){if(cache[n])return cache[n].exports;const m={exports:{}};cache[n]=m;new Function('module','exports','require',ts.transpileModule(fs.readFileSync('src/game/'+n+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>load(id.replace(/^\.\//,'')));return m.exports}
const {World}=load('world'),{ALL_LEVELS}=load('levels'),{OBJ_ORDER,TOOL_RULES:R}=load('defs'),m={exports:{}};new Function('module','exports','require',fs.readFileSync('offline/tool-signals.js','utf8'))(m,m.exports,load);const {interactions,preview}=m.exports;
const make=()=>new World({...ALL_LEVELS[0],balls:[],holes:[],objects:OBJ_ORDER,budget:99},true);
const place=(w,k,x,z)=>{w.drop(k,x,z);while(w.falling.length)w.step();return w.bodies.filter(b=>b.kind===k).at(-1)};
{
 const w=make(),f=place(w,'fish',0,0),b=w.addBall(.9,0,0,2);f.hx=1;f.hz=0;f.targetId=b.id;
 assert(interactions(w).some(v=>v.kind==='fish'&&v.target===b.id));b.x=-.9;assert(!interactions(w).some(v=>v.kind==='fish'));b.x=.9;b.vx=R.fish.speed;assert(!interactions(w).some(v=>v.kind==='fish'),'no thrust highlight when motor cannot add speed');
}
{
 const w=make(),s=place(w,'sponge',0,0),b=w.addBall(1,0,0,1);assert.equal(interactions(w).length,0,'still balls are not shown braking');b.vx=1;assert(interactions(w).some(v=>v.kind==='sponge'));s.release=.2;assert.equal(interactions(w).length,0,'release must visibly open the brake');s.release=0;b.x=R.sponge.radius+.01;assert.equal(interactions(w).length,0);
}
{
 const w=make(),b=w.addBall(1,0,0,1),f={kind:'bowling',x:0,z:0,age:.5,burst:false};w.fields.push(f);assert(interactions(w).some(v=>v.kind==='bowling'));f.burst=true;assert.equal(interactions(w).length,0);f.burst=false;b.x=R.bowling.radius+.01;assert.equal(interactions(w).length,0);
}
{
 const w=make(),a=w.addBall(0,0,0,1);w.addBall(0,1.1,2,1);assert.equal(preview(w,'pebble',-.55,0).targets.length,1);assert.equal(preview(w,'pebble',-3,0).targets.length,0);assert.equal(preview(w,'bomb',0,0).targets.length,2);
}
{
 const w=make(),duck=place(w,'duck',0,0),ball=w.addBall(-1.35,0,0,1);ball.vx=4;w.events=[];for(let i=0;i<12;i++)w.step();const e=w.events.find(e=>e.e==='bounce');assert(e&&e.id===ball.id&&e.source===duck.id&&e.vx<0,'bumper effect follows the resolved impulse, including shallow registered contacts');
}
{const w=make(),ahead=w.addBall(1,0,0,1),behind=w.addBall(-1.5,0,2,1),v=preview(w,'frog',0,0);assert(v.targets.some(b=>b.id===ahead.id));assert(!v.targets.some(b=>b.id===behind.id),'frog preview uses landing pulses, not a fictitious pulse at release');assert.equal(v.zones.length,3)}
console.log('PASS: visual force signals obey motor direction, speed, braking/release, field lifetime and precise target limits; bumper event follows the real rebound.');
