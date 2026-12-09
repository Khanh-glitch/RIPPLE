// Procedural WebAudio sound design — zero audio files, works fully offline.
// Signature: soft water "bloops" + rubber thuds + glassy pentatonic chimes that rise with tier and combo.
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const hz = (base: number, semis: number) => base * Math.pow(2, semis / 12);

class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode; sfx!: GainNode; music!: GainNode;
  noise!: AudioBuffer;
  sfxVol = 0.8; musicVol = 0.5;
  private ambient = false;
  private nextNote = 0;

  init() {
    if (this.ctx) { if (this.ctx.state === "suspended") void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = this.sfxVol; this.sfx.connect(this.master);
    this.music = c.createGain(); this.music.gain.value = this.musicVol * 0.5; this.music.connect(this.master);
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.5 + last * 6; }
    this.startAmbient();
  }
  setVolumes(s: number, m: number) {
    this.sfxVol = s; this.musicVol = m;
    if (this.ctx) { this.sfx.gain.value = s; this.music.gain.value = m * 0.5; }
  }

  private osc(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0, dest?: AudioNode) {
    const c = this.ctx!, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest ?? this.sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  private nz(dur: number, vol: number, f0: number, f1: number, q = 1, type: BiquadFilterType = "bandpass", delay = 0) {
    const c = this.ctx!, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  play(name: string, p: { tier?: number; combo?: number; v?: number; kind?: string } = {}) {
    if (!this.ctx || this.sfxVol <= 0) return;
    const jitter = 1 + (Math.random() - 0.5) * 0.06;
    switch (name) {
      case "ui": this.osc("sine", 700 * jitter, 520, 0.07, 0.18); break;
      case "tap": this.osc("sine", 560 * jitter, 170, 0.2, 0.42); this.nz(0.12, 0.1, 2400, 900, 0.8); break;
      case "badtap": this.osc("sine", 180, 120, 0.12, 0.18); break;
      case "splash": this.nz(0.28, 0.22, 3200, 700, 0.9); break;
      case "hit": { const v = Math.min(1, (p.v ?? 1) / 4); this.osc("sine", 190 * jitter, 70, 0.14, 0.25 + 0.3 * v); this.nz(0.06, 0.05 * v, 1800, 600, 1); break; }
      case "merge": {
        const n = PENTA[Math.min(PENTA.length - 1, (p.tier ?? 2) * 1)], f = hz(330, n);
        this.osc("triangle", f, f, 0.5, 0.32); this.osc("sine", f * 2, f * 2, 0.45, 0.16, 0.0); this.osc("sine", f * 1.5, f * 1.5, 0.5, 0.2, 0.07);
        this.osc("sine", 300, 900, 0.12, 0.2); this.nz(0.2, 0.1, 2000, 4500, 1.2); break;
      }
      case "swap": this.osc("sine", 330, 660, 0.13, 0.28); this.osc("sine", 660, 330, 0.16, 0.24, 0.1); this.osc("triangle", 495, 495, 0.2, 0.14, 0.05); break;
      case "capture": {
        const cb = Math.max(1, p.combo ?? 1), f = hz(392, PENTA[Math.min(PENTA.length - 1, cb - 1 + (p.tier ?? 1) - 1)]);
        this.osc("sine", 300, 80, 0.3, 0.45); this.nz(0.3, 0.2, 1800, 300, 0.8, "lowpass");
        this.osc("triangle", f, f, 0.55, 0.3, 0.12); this.osc("sine", f * 2, f * 2, 0.5, 0.15, 0.14); this.osc("sine", f * 3, f * 3, 0.3, 0.06, 0.16); break;
      }
      case "lost": this.osc("sine", 240, 50, 0.45, 0.38); this.nz(0.35, 0.16, 1200, 200, 0.7, "lowpass"); this.osc("triangle", 160, 110, 0.4, 0.14, 0.12); break;
      case "drop": this.osc("sine", 900 * jitter, 300, 0.12, 0.06); break;
      case "land": {
        const k = p.kind;
        if (k === "bowling") { this.osc("sine", 120, 35, 0.6, 0.7); this.nz(0.7, 0.4, 1500, 120, 0.6, "lowpass"); }
        else if (k === "pebble") { this.osc("sine", 700 * jitter, 240, 0.12, 0.35); this.nz(0.14, 0.18, 3500, 1200, 1); }
        else if (k === "duck") { this.osc("square", 900, 1500, 0.09, 0.07); this.osc("square", 1500, 1100, 0.1, 0.07, 0.1); this.nz(0.2, 0.15, 2500, 800, 1); }
        else if (k === "sponge") { this.nz(0.3, 0.2, 900, 300, 0.5, "lowpass"); }
        else if (k === "bomb") { this.osc("sine", 500, 250, 0.1, 0.25); this.nz(0.5, 0.06, 5000, 7000, 3, "highpass"); }
        else if (k === "fish") { this.nz(0.2, 0.2, 2000, 700, 1); for (let i = 0; i < 3; i++) this.osc("sine", 600 + i * 220, 900 + i * 300, 0.07, 0.12, 0.05 + i * 0.07); }
        else this.nz(0.25, 0.25, 3000, 800, 0.9);
        break;
      }
      case "explode": this.osc("sine", 140, 28, 0.7, 0.75); this.nz(0.8, 0.5, 4000, 150, 0.6, "lowpass"); this.nz(0.3, 0.2, 5000, 1500, 1); break;
      case "hop": this.osc("square", 140, 110, 0.07, 0.09); this.osc("square", 190, 150, 0.08, 0.09, 0.08); this.nz(0.14, 0.12, 2500, 900, 1); break;
      case "bonk": this.osc("sine", 260, 90, 0.1, 0.22); break;
      case "star": { const f = hz(440, PENTA[(p.v ?? 0) * 2]); this.osc("triangle", f, f, 0.6, 0.35); this.osc("sine", f * 2, f * 2, 0.6, 0.18); this.nz(0.25, 0.1, 3000, 6000, 1.5); break; }
      case "win": [0, 4, 7, 12].forEach((s, i) => this.osc("triangle", hz(392, s), hz(392, s), 0.7, 0.28, i * 0.11)); break;
      case "fail": [0, -3, -7].forEach((s, i) => this.osc("sine", hz(330, s), hz(330, s) * 0.97, 0.55, 0.28, i * 0.16)); break;
      case "tick": this.osc("sine", 1200, 1000, 0.04, 0.12); break;
    }
  }

  private startAmbient() {
    const c = this.ctx!;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 420; f.Q.value = 0.4;
    const g = c.createGain(); g.gain.value = 0.22;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.11; lg.gain.value = 0.09;
    lfo.connect(lg); lg.connect(g.gain); lfo.start();
    s.connect(f); f.connect(g); g.connect(this.music); s.start();
    this.ambient = true; this.nextNote = c.currentTime + 1;
    window.setInterval(() => this.musicTick(), 400);
  }
  private musicTick() {
    const c = this.ctx; if (!c || !this.ambient || this.musicVol <= 0) return;
    if (c.currentTime < this.nextNote) return;
    // sparse pentatonic drops, like droplets in a quiet pond
    const n = PENTA[(Math.random() * 7) | 0], f = hz(261.6, n + (Math.random() < 0.3 ? 12 : 0));
    const t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain(); o.type = "sine"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 2.3);
    this.nextNote = t + 1.2 + Math.random() * 2.6;
  }
}
export const audio = new AudioEngine();
