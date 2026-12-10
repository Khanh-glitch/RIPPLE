const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict'),crypto=require('node:crypto'),cache={};
function load(n){if(cache[n])return cache[n].exports;const m={exports:{}};cache[n]=m;const js=fs.readFileSync(fs.existsSync('src/game/'+n+'.ts')?'src/game/'+n+'.ts':'offline/'+n+'.js','utf8');new Function('module','exports','require',ts.transpileModule(js,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>load(id.replace(/^\.\//,'')));return m.exports}
const m={exports:{}};new Function('module','exports','require',fs.readFileSync('offline/water-motion.js','utf8'))(m,m.exports,load);const {Surface,bodyPose,receive,gatherDepth,energy}=m.exports,{World}=load('world'),{ALL_LEVELS}=load('levels'),{OBJ_ORDER}=load('defs'),{GRID,OX,OZ}=load('water');
const make=()=>new World({...ALL_LEVELS[0],balls:[],holes:[],objects:OBJ_ORDER,budget:99},true),hash=a=>crypto.createHash('sha256').update(Buffer.from(a.buffer)).digest('hex');
{
 const w=make(),s=new Surface(),f={kind:'bowling',x:0,z:0,age:.4,burst:false};w.fields.push(f);const before=['h','v','gx','gz','foam'].map(k=>hash(w.water[k]));s.update(w);assert.deepEqual(['h','v','gx','gz','foam'].map(k=>hash(w.water[k])),before,'the visual depression cannot change physics');
 assert(w.water.sample(s.h,0,0)<-.25);assert(w.water.sample(s.gx,1,0)>.05);assert(Math.abs(w.water.sample(s.h,4,0))<1e-8,'no rim or invisible wall outside the effect');
 const x=1.1,z=.4,eps=GRID.dx;const derivative=(w.water.sample(s.h,x+eps,z)-w.water.sample(s.h,x-eps,z))/(2*eps);assert(Math.abs(derivative-w.water.sample(s.gx,x,z))<.003,'refraction normals must match the depressed surface');
 assert.equal(gatherDepth(0),0);assert.equal(gatherDepth(1.5),0);assert(gatherDepth(.4)>gatherDepth(.1));assert(gatherDepth(1.35)<gatherDepth(1));f.age=1.5;s.update(w);assert.deepEqual(s.h,w.water.h,'the trough returns continuously to the real surface');
}
{
 const w=make();w.drop('sponge',0,0);while(w.falling.length)w.step();const b=w.bodies.find(b=>b.kind==='sponge');for(const k of ['h','v','gx','gz','foam'])w.water[k].fill(0);b.stored=0;assert.equal(energy(w,b),0);const s=new Surface().update(w);assert(w.water.sample(s.foam,0,0)<-.8,'quiet water suppresses cosmetic shimmer');assert.equal(w.water.sample(s.foam,3,0),0);assert.equal(bodyPose(w,b).sy,1);
 b.stored=1;const full=bodyPose(w,b);assert(full.sy>1.15&&full.tint[0]<.8&&full.heave<0);b.stored=0;b.release=.325;receive(w,{e:'squeeze',x:0,z:0,charge:1});const squeezed=bodyPose(w,b);assert(squeezed.sy<.6&&squeezed.sx>1.15,'real release compresses the sponge');assert(!new Surface().update(w).regions.some(r=>r.kind==='sponge'),'squeezing visibly reopens the calm zone');b.release=0;assert.equal(bodyPose(w,b).sy,1);assert.equal(Math.abs(bodyPose(w,b).heave),0);
}
console.log('PASS: smooth water depression/refraction, still sponge zone, wet expansion, release compression and recovery; original physics arrays unchanged.');


{
 const toy={exports:{}};new Function('module','exports','require',fs.readFileSync('offline/toy-view.js','utf8'))(toy,toy.exports,id=>id==='toy-pack'?{}:id==='fflate'?require('fflate'):load(id));
 const {landedPose,rememberThrow}=toy.exports,w=make();w.drop('sponge',0,0);const f=w.falling[0];rememberThrow(w,f,{yaw:-.4,lift:60});while(w.falling.length)w.step();const b=w.bodies.find(b=>b.kind==='sponge');let pose=landedPose(w,b,b.x,b.z,0);assert.equal(pose.surfaceBlend,0,'the first landed image must stay at the shown target');b.stored=1;assert.equal(bodyPose(w,b,pose.surfaceBlend).sy,1);
 for(let i=1;i<=60;i++){w.tick++;b.vx=(i%2?1:-1)*1e-9;b.vz=(i%3?1:-1)*1e-9;pose=landedPose(w,b,b.x,b.z,i/60);assert(Math.abs(pose.yaw+.4)<1e-9,'anchored sponge must not rotate with numerical noise')}
 assert.equal(pose.surfaceBlend,1);assert(bodyPose(w,b,pose.surfaceBlend).sy>1.15);
 console.log('PASS: stable sponge heading and eased water/material handoff preserve the first impact position.');
}
