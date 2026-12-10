import { createRequire } from "node:module";
import { Matrix3, Vector3 } from "three";
import { deflateSync } from "node:zlib";
import { createObjectModel } from "../src/render/models.ts";
import { OBJ_ORDER } from "../src/game/defs.ts";

const W = 80, H = 80, STRIDE = 18;
const motion = createRequire(import.meta.url)("../offline/creature-motion.js");
const max = (x: number) => Math.max(0, Math.min(1, x));
function crc32(input: Buffer) {
  let crc = ~0;
  for (let i = 0; i < input.length; i++) {
    crc ^= input[i];
    for (let bit=0; bit<8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (~crc) >>> 0;
}
function chunk(name: string, bytes: Buffer) {
  const payload = Buffer.concat([Buffer.from(name, "ascii"), bytes]);
  const b = Buffer.alloc(4); b.writeUInt32BE(bytes.length);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc32(payload));
  return Buffer.concat([b, payload, c]);
}
function png(pixels: Uint8Array, width=W, height=H) {
  const hdr = Buffer.alloc(13); hdr.writeUInt32BE(width); hdr.writeUInt32BE(height, 4); hdr[8] = 8; hdr[9] = 6;
  const pixelsWithFilter = Buffer.alloc((width*4 + 1) * height);
  for (let y = 0; y < height; y++) pixelsWithFilter.set(pixels.subarray(y*width*4,(y+1)*width*4), y*(width*4+1)+1);
  return "data:image/png;base64," + Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]), chunk("IHDR",hdr),
    chunk("IDAT",deflateSync(pixelsWithFilter)), chunk("IEND",Buffer.alloc(0)),
  ]).toString("base64");
}
function rasterize(vertices: number[][], indices: number[], angled: boolean) {
  const yaw = angled ? -0.72 : 0, elevation = angled ? .53 : Math.PI / 2;
  const c = Math.cos(yaw), s = Math.sin(yaw), e = Math.cos(elevation), f = Math.sin(elevation);
  const verts: number[][] = [], depth = new Float32Array(W*H).fill(-Infinity), rgba = new Uint8Array(W*H*4);
  for (const [x,y,z,nx,ny,nz,r,g,b] of vertices) {
    const xx=x*c-z*s, zz=x*s+z*c;
    const yf = angled ? y-.55 : y;
    const light = .45 + .55*Math.max(0,-.46*nx + .86*ny - .38*nz);
    verts.push([W/2+xx*W*.33, H/2+(zz*f-yf*e)*H*.33, yf*f+zz*e,
      Math.min(255,r*light+18), Math.min(255,g*light+20), Math.min(255,b*light+24)]);
  }
  for(let i=0; i<indices.length; i+=3) {
    const a=verts[indices[i]], b=verts[indices[i+1]], c=verts[indices[i+2]];
    const den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
    if (Math.abs(den)<.00001) continue;
    const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))), x1=Math.min(W-1,Math.ceil(Math.max(a[0],b[0],c[0])));
    const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))), y1=Math.min(H-1,Math.ceil(Math.max(a[1],b[1],c[1])));
    for(let y=y0; y<=y1; y++) for(let x=x0; x<=x1; x++) {
      const u=((b[1]-c[1])*(x+.5-c[0])+(c[0]-b[0])*(y+.5-c[1]))/den;
      const v=((c[1]-a[1])*(x+.5-c[0])+(a[0]-c[0])*(y+.5-c[1]))/den, w=1-u-v;
      if(Math.min(u,v,w)<0)continue;
      const z=u*a[2]+v*b[2]+w*c[2], k=y*W+x; if(z<=depth[k])continue; depth[k]=z;
      for(let j=0;j<3;j++)rgba[k*4+j]=u*a[3+j]+v*b[3+j]+w*c[3+j];
      rgba[k*4+3]=255;
    }
  }
  return rgba;
}

function render(vertices:number[][],indices:number[],angled:boolean){return png(rasterize(vertices,indices,angled))}

