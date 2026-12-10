const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict'),crypto=require('node:crypto'),cache={};
function load(n){if(cache[n])return cache[n].exports;const m={exports:{}};cache[n]=m;new Function('module','exports','require',ts.transpileModule(fs.readFileSync('src/game/'+n+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>load(id.replace(/^\.\//,'')));return m.exports}
const {TOOL_TRIALS}=load('tool-trials'),{TOOL_RULES}=load('defs'),report={cases:[],comparisons:{}};
function steps(w,n){for(let i=0;i<n;i++){w.step();for(const b of w.bodies)assert(Number.isFinite(b.x+b.z+b.vx+b.vz))}}
function snap(w){return {stats:w.stats,bodies:w.bodies,fields:w.fields,coins:w.coins,water:crypto.createHash('sha256').update(Buffer.from(w.water.h.buffer)).digest('hex')}}
for(const trial of TOOL_TRIALS){
 const w=trial.create();
 if(trial.kind==='pebble'){w.drop('pebble',-.55,-.6);steps(w,240);report.comparisons.precision={protectedDrift:Math.hypot(w.aliveBalls()[0].x,w.aliveBalls()[0].z-.6)}}
 if(trial.kind==='duck'){const b=w.bodies.find(b=>b.kind==='duck');w.use(b.x,b.z);for(let i=0;i<6;i++){const dx=1.6-b.x,dz=-b.z,d=Math.hypot(dx,dz)||1;w.tap(b.x-dx/d*.95,b.z-dz/d*.95);steps(w,80);if(Math.hypot(b.x-1.6,b.z)<.45)break}w.use(b.x,b.z);assert(b.anchored&&b.m===8);report.comparisons.reposition={x:b.x}}
 if(trial.kind==='sponge'){w.tap(-1.2,0);steps(w,100);const b=w.bodies.find(b=>b.kind==='sponge'),stored=b.stored;assert(stored>=TOOL_RULES.sponge.minimum);w.use(b.x,b.z);steps(w,2);assert.equal(b.stored,0);report.comparisons.storage={captured:stored}}
 if(trial.kind==='bomb'){w.drop('bomb',0,0);steps(w,27);const b=w.bodies.find(b=>b.kind==='bomb');assert(b);w.use(b.x,b.z);steps(w,250);report.comparisons.timing={manualCaptures:w.stats.captured,manualLost:w.stats.lost}}
 if(trial.kind==='fish'){const b=w.bodies.find(b=>b.kind==='fish');w.aim(b.id,3,1);steps(w,330)}
 if(trial.kind==='frog'){const b=w.bodies.find(b=>b.kind==='frog');w.aim(b.id,1.8,0);steps(w,300)}
 if(trial.kind==='bowling'){w.drop('bowling',0,0);steps(w,200);report.comparisons.convergence={radius:Math.hypot(w.aliveBalls()[0].x,w.aliveBalls()[0].z)}}
 assert(trial.done(w),trial.kind+' trial must be achievable through its intended interaction');
 const inputs=w.actions.slice();steps(w,2);const end=w.tick,reference=snap(w);
 for(const schedule of [[1/30],[.1],[1/144,.09,.016]]){
  const replay=trial.create();let i=0,j=0,result;while(!result){replay.advance(schedule[j++%schedule.length],()=>{while(i<inputs.length&&inputs[i].tick===replay.tick)assert(replay.applyAction(inputs[i++]));if(replay.tick===end)result=JSON.parse(JSON.stringify(snap(replay)))});assert(replay.tick<end+10)}
  assert.deepEqual(result,JSON.parse(JSON.stringify(reference)),trial.kind+' interactions must replay identically');
 }
 report.cases.push({kind:trial.kind,success:true,inputs:inputs.length,uses:inputs.filter(a=>a.k==='use').length,aims:inputs.filter(a=>a.k==='aim').length,deterministicSchedules:3});console.log('PASS',trial.kind,'scenario and replayed player decisions');
}
{
 const w=TOOL_TRIALS[0].create();w.tap(-.55,-.6);steps(w,240);const protectedBall=w.bodies.find(b=>b.kind==='ball'&&b.color===2);const drift=protectedBall?Math.hypot(protectedBall.x,protectedBall.z-.6):Infinity;report.comparisons.precision.freeWaveDrift=drift;assert(drift>report.comparisons.precision.protectedDrift*1.5,'precision tool must disturb its neighbor less than a free wave');
}
{
 const w=TOOL_TRIALS[2].create(),b=w.bodies.find(b=>b.kind==='sponge');steps(w,100);assert.equal(b.stored,0,'waiting alone must not charge a sponge');w.tap(-1.2,0);steps(w,100);const charge=b.stored;w.use(b.x,b.z);steps(w,180);report.comparisons.storage.selfRecharge=b.stored;assert(b.stored<charge*.6,'the sponge cannot refill indefinitely from its own release');
}
{
 const w=TOOL_TRIALS[3].create();w.drop('bomb',0,0);steps(w,300);report.comparisons.timing.automaticCaptures=w.stats.captured;report.comparisons.timing.automaticLost=w.stats.lost;assert(w.stats.lost>0&&w.stats.captured<2,'manual timing must change the outcome');
}
for(const index of [4,5]){const w=TOOL_TRIALS[index].create(),b=w.bodies.find(b=>b.kind===TOOL_TRIALS[index].kind);w.aim(b.id,index===4?-2:-2.5,-3);steps(w,330);assert(!TOOL_TRIALS[index].done(w),'wrong directions must not be auto-corrected');report.comparisons[TOOL_TRIALS[index].kind]={wrongDirectionCaptures:w.stats.captured}}
{
 const w=TOOL_TRIALS[6].create();w.tap(0,0);steps(w,200);assert.equal(w.stats.merges,0,'a free outward wave must not duplicate the gatherer');report.comparisons.convergence.freeWaveMerges=w.stats.merges;
}
fs.writeFileSync('docs/tool-mechanics-verification.json',JSON.stringify(report,null,2)+'\n');console.log('PASS: counterexamples distinguish the tools; actions replay without frame dependence.');
