import { World, TUNE } from "../src/game/world";
import type { LevelDef } from "../src/game/defs";
const lv = (t:number): LevelDef => ({ id:"t", name:{en:"",vi:""}, zone:[{t:"c",x:0,z:0,a:6,b:6,r:0}], balls:[{x:0,z:0,c:0,t}], holes:[], time:90, budget:20, objects:["pebble","bowling","bomb","duck","sponge","fish","frog"], minScore:1, stars:[[],[],[]], hints:[] });
if (process.argv[2]) TUNE.G=+process.argv[2]; if (process.argv[3]) TUNE.GD=+process.argv[3];
for (const t of [1,2,3,4]) { let s=`tier ${t}:`; for (const d of [0.8,1.5,2.5,4,6]) {
  const w = new World(lv(t)); w.tap(0,d);
  for (let i=0;i<300;i++) w.step();
  const b=w.bodies[0]; s+=`  d${d}: ${(-b.z).toFixed(2)}`; } console.log(s); }
for (const k of ["pebble","bowling","bomb","fish","frog"] as const) { let s=k+":"; for (const d of [1.2,2.5,4]) {
  const w = new World(lv(1)); w.drop(k,0,d);
  for (let i=0;i<360;i++) w.step();
  const b=w.bodies.find(x=>x.kind==="ball")||{z:99,x:99}; s+=`  d${d}: z=${b.z.toFixed(2)} x=${b.x.toFixed(2)}`;} console.log(s); }