const out: Record<string, unknown> = {};
for(const kind of OBJ_ORDER) {
  const model = createObjectModel(kind); model.updateMatrixWorld(true);
  const vertices: number[][] = [], ids: number[] = [];
  const bones: {id:number;role:string;pivot:number[];parent?:string}[] = [], boneIds = new Map<string,number>();
  const p = new Vector3(), n = new Vector3(), nm = new Matrix3();
  let maxR=0;
  model.traverse(object => {
    const mesh = object as import("three").Mesh<import("three").BufferGeometry, import("three").MeshPhysicalMaterial>;
    if (!mesh.isMesh || !mesh.material?.color) return;
    let owner: import("three").Object3D | null = mesh;
    while(owner && !owner.userData.motion) owner=owner.parent;
    const joint=owner?.userData.motion;let bone=0;
    if(joint){if(!boneIds.has(joint.role)){boneIds.set(joint.role,bones.length+1);bones.push({id:bones.length+1,...joint})}bone=boneIds.get(joint.role)!}
    const geo=mesh.geometry,p0=geo.getAttribute("position"),n0=geo.getAttribute("normal"),c0=geo.getAttribute("color");
    const mat=mesh.material, index=geo.index, start=vertices.length;
    nm.getNormalMatrix(mesh.matrixWorld);
    for(let i=0;i<p0.count;i++){
      p.fromBufferAttribute(p0,i).applyMatrix4(mesh.matrixWorld);
      n.fromBufferAttribute(n0,i).applyMatrix3(nm).normalize();
      maxR=Math.max(maxR,Math.hypot(p.x,p.z));
      const linearToByte=(v:number)=>Math.round(255*Math.pow(max(v),1/2.2));
      vertices.push([p.x,p.y,p.z,n.x,n.y,n.z,
        linearToByte(mat.color.r*(c0 ? c0.getX(i):1)),
        linearToByte(mat.color.g*(c0 ? c0.getY(i):1)),
        linearToByte(mat.color.b*(c0 ? c0.getZ(i):1)),
        Math.round(255*(1-mat.roughness)),bone]);
    }
    for(let i=0;i<(index?.count ?? p0.count);i++)ids.push(start+(index?index.getX(i):i));
  });
  const bytes = new Map<string,number>(), packed: number[][] = [], parts: number[] = [];
  for(const id of ids){
    const v = vertices[id], ints=[
      ...v.slice(0,3).map(x=>Math.round((x/maxR)*16000)),
      ...v.slice(3,6).map(x=>Math.round(x*32767)),
      ...v.slice(6,11),
    ];
    const k = ints.join(","); let ix = bytes.get(k);
    if(ix===undefined){ix=packed.length;bytes.set(k,ix);packed.push(ints);}
    parts.push(ix);
  }
  const blob = Buffer.alloc(STRIDE*packed.length);
  const long=packed.length>=65536, ib=Buffer.alloc(parts.length*(long?4:2));
  packed.forEach((v,i)=>{const o=i*STRIDE;for(let j=0;j<6;j++)blob.writeInt16LE(Math.max(-32767,Math.min(32767,v[j])),o+j*2);for(let j=0;j<4;j++)blob.writeUInt8(v[6+j],o+12+j);blob.writeUInt8(v[10]||0,o+16);});
  parts.forEach((v,i)=>{if(long)ib.writeUInt32LE(v,i*4);else ib.writeUInt16LE(v,i*2);});
  const plain = packed.map(v=>[...v.slice(0,3).map(x=>x/16000),...v.slice(3,6).map(x=>x/32767),...v.slice(6,11)]);
  const rig=bones.map(b=>({...b,pivot:b.pivot.map(v=>v/maxR),parent:b.parent?(boneIds.get(b.parent)||0):0}));
  const frames: Record<string,Uint8Array[]> = {};
  const bake=(state:any)=>{const joints=motion.matrices(state,rig);const posed=plain.map(v=>{
    const m=joints[v[10]]||joints[0],p=motion.transform(v,m),n=motion.transform([...v.slice(3,6),0],m).map((x:number,i:number)=>x-m[12+i]);
    return [...p,...n,...v.slice(6,10)];
  });return rasterize(posed,parts,false)};
  if(kind==='fish')for(let effort=0;effort<=4;effort++)frames['swim'+effort]=Array.from({length:16},(_,i)=>bake(motion.fishFrame(i/16*Math.PI*2,effort/4)));
  if(kind==='frog')for(const [name,count] of [['crouch',8],['flight',16],['land',6]] as const)frames[name]=Array.from({length:count},(_,i)=>bake(motion.frogFrame(name,i/(count-1))));
  let atlas:unknown;
  const total=Object.values(frames).reduce((n,v)=>n+v.length,0);
  if(total){const columns=16,padding=1,cell=W+padding*2,width=columns*cell,height=Math.ceil(total/columns)*cell,pixels=new Uint8Array(width*height*4),stages:Record<string,number[]>={};let id=0;
    for(const [stage,list] of Object.entries(frames)){stages[stage]=[];for(const frame of list){const x=(id%columns)*cell+padding,y=Math.floor(id/columns)*cell+padding;for(let row=0;row<H;row++)pixels.set(frame.subarray(row*W*4,(row+1)*W*4),((y+row)*width+x)*4);stages[stage].push(id++)}}
    atlas={src:png(pixels,width,height),columns,padding,cell,frameWidth:W,frameHeight:H,stages};
  }
  out[kind]={ data:blob.toString("base64"), indices:ib.toString("base64"), count:parts.length, long, stride:STRIDE, rig, atlas, top:render(plain,parts,false), thumb:render(plain,parts,true) };
}
process.stdout.write(JSON.stringify(out));

