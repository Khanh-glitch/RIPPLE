const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict'),cache={};function load(n){if(cache[n])return cache[n].exports;const m={exports:{}};cache[n]=m;new Function('module','exports','require',ts.transpileModule(fs.readFileSync('src/game/'+n+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>load(id.replace(/^\.\//,'')));return m.exports}
const {World}=load('world'),{ALL_LEVELS}=load('levels'),{OBJ_ORDER,TOOL_RULES:R,zoneSd,BUOY_RADIUS,holeRadius}=load('defs');
const make=()=>new World({...ALL_LEVELS[0],balls:[],holes:[],objects:OBJ_ORDER,budget:99,time:999},true);
const steps=(w,n)=>{for(let i=0;i<n;i++){w.step();for(const b of w.bodies)assert(Number.isFinite(b.x+b.z+b.vx+b.vz))}};
function drop(w,k,x,z){const id=w.nextId;assert(w.drop(k,x,z));while(w.falling.length)w.step();return w.bodies.find(b=>b.id===id)}
function calm(w){for(const key of ['h','v','gx','gz','foam'])w.water[key].fill(0)}
{
 const w=make(),ball=w.addBall(.6,0,0,1);drop(w,'pebble',0,0);assert(ball.vx>1&&ball.assisted.pebble>w.tick);console.log('PASS pebble: strong directed local strike',ball.vx.toFixed(2));
}
{
 const w=make(),duck=drop(w,'duck',0,0);calm(w);duck.x=.45;duck.vx=2;steps(w,150);assert(Math.hypot(duck.x,duck.z)<.12,'duck should return to its anchor');const ball=w.addBall(-1.25,0,0,1);ball.vx=4;let bounced=false;for(let i=0;i<45;i++){w.step();if(ball.vx<-.3)bounced=true}assert(bounced);console.log('PASS duck: anchored elastic bank-shot bumper');
}
{
 const w=make(),sponge=drop(w,'sponge',0,0);calm(w);const ball=w.addBall(1.1,0,0,1);ball.vx=2;for(let i=0;i<30;i++)w.updateObjects();assert(ball.vx<1.3&&ball.vx>0);assert(sponge.life>17);assert(ball.assisted.sponge>w.tick);console.log('PASS sponge: brakes slow balls and persists as a calm zone',ball.vx.toFixed(2));
}
{
 const w=make(),first=drop(w,'bomb',0,0),second=drop(w,'bomb',2,0);calm(w);first.fuse=.04;second.fuse=1.8;const ball=w.addBall(1,.8,0,1);steps(w,4);assert(second.fuse<R.bomb.chain+.01);steps(w,20);assert.equal(w.events.filter(e=>e.e==='explode').length,2);assert(ball.assisted.bomb>0);console.log('PASS bomb: area blast ignites neighboring bombs');
}
{
 const w=make(),ball=w.addBall(1,0,0,3),fish=drop(w,'fish',-.6,0);calm(w);steps(w,100);assert(ball.x>2&&ball.assisted.fish>0);assert(w.bodies.includes(fish)&&fish.life>2);console.log('PASS fish: sustained motor pushes a heavy ball',ball.x.toFixed(2));
 const centered=make(),target=centered.addBall(0,0,0,1),motor=drop(centered,'fish',0,0);assert(Math.hypot(motor.hx,motor.hz)>.99,'direct placements cannot create a motionless fish');assert(target);
}
{
 const w=make();w.addBall(0,0,0,1);w.addBall(1.6,0,0,1);const frog=drop(w,'frog',-1.5,0);w.aim(frog.id,1.8,0);steps(w,190);assert.equal(w.events.filter(e=>e.e==='hop').length,3);assert(w.stats.merges>=1);console.log('PASS frog: three targeted pulses bring a matching pair together');
}
{
 const w=make();w.addBall(-1.2,0,0,1);w.addBall(1.2,0,0,1);drop(w,'bowling',0,0);steps(w,25);const clone=w.clone();clone.fields[0].age+=.2;assert.notEqual(clone.fields[0].age,w.fields[0].age);steps(w,130);assert.equal(w.fields.length,0);assert.equal(w.stats.merges,1);assert(w.aliveBalls().some(b=>Math.hypot(b.x,b.z)<.9));console.log('PASS bowling: gathers a pair and leaves the merged cluster settled; cloned fields independent');
}
console.log('PASS: all seven object roles have observable mechanical effects.');

for(const h of ALL_LEVELS[10].holes){assert(-zoneSd(ALL_LEVELS[10].zone,h.x,h.z)>holeRadius(h.t)+BUOY_RADIUS,'final-level rings must clear the buoy line');for(const b of ALL_LEVELS[10].balls)if(b.c===h.c&&b.t<=h.t)assert(Math.hypot(b.x-h.x,b.z-h.z)>=holeRadius(h.t)*.8,'no initial ball may auto-bank')}
console.log('PASS: final-level rings are accessible inside the floats and do not auto-capture initial balls.');
