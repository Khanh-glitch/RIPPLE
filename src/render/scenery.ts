// Variant (1)'s stone/botanical meshes, driven by the integrated live scenery
// and physics state. Reeds/cattails remain in Nature's shared 3D foliage batch.
import type { World } from "../engine/world";
import type { Nature } from "./nature";
import type { FloraPass } from "./flora";

const leaf = [[.62,.81,.35],[.9,.78,.3],[.92,.6,.24],[.5,.72,.31],[.78,.85,.42]];
const petal = [[1,.88,.92],[1,.97,.98],[1,.8,.88]];
const rand = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function emitScenery(pass: FloraPass, nature: Nature, world: World, now: number,
  view: { cx: number; cz: number; hx: number; hz: number }) {
  const visible = (x: number, z: number, margin = 2) => Math.abs(x-view.cx) < view.hx+margin && Math.abs(z-view.cz) < view.hz+margin;
  const surface = (x: number, z: number) => world.water.surface(x,z);
  for (const rock of nature.rocks) {
    if (!visible(rock.x,rock.z,rock.r+2)) continue;
    pass.put(`${rock.kind}:${rock.seed}`,rock.x,rock.z,rock.seed*1.7,rock.r*1.04,
      {y:rock.kind === "isle" ? -.06*rock.r : -.2*rock.r,ph:rock.seed});
    for(let k=0;k<3;k++) {
      const a=rand(rock.seed*7+k)*6.28,d=rock.r*(1.05+.2*rand(rock.seed+k*3)),s=rock.r*(.16+.12*rand(rock.seed*5+k));
      pass.put(`rock:${rock.seed+1+k}`,rock.x+Math.cos(a)*d,rock.z+Math.sin(a)*d,a,s,{y:-.45*s});
    }
  }
  for(const pad of nature.pads) {
    if(!visible(pad.hx,pad.hz,pad.r+1)) continue;
    const s=surface(pad.hx,pad.hz),scale=pad.r*1.25,v=rand(pad.ph*5);
    pass.put("pad",pad.hx,pad.hz,pad.rot,scale,{y:s.h*1.1+.015,tx:s.gx,tz:s.gz,
      r:.88+.2*v,g:.92+.14*rand(pad.ph*3),b:.9+.2*rand(pad.ph*9),wet:.15});
    if(pad.flower) {
      const k=rand(pad.ph*11);
      pass.put("lotus",pad.hx+Math.cos(pad.rot+1.2)*scale*.22,pad.hz+Math.sin(pad.rot+1.2)*scale*.22,pad.ph*2,scale*(.5+.1*k),
        {y:s.h*1.1+.03,tx:s.gx,tz:s.gz,r:1,g:.92+.08*k,b:.95+.05*k,ph:pad.ph});
    }
  }
  for(const log of world.logs) {
    if(!visible(log.x,log.z,log.len+1)) continue;
    const s=surface(log.x,log.z);
    const scale=log.r/.2;
    pass.put("log",log.x,log.z,Math.PI/2-log.angle,scale,
      {len:log.len/scale,y:s.h*1.12+.03,tx:s.gx,tz:s.gz,wet:1,roll:Math.sin(now*1.3+log.seed)*.04});
  }
  for(const d of nature.drifters) {
    if(d.kind === 2 || !visible(d.x,d.z)) continue;
    const airborne=!d.landed,s=airborne?{h:0,gx:0,gz:0}:surface(d.x,d.z);
    const color=d.kind === 0?leaf[d.hue%leaf.length]:petal[d.hue%petal.length];
    pass.put(d.kind === 0?"leaf":"petal",d.x,d.z,d.spin,d.size*2.5,
      {y:airborne?d.y:s.h*1.1+.012,roll:airborne?Math.sin(d.flip):0,pitch:airborne?Math.cos(d.flip*.8)*.8:0,
        tx:airborne?0:s.gx,tz:airborne?0:s.gz,r:color[0],g:color[1],b:color[2],wet:airborne?0:.5,ph:d.ph,fl:.5,
        opacity:Math.min(1,d.age*1.6)*(d.landed?Math.min(1,(26-d.age)/3):1)});
  }
}
