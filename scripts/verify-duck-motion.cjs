const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict'),crypto=require('node:crypto'),cache={};
function load(n){if(cache[n])return cache[n].exports;const m={exports:{}};cache[n]=m;const file=fs.existsSync('src/game/'+n+'.ts')?'src/game/'+n+'.ts':'offline/'+n+'.js';new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>load(id.replace(/^\.\//,'')));return m.exports}
const ducks=load('duck-motion'),{World}=load('world'),{ALL_LEVELS}=load('levels'),{OBJ_ORDER}=load('defs');
const make=()=>{const w=new World({...ALL_LEVELS[0],objects:OBJ_ORDER,balls:[],holes:[],budget:99},true);w.drop('duck',0,0);while(w.falling.length)w.step();for(const key of ['h','v','gx','gz','foam'])w.water[key].fill(0);w.events=[];const b=w.bodies.find(b=>b.kind==='duck');b.x=b.z=b.sx=b.sz=b.vx=b.vz=0;ducks.heading(w,b,0);return {w,b}},tick=(w,b,n)=>{let v;for(let i=0;i<n;i++){w.tick++;ducks.heading(w,b,0);v=ducks.pose(w,b)}return v},hash=w=>['h','v','gx','gz','foam'].map(k=>crypto.createHash('sha256').update(Buffer.from(w.water[k].buffer)).digest('hex')).join(':');
{
 const {w,b}=make(),before=hash(w),bodies=JSON.stringify(w.bodies);const v=tick(w,b,180);assert.equal(v.pitch,0);assert.equal(v.roll,0);assert.equal(v.heave,0);assert.equal(v.yaw,0);assert.equal(hash(w),before);assert.equal(JSON.stringify(w.bodies),bodies,'buoyancy presentation cannot move the collider');
 w.water.h.fill(.18);w.water.gx.fill(.16);w.water.gz.fill(-.12);const first=tick(w,b,1);assert(first.heave<-.1,'heave lags a sudden crest rather than snapping');const lifted=tick(w,b,150);assert(Math.abs(lifted.heave)<.002&&lifted.roll>.06&&lifted.pitch>.04);assert(Math.abs(lifted.roll)<.28);
 w.water.h.fill(0);w.water.gx.fill(0);w.water.gz.fill(0);const rest=tick(w,b,240);assert(Math.abs(rest.heave)<.001&&Math.hypot(rest.pitch,rest.roll)<.001,'waves settle without an idle sine');
 const frozen=ducks.pose(w,b);for(let i=0;i<20;i++)assert.deepEqual(ducks.pose(w,b),frozen,'rendering twice or pausing cannot advance the springs');
}
{
 const {w,b}=make();ducks.receive(w,{e:'bounce',source:b.id,x:.62,z:0,sx:0,sz:0,s:4,ix:-5,iz:0});let peak=0,negative=false;for(let i=0;i<70;i++){const p=tick(w,b,1);peak=Math.max(peak,Math.hypot(p.pitch,p.roll));negative||=p.roll<-.02}assert(negative&&peak>.04&&peak<.28,'the impact tilts the hull in the real impulse direction');const rest=tick(w,b,180);assert(Math.hypot(rest.pitch,rest.roll)<.001&&Math.abs(rest.yaw)<.002);assert(Math.abs(rest.heave)<.001);
 const {w:w2,b:b2}=make();ducks.receive(w2,{e:'bounce',source:b2.id,x:0,z:.62,sx:0,sz:0,s:4,ix:0,iz:-5});const fore=tick(w2,b2,8);assert(fore.pitch>.03&&Math.abs(fore.roll)<.001,'a frontal hit pitches instead of rolling');
}
{
 const {w,b}=make();assert(ducks.cord(w,b));w.use(0,0);b.vx=1;const release=ducks.pose(w,b);const early=tick(w,b,30);assert(early.yaw>.1&&early.yaw<1.2,'free heading follows drift gradually');const drift=tick(w,b,180);assert(Math.abs(drift.yaw-Math.PI/2)<.1,JSON.stringify(drift));assert.equal(ducks.cord(w,b),null,'released cord drops away instead of a floating icon');b.vx=0;const still=tick(w,b,150);w.use(0,0);const pin=ducks.pose(w,b);assert(Math.abs(pin.yaw-still.yaw)<.001,'reanchoring retains the current heading');tick(w,b,90);assert(ducks.cord(w,b).alpha>.6);
}
{
 const run=free=>{const {w,b}=make();if(free)w.use(0,0);w.tap(-.95,0);for(let i=0;i<140;i++)w.step();return Math.hypot(b.x,b.z)};const held=run(false),free=run(true);assert(free>.5&&free>held*3,'only the real unanchored collider drifts with the wave');console.log('drift',JSON.stringify({anchored:held,free}));
}
{
 const {w,b}=make();b.vx=1;b.anchored=false;for(let i=0;i<120;i++){w.tick+=6;w.water.h.fill(i%2?.5:-.5);w.water.gx.fill(i%2?.7:-.7);const p=ducks.pose(w,b);assert(Number.isFinite(p.heave+p.pitch+p.roll+p.yaw));assert(Math.abs(p.worldPitch)<=.28&&Math.abs(p.worldRoll)<=.28)}
}
console.log('PASS: calm rest, wave-following inertia, directional impact and settling, continuous free yaw, tether transitions, pause and unchanged physics buffers.');

{
 const toy={exports:{}};new Function('module','exports','require',fs.readFileSync('offline/toy-view.js','utf8'))(toy,toy.exports,id=>id==='toy-pack'?{}:id==='fflate'?require('fflate'):load(id));
 const w=new World({...ALL_LEVELS[0],objects:OBJ_ORDER,balls:[],holes:[],budget:99},true);w.drop('duck',0,0);const f=w.falling[0];toy.exports.rememberThrow(w,f,{yaw:.42,lift:60});while(w.falling.length)w.step();for(const e of w.events)ducks.receive(w,e);const b=w.bodies.find(b=>b.kind==='duck'),p=toy.exports.landedPose(w,b,b.x,b.z,100),v=ducks.pose(w,b,p.surfaceBlend,p.yaw);assert.equal(p.yaw,.42);assert.equal(p.x,f.x);assert.equal(p.z,f.z);assert.equal(p.surfaceBlend,0);assert.equal(Math.abs(v.heave)+Math.abs(v.pitch)+Math.abs(v.roll),0);assert.deepEqual(toy.exports.landedPose(w,b,b.x,b.z,105),p,'pausing during the first landing cannot advance the handoff');
 console.log('PASS: first impact preserves held direction and aim; the landing handoff uses the game clock.');
}
