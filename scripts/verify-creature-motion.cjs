const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict'),cache={};
function load(n){if(cache[n])return cache[n].exports;const m={exports:{}};cache[n]=m;const file=fs.existsSync('src/game/'+n+'.ts')?'src/game/'+n+'.ts':'offline/'+n+'.js';new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>load(id.replace(/^\.\//,'')));return m.exports}
const motion=load('creature-motion'),{World}=load('world'),{ALL_LEVELS}=load('levels'),{TOOL_RULES:R,OBJ_ORDER}=load('defs'),make=()=>new World({...ALL_LEVELS[0],objects:OBJ_ORDER,budget:99,balls:[],holes:[]},true);
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
{
 const w=make();w.drop('fish',0,0);while(w.falling.length)w.step();const f=w.bodies.find(b=>b.kind==='fish');f.hx=1;f.hz=0;f.targetId=0;let free;for(let i=0;i<20;i++){w.tick++;free=motion.pose(w,f,1,R)}assert(!free.pushing);assert.equal(free.effort,0);
 const ball=w.addBall(.95,0,0,2);f.targetId=ball.id;let push;for(let i=0;i<20;i++){w.tick++;push=motion.pose(w,f,1,R)}assert(push.pushing&&push.effort>.6&&push.stage==='push');const delta=(motion.pose(w,f,1,R).phase-push.phase+Math.PI*2)%(Math.PI*2);close(delta,0);
 const before=JSON.stringify(w.bodies);for(let i=0;i<20;i++)motion.pose(w,f,1,R);assert.equal(JSON.stringify(w.bodies),before,'animation cannot mutate the motor or the ball');
 ball.x=-.95;w.tick++;assert(!motion.pose(w,f,1,R).pushing,'no increased effort on a ball behind the fish');ball.x=f.r+ball.r+.15;ball.vx=R.fish.speed;w.tick++;assert(!motion.pose(w,f,1,R).pushing,'a separated ball already at motor speed adds no load');ball.x=.95;f.vx=3;w.tick++;assert(motion.pose(w,f,1,R).pushing,'a motor-driven body can also push through physical contact');ball.vx=5;w.tick++;assert(!motion.pose(w,f,1,R).pushing,'a ball escaping faster than the fish cannot carry contact load');
 assert(Math.abs(motion.fishFrame(Math.PI/2,1).tail)>Math.abs(motion.fishFrame(Math.PI/2,0).tail)*2);
 const bone={id:1,role:'tail',pivot:[0,.2,-.4],parent:0},a=motion.matrices(motion.fishFrame(Math.PI/2,1),[bone]),b=motion.matrices(motion.fishFrame(Math.PI*1.5,1),[bone]);motion.transform(bone.pivot,a[1]).forEach((v,i)=>close(v,bone.pivot[i]));const left=motion.transform([0,.2,-.8],a[1]),right=motion.transform([0,.2,-.8],b[1]);assert(left[0]*right[0]<0,'the tail itself must cross the midline');assert.deepEqual(motion.transform([0,.2,.5],a[0]),[0,.2,.5],'the eyes/head remain rigid');
}
{
 const crouch=motion.frogFrame('crouch',1),takeoff=motion.frogFrame('flight',0),end=motion.frogFrame('flight',1),land=motion.frogFrame('land',0);for(const k of ['sx','sy','sz','extension','front','heave','pitch'])close(crouch[k],takeoff[k]);for(const k of ['extension','front','pitch','heave'])close(end[k],land[k]);
 assert(crouch.sy<.8);assert.equal(takeoff.airHeight,0);assert(motion.frogFrame('flight',.5).airHeight>.9);assert.equal(end.airHeight,0);assert(motion.frogFrame('land',.5).heave<0);assert.equal(motion.frogFrame('land',1).sy,1);
 const rig=[{id:1,role:'thigh-left',pivot:[-.39,.38,-.28],parent:0},{id:2,role:'shin-left',pivot:[-.62,.25,-.43],parent:1}],fold=motion.matrices(crouch,rig),kick=motion.matrices(motion.frogFrame('flight',.25),rig),foot=[-.74,.07,.25];assert(motion.transform(foot,kick[2])[2]<motion.transform(foot,fold[2])[2]-.8,'hind feet must kick backward independently of the body');
 const w=make();w.drop('frog',0,0);while(w.falling.length)w.step();const f=w.bodies.find(b=>b.kind==='frog');f.air=false;f.st=.05;f.hops=0;assert.equal(motion.pose(w,f,1,R).stage,'crouch');f.hops=3;assert.equal(motion.pose(w,f,1,R).stage,'rest','no extra preparation after the final pulse');f.air=true;f.st=.25;assert.equal(motion.pose(w,f,1,R).stage,'flight');
}
console.log('PASS: real contact controls fish effort; joint pivots and rigid head preserved; frog crouch, kick, flight and landing join continuously; no state mutation or extra hops.');

{
 const toy={exports:{}};new Function('module','exports','require',fs.readFileSync('offline/toy-view.js','utf8'))(toy,toy.exports,id=>id==='toy-pack'?{}:id==='fflate'?require('fflate'):load(id));
 const w=make();w.drop('frog',0,0);while(w.falling.length)w.step();const f=w.bodies.find(b=>b.kind==='frog');f.air=true;f.sx=-1;f.sz=0;f.tx=1;f.tz=0;f.hx=-1;f.hz=0;
 let pose;for(let i=0;i<30;i++){w.tick++;pose=toy.exports.landedPose(w,f,f.x,f.z,w.clock)}assert(pose.yaw>1.4,'a new route command cannot turn the frog away from its current in-flight trajectory');
 console.log('PASS: an in-air route change preserves the current jump heading.');
}
