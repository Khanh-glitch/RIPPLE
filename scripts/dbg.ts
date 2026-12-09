import { World } from "../src/game/world";
const lv:any = { id:"t", name:{en:"",vi:""}, zone:[{t:"c",x:0,z:0,a:6,b:6,r:0}], balls:[{x:0,z:0,c:0,t:1}], holes:[], time:90, budget:20, objects:["bomb","duck"], minScore:1, stars:[[],[],[]], hints:[] };
const w = new World(lv); w.drop("bomb",0,4);
for (let i=0;i<150;i++){ w.step(); if(i%15==0){ const b=w.bodies.find(x=>x.kind==="bomb"); const q=w.bodies[0]; console.log(i, b?`bomb z=${b.z.toFixed(2)} v=${b.vz.toFixed(2)}`:"-", `ball z=${q.z.toFixed(2)} v=${q.vz.toFixed(2)}`);} }
const w2 = new World(lv); w2.drop("duck",0,4); for (let i=0;i<300;i++) w2.step(); console.log("duck",w2.bodies.find(x=>x.kind==="duck")!.z, "ball", w2.bodies[0].z);
