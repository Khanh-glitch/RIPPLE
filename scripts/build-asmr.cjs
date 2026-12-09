
/* Offline authoring. Usage: node scripts/build-asmr.cjs path/to/verified/raw */
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const raw=process.argv[2]&&path.resolve(process.argv[2]),SR=32000;
if(!raw)throw Error('Pass the directory of verified CC0 recordings');
const exe=process.env.FFMPEG||'ffmpeg',bank=new Map();
function source(id){
 if(!bank.has(id)){
  const b=cp.execFileSync(exe,['-v','error','-i',path.join(raw,id+'.mp3'),'-ac','1','-ar',String(SR),'-f','f32le','pipe:1'],{maxBuffer:24*1024*1024});
  const a=new Float32Array(b.length/4);for(let i=0;i<a.length;i++)a[i]=b.readFloatLE(i*4);bank.set(id,a);
 }
 return bank.get(id);
}
function filter(a,hz,hp){
 const w=2*Math.PI*hz/SR,c=Math.cos(w),alpha=Math.sin(w)*Math.SQRT1_2,d=1+alpha,k=hp?(1+c)/2:(1-c)/2;
 const b0=k/d,b1=(hp?-2:2)*b0,a1=-2*c/d,a2=(1-alpha)/d;
 let x1=0,x2=0,y1=0,y2=0;
 for(let i=0;i<a.length;i++){const x=a[i],y=b0*x+b1*x1+b0*x2-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;a[i]=y;}
 return a;
}
// source, offset, output length, resample factor, highpass, lowpass, relative peak, layer delay, stereo pan, fade tail.
function layer([id,start,sec,rate=1,hp=75,lp=7800,gain=1,when=0,pan=0,tail=.07]){
 const s=source(id),n=Math.round(sec*SR),at=Math.round(start*SR),a=new Float32Array(n);
 if(at+n*rate+1>s.length)throw Error('Sample outside verified recording '+id+' '+start+' '+sec);
 for(let i=0;i<n;i++){const j=at+i*rate,k=Math.floor(j);a[i]=s[k]+(s[k+1]-s[k])*(j-k);}
 filter(a,hp,true);filter(a,lp,false);let pk=0;
 for(let i=0;i<a.length;i++){const e=Math.min(1,i/(.006*SR),(a.length-1-i)/(tail*SR));a[i]*=.5-.5*Math.cos(Math.PI*e);pk=Math.max(pk,Math.abs(a[i]));}
 if(pk<.00005)throw Error('Silence in '+id+' '+start);
 return {a,scale:gain/pk,when:Math.round(when*SR),pan};
}
const F={
 ui0:[.33,['ui',.013,.19,1.12,155,5150,1,0,-.08,.04]],
 ui1:[.31,['ui',.017,.17,.88,185,4450,.74,0,.07,.04],['wood',1.518,.13,1.07,95,2600,.27,.009,-.12,.07]],
 tap0:[.47,['drop2',.075,.29,.94,94,6700,1,0,-.02,.06],['drop',.030,.46,.96,84,5500,.41,.015,.1,.14]],
 tap1:[.46,['drop',.034,.53,1.11,87,6500,1,0,-.10,.15],['drop2',.076,.25,1.02,165,6750,.23,.043,.16,.065]],
 tap2:[.45,['dip',.447,.30,.98,120,5500,1,0,.04,.088],['drop2',.081,.26,.87,140,5900,.37,.008,-.08,.063]],
 badtap:[.27,['wood',.305,.22,.8,85,1850,.85,0,.03,.11],['rubber',.093,.20,.85,80,1850,.32,.013,-.03,.08]],
 splash:[.49,['splash',.025,.70,1.06,86,7300,1,0,.08,.19],['drop',.038,.50,.91,140,6200,.30,.034,-.13,.15]],
 hit0:[.37,['clack',0,.20,.82,93,3550,1,0,-.04,.06],['drop2',.081,.19,1,175,4850,.20,.018,.12,.045]],
 hit1:[.38,['wood',4.408,.19,.85,74,2950,1,0,.05,.08],['rubber',.091,.20,.93,100,2970,.24,.011,-.12,.08]],
 hit2:[.38,['rubber',3.725,.27,.91,95,3400,1,0,-.06,.08],['clack',0,.16,1.04,105,3750,.32,.007,.09,.07]],
 merge:[.53,['drop',.035,.62,.91,92,6300,.89,0,-.05,.16],['glass',0,.68,.69,195,5800,.46,.068,-.15,.20],['crystal',5.42,.74,.83,260,6500,.58,.13,.15,.17]],
 swap:[.44,['drop2',.077,.22,1.15,130,6600,.78,0,-.27,.06],['drop2',.077,.26,.78,92,5950,.96,.10,.27,.08],['glass',0,.38,1.06,250,5700,.16,.04,.02,.12]],
 capture:[.56,['bubble',.222,.71,.91,82,5750,1,0,.01,.16],['dip',.45,.28,.81,85,4350,.36,.013,-.14,.10],['crystal',14.136,.70,.91,260,6400,.49,.123,.09,.16]],
 captureChain:[.26,['crystal',6.373,.56,.94,320,7500,.92,0,.17,.16],['drop2',.08,.24,1.26,190,6900,.28,.042,-.15,.08]],
 lost:[.37,['bubble',9.235,.74,.66,61,2670,.88,0,.03,.20],['dip',.45,.34,.67,58,2350,.30,.05,-.06,.12]],
 drop:[.18,['rubber',.088,.14,1.05,113,2350,.86,0,.03,.04],['ui',.017,.14,.79,170,2950,.28,.004,-.04,.06]],
 pebble:[.49,['drop',.029,.60,1.16,106,7600,.86,0,-.08,.15],['clack',0,.16,1.15,165,4700,.67,.004,.12,.05]],
 duck:[.51,['dip',.449,.40,1.04,106,6800,1,0,-.06,.13],['rubber',.093,.27,.81,105,4400,.41,.016,.10,.10],['squeak',.418,.25,.73,370,3700,.23,.042,.08,.063]],
 sponge:[.42,['sponge',1.45,.69,.81,86,3950,1,0,-.10,.17],['bubble',9.24,.52,.86,80,4080,.33,.02,.11,.16]],
 bomb:[.43,['dip',5.243,.61,.72,63,4500,.89,0,-.06,.16],['bubble',5.658,.49,.85,115,4900,.50,.09,.08,.14],['rubber',3.725,.22,.78,100,3050,.24,.007,.01,.08]],
 fish:[.49,['dip',6.209,.61,1.05,108,7100,.83,0,-.15,.17],['bubble',12.600,.51,1.15,146,6700,.61,.08,.15,.14]],
 frog:[.48,['splash',.028,.49,1.18,98,6900,.91,0,-.09,.15],['rubber',1.48,.30,.94,91,4050,.37,.03,.10,.08]],
 bowling:[.57,['splash2',.018,1.33,.71,37,4250,1,0,-.06,.32],['wood',6.57,.41,.58,43,2200,.68,.008,.04,.17],['pour',2.463,.83,.70,75,4500,.34,.13,.17,.21]],
 explode:[.59,['splash2',.021,1.52,.65,33,3450,1,0,.02,.40],['splash',.037,.80,.82,75,4750,.43,.09,-.20,.23],['bubble',2.480,1.16,.88,82,4800,.42,.20,.21,.26],['wood',11.93,.37,.58,46,1890,.69,.021,.01,.15]],
 hop:[.37,['rubber',1.483,.30,1.05,95,3590,.83,0,-.10,.09],['drop2',.075,.28,1.19,125,5950,.72,.047,.09,.08]],
 bonk:[.38,['wood',5.498,.24,.74,73,2590,.92,0,.02,.09],['clack',0,.14,1.04,100,3150,.32,.01,-.07,.048]],
 star:[.44,['crystal',8.686,1.0,.92,194,7210,1,0,-.08,.22],['drop2',.08,.26,1.19,152,6450,.25,.11,.10,.08]],
 win:[.49,['crystal',5.42,.69,.87,210,5880,.68,0,-.15,.18],['crystal',6.37,.66,1.02,260,6590,.72,.14,.14,.18],['crystal',8.69,1,.99,260,7150,.73,.28,.09,.24],['glass',0,.91,.83,150,6000,.42,.30,-.04,.24],['drop2',.077,.31,1.08,123,6800,.31,.02,.08,.08]],
 fail:[.36,['glass',0,.80,.53,81,2550,.71,0,-.09,.25],['bubble',9.24,.73,.73,64,2490,.65,.085,.12,.20],['drop2',.080,.34,.56,70,2640,.37,.21,.04,.11]],
 tick:[.30,['drop2',.081,.145,1.16,240,5100,.72,0,0,.04],['wood',1.520,.11,1.06,170,3850,.48,.011,-.04,.036]],
};
function mix([peak,...layers]){
 const L=layers.map(layer),n=Math.max(...L.map(x=>x.a.length+x.when)),data=new Float32Array(n*2);
 for(const v of L){
  const l=Math.sqrt((1-v.pan)*.5)*v.scale,r=Math.sqrt((1+v.pan)*.5)*v.scale;
  for(let i=0;i<v.a.length;i++){let j=(v.when+i)*2;data[j]+=v.a[i]*l;data[j+1]+=v.a[i]*r;}
 }
 let pk=0;for(const x of data)pk=Math.max(pk,Math.abs(x));
 for(let i=0;i<data.length;i++)data[i]*=peak/pk;return data;
}
function pcm(a){const b=Buffer.allocUnsafe(a.length*4);for(let i=0;i<a.length;i++)b.writeFloatLE(a[i],i*4);return b}
function encode(a,kbps){
 return cp.execFileSync(exe,['-v','error','-f','f32le','-ar',String(SR),'-ac','2','-i','pipe:0','-codec:a','libmp3lame','-b:a',kbps+'k','-write_xing','0','-id3v2_version','0','-f','mp3','pipe:1'],{input:pcm(a),maxBuffer:8*1024*1024}).toString('base64');
}
const sounds=Object.fromEntries(Object.entries(F).map(([k,v])=>[k,encode(mix(v),64)]));
const src=source('lake'),len=14*SR,xfade=Math.round(1.4*SR),bed=new Float32Array(len*2);
const start=Math.round(8.4*SR),shift=Math.round(.075*SR);
const mono=[0,shift].map(offset=>{
 const a=src.slice(start+offset,start+offset+len+xfade);
 if(a.length!==len+xfade)throw Error('Water recording is incomplete');
 return filter(filter(a,112,true),3900,false);
});
let amp=0;
for(let i=0;i<len;i++){
 const t=i/xfade;
 const read=a=>t<1?(a[len+i]*Math.cos(t*Math.PI/2)+a[i]*Math.sin(t*Math.PI/2)):a[i];
 for(let c=0;c<2;c++){const x=read(mono[c])*.72+read(mono[1-c])*.28;bed[i*2+c]=x;amp=Math.max(amp,Math.abs(x))}
}
for(let i=0;i<bed.length;i++)bed[i]*=.50/amp;
sounds.waterbed=encode(bed,80);
const manifest=Object.entries(sounds).map(([name,s])=>'  '+name+': "'+s+'"').join(',\n');
fs.writeFileSync(path.join(__dirname,'../src/game/asmr-bank.ts'),'/* Authored ASMR from recorded CC0 sources; rebuild via scripts/build-asmr.cjs. */\nexport const ASMR_BANK: Readonly<Record<string, string>> = {\n'+manifest+'\n};\n');
console.log('Built',Object.keys(sounds).length,'recorded assets',Math.round(manifest.length/1024)+' KiB encoded');
if(process.env.RIPPLE_CUE_DEMO){
 const keys=['tap0','tap1','tap2','pebble','duck','sponge','bomb','fish','frog','bowling','hit0','hit1','merge','capture','captureChain','explode','win','fail'];
 const m=new Float32Array(Math.round(SR*2*(keys.length*.83+1.6)));
 keys.forEach((k,i)=>{const p=mix(F[k]),at=Math.round(i*SR*2*.83);for(let j=0;j<p.length;j++)m[at+j]+=p[j]*.75});
 cp.execFileSync(exe,['-v','error','-y','-f','f32le','-ar',String(SR),'-ac','2','-i','pipe:0','-c:a','libmp3lame','-b:a','128k',process.env.RIPPLE_CUE_DEMO],{input:pcm(m)});
}
