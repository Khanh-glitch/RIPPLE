// Build a fully self-contained HTML using only Node and TypeScript (local or globally installed).
const fs=require('fs'),path=require('path'),cp=require('child_process');const dir=path.resolve(__dirname,'..');process.chdir(dir);
let ts;try{ts=require('typescript')}catch{const p=cp.execSync('npm root -g',{encoding:'utf8'}).trim();ts=require(path.join(p,'typescript'))}
const data=(file,mime)=>`data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
const art={};for(const k of ['stillwater','stone','duck','sponge','bomb','frog','bowling'])art[k]=data(`src/art/${k}.webp`,'image/webp');const portrait=fs.readFileSync('offline/portrait.css','utf8');
const fredoka='node_modules/@fontsource-variable/fredoka/files/';
const font=(subset,range)=>'@font-face{font-family:"Fredoka Variable";font-weight:300 700;font-display:swap;src:url("'+data(fredoka+'fredoka-'+subset+'-wght-normal.woff2','font/woff2')+'") format("woff2");unicode-range:'+range+'}';
const latin=font('latin','U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD');
const extended=font('latin-ext','U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF');
const css=latin+extended+fs.readFileSync('offline/style.css','utf8')+portrait;
const packed=JSON.parse(cp.execFileSync(process.execPath,['--import','tsx','scripts/pack-native-models.ts'],{encoding:'utf8',maxBuffer:24*1024*1024}));
for(const kind of ['pebble','duck','sponge','bomb','fish','frog','bowling']){
  if(!packed[kind]?.count||!packed[kind].top?.startsWith('data:image/png;base64,')||!packed[kind].thumb?.startsWith('data:image/png;base64,'))throw Error('Missing real model '+kind);
  art[kind==='pebble'?'stone':kind]=packed[kind].thumb;
  delete packed[kind].thumb;
  for(const k of ['data','indices'])packed[kind][k]=require('node:zlib').deflateRawSync(Buffer.from(packed[kind][k],'base64')).toString('base64');
}
const mod={};for(const k of ['defs','levels','tool-trials','water','world','save','asmr-bank','audio'])mod[k]=ts.transpileModule(fs.readFileSync(`src/game/${k}.ts`,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;for(const k of ['renderer','player','toy-view','toy-drag','buoys','duck-motion','bomb-motion','creature-motion','water-motion','tool-signals','tool-effects','guide'])mod[k]=fs.readFileSync(`offline/${k}.js`,'utf8');mod['toy-pack']='module.exports='+JSON.stringify(packed)+';';
mod.fflate=fs.readFileSync(path.resolve(path.dirname(require.resolve('fflate')),'../umd/index.js'),'utf8');
const code=`window.RIPPLE_ASSETS=${JSON.stringify(art)};const __mods={${Object.entries(mod).map(([k,v])=>`${JSON.stringify(k)}:(module,exports,require)=>{\n${v}\n}`).join(',\n')}};const __cache={};function __require(id){id=id.replace(/^\\.\\//,'');if(__cache[id])return __cache[id].exports;const m={exports:{}};__cache[id]=m;if(!__mods[id])throw Error('Missing module: '+id);__mods[id](m,m.exports,__require);return m.exports;}__require('player');`;
const html=`<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no"><meta name="theme-color" content="#082f37"><title>RIPPLE · Stillwater</title><style>${css}</style></head><body><main id="shell"><canvas id="pond" aria-label="Interactive water surface"></canvas><div id="fx"></div><div id="ui"></div></main><script>${code.replace(/<\/script/gi,'<\\/script')}</script></body></html>`;fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html',html.replace(/\r\n/g,'\n'));console.log('Built dist/index.html',html.length,'bytes');
