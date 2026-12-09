// Recorded, offline ASMR. See docs/sfx-asmr.md for CC0 provenance.
// The original pentatonic music and slider contract are unchanged.
import { ASMR_BANK } from './asmr-bank';
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const hz = (base: number, semis: number) => base * Math.pow(2, semis / 12);
const landings = new Set(['pebble','duck','sponge','bomb','fish','frog','bowling']);
const cooldown: Record<string,number> = {ui:.027,tap:.028,hit:.042,bonk:.045,hop:.05,drop:.026,splash:.043};
type Cue = {tier?: number; combo?: number; v?: number; kind?: string};
type Voice = {node: AudioBufferSourceNode; gain: GainNode; end: number; priority: number};

class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode; sfx!: GainNode; music!: GainNode;
  sfxVol = 0.8; musicVol = 0.5;
  ready: Promise<void> = Promise.resolve();
  private ambient = false;
  private nextNote = 0;
  private buffers = new Map<string,AudioBuffer>();
  private played = new Map<string,number>();
  private variants = new Map<string,number>();
  private voices: Voice[] = [];
  private pending: {name:string;cue:Cue;at:number}[] = [];
  private loading = true;
  private water?: AudioBufferSourceNode;

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume().catch(()=>{}); return; }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = this.sfxVol;
    const limit=c.createDynamicsCompressor();
    limit.threshold.value=-12;limit.knee.value=5;limit.ratio.value=4;
    limit.attack.value=.004;limit.release.value=.13;
    this.sfx.connect(limit);limit.connect(this.master);
    this.music = c.createGain(); this.music.gain.value = this.musicVol * 0.5; this.music.connect(this.master);
    this.ambient = true; this.nextNote = c.currentTime + 1;
    window.setInterval(() => this.musicTick(), 400);
    this.ready = this.loadSamples(c);
  }
  setVolumes(s: number, m: number) {
    this.sfxVol = s; this.musicVol = m;
    if (this.ctx) { this.sfx.gain.value = s; this.music.gain.value = m * 0.5; }
  }
  private async loadSamples(c: AudioContext) {
    const urls=Object.entries(ASMR_BANK);
    await Promise.all(urls.map(async ([k,base64])=>{
      try {
        const b=Uint8Array.from(atob(base64),ch=>ch.charCodeAt(0));
        this.buffers.set(k,await c.decodeAudioData(b.buffer));
        if(k==='waterbed')this.startWater();
      } catch (err) { console.warn('RIPPLE audio: could not decode '+k,err); }
    }));
    this.loading=false;
    for(const e of this.pending.splice(0))
      if(c.currentTime-e.at<.22)this.play(e.name,e.cue);
  }
  private startWater(){
    const c=this.ctx,b=this.buffers.get('waterbed');
    if(!c||!b||this.water)return;
    // Trim MP3 encoder padding and overlap the final 75 ms into the start.
    const sr=b.sampleRate,first=Math.round(.052*sr),last=Math.min(b.length-Math.round(.034*sr),first+14*sr);
    const fade=Math.round(.075*sr),len=last-first-fade;
    const loop=c.createBuffer(b.numberOfChannels,len,sr);
    for(let ch=0;ch<b.numberOfChannels;ch++){
      const s=b.getChannelData(ch),a=loop.getChannelData(ch);
      for(let i=0;i<len;i++){
        if(i<fade){
          const f=.5-.5*Math.cos(Math.PI*i/fade);
          a[i]=s[first+len+i]*(1-f)+s[first+i]*f;
        }else a[i]=s[first+i];
      }
    }
    const n=this.water=c.createBufferSource(),level=c.createGain();
    n.buffer=loop;n.loop=true;level.gain.value=.42;
    n.connect(level);level.connect(this.music);n.start();
  }
  private nextVariant(key:string, count:number) {
    const i=this.variants.get(key)??0;this.variants.set(key,(i+1)%count);return key+i;
  }
  private sample(id:string,level:number,rate:number,priority=1,delay=0) {
    const c=this.ctx,b=this.buffers.get(id);
    if(!c||!b)return;
    const now=c.currentTime,t=now+delay;
    this.voices=this.voices.filter(v=>v.end>now);
    if(this.voices.length>=10){
      const i=this.voices.findIndex(v=>v.priority<priority);
      if(i<0)return;
      const old=this.voices.splice(i,1)[0];
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setTargetAtTime(0,now,.004);
      old.node.stop(now+.016);
    }
    const node=c.createBufferSource(),gain=c.createGain();
    node.buffer=b;node.playbackRate.value=rate;gain.gain.value=level;
    node.connect(gain);gain.connect(this.sfx);node.start(t);
    this.voices.push({node,gain,priority,end:t+b.duration/rate});
    node.onended=()=>{node.disconnect();gain.disconnect();this.voices=this.voices.filter(v=>v.node!==node);};
  }
  play(name: string, p: Cue = {}) {
    const c=this.ctx;
    if(!c||this.sfxVol<=0)return;
    if(this.loading){
      if(this.pending.length<12)this.pending.push({name,cue:p,at:c.currentTime});
      return;
    }
    const at=c.currentTime;
    if((this.played.get(name)??-100)+(cooldown[name]??0)>at)return;
    this.played.set(name,at);
    const jitter=1+(Math.random()-.5)*.044;
    const tier=Math.min(6,Math.max(1,p.tier??1)),combo=Math.min(5,Math.max(1,p.combo??1));
    if(name==='tap')this.sample(this.nextVariant(name,3),1,jitter,2);
    else if(name==='ui')this.sample(this.nextVariant(name,2),.9,jitter);
    else if(name==='hit')this.sample(this.nextVariant(name,3),.47+Math.min(4,Math.max(0,p.v??1))*.115,jitter);
    else if(name==='land')this.sample(p.kind&&landings.has(p.kind)?p.kind:'splash',1,jitter,3);
    else if(name==='capture'){
      this.sample(name,1,.98+(tier-1)*.045,4);
      if(combo>1)this.sample('captureChain',Math.min(1,.57+.1*combo),.91+combo*.07,4,.12);
    }
    else if(name==='merge')this.sample(name,1,.88+tier*.075,4);
    else if(name==='star')this.sample(name,1,.89+Math.min(3,p.v??0)*.09,4);
    else this.sample(name,1,jitter,['explode','win','fail','lost'].includes(name)?4:2);
  }
  private musicTick() {
    const c = this.ctx; if (!c || !this.ambient || this.musicVol <= 0) return;
    if (c.currentTime < this.nextNote) return;
    // Original sparse pentatonic drops.
    const n = PENTA[(Math.random() * 7) | 0], f = hz(261.6, n + (Math.random() < 0.3 ? 12 : 0));
    const t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 2.3);
    this.nextNote = t + 1.2 + Math.random() * 2.6;
  }
}
export const audio = new AudioEngine();
