// Recorded, offline ASMR. See THIRD_PARTY_NOTICES.md for recording credits.
// The original pentatonic music and slider contract are unchanged.
import { ASMR_BANK } from "./asmr-bank";
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const hz = (base: number, semis: number) => base * Math.pow(2, semis / 12);
const landings = new Set([
  "pebble",
  "duck",
  "sponge",
  "bomb",
  "fish",
  "frog",
  "bowling",
]);
const cooldown: Record<string, number> = {
  ui: 0.027,
  tap: 0.028,
  hit: 0.042,
  bonk: 0.045,
  hop: 0.05,
  drop: 0.026,
  splash: 0.043,
};
type Cue = { tier?: number; combo?: number; v?: number; kind?: string; pan?: number };
/** Wind, sailing and tactile wood/canvas foley voices synthesised live (no extra assets to license). */
const SYNTH = new Set([
  "gust", "puff", "chute", "chime",
  "sail_trim", "sail_luff", "vane_set",
  "drogue_lock", "drogue_release",
  "wood_knock", "reed_brush", "finale_exhale",
]);
export interface WindVoice {
  speed: number; // 0..~8
  gust: number; // 0..1
  pan: number; // -1..1, where the gust is
  leaves: number; // 0..1 vegetation presence
  shelter: number; // 0..1 how sheltered the lake centre is
  sail?: number; // 0..1 active sailboat hull-wake speed & taut canvas energy
  drogue?: number; // 0..1 active drift-anchor subsurface tether tension
}
type Voice = {
  node: AudioBufferSourceNode;
  gain: GainNode;
  end: number;
  priority: number;
};

class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  sfx!: GainNode;
  music!: GainNode;
  sfxVol = 0.8;
  musicVol = 0.5;
  ready: Promise<void> = Promise.resolve();
  private ambient = false;
  private nextNote = 0;
  private buffers = new Map<string, AudioBuffer>();
  private played = new Map<string, number>();
  private variants = new Map<string, number>();
  private voices: Voice[] = [];
  private pending: { name: string; cue: Cue; at: number }[] = [];
  private loading = true;
  private water?: AudioBufferSourceNode;
  private noise?: AudioBuffer;
  private windOut?: GainNode;
  private wn?: {
    body: BiquadFilterNode; hiss: BiquadFilterNode; wake: BiquadFilterNode; taut: BiquadFilterNode;
    gBody: GainNode; gHiss: GainNode; gRum: GainNode; gWake: GainNode; gTaut: GainNode;
    pan: StereoPannerNode; lfoGain: GainNode;
  };

  init() {
    if (this.ctx) {
      this.resume();
      return;
    }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    // Safari otherwise treats Web Audio as ambient audio on the silent switch.
    // Feature detection keeps this optional on browsers without AudioSession.
    try {
      const session = (navigator as any).audioSession;
      if (session) session.type = "playback";
    } catch {
      // AudioContext still works when session configuration is unavailable.
    }
    const c = (this.ctx = new AC());
    this.master = c.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(c.destination);
    this.sfx = c.createGain();
    this.sfx.gain.value = this.sfxVol;
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -12;
    limit.knee.value = 5;
    limit.ratio.value = 4;
    limit.attack.value = 0.004;
    limit.release.value = 0.13;
    this.sfx.connect(limit);
    limit.connect(this.master);
    this.music = c.createGain();
    this.music.gain.value = this.musicVol * 0.5;
    this.music.connect(this.master);
    this.windOut = c.createGain();
    this.windOut.gain.value = this.musicVol * 1.1;
    this.windOut.connect(this.master);
    this.ambient = true;
    this.nextNote = c.currentTime + 1;
    // Do this synchronously in the input handler, before decoding any samples.
    this.resume();
    window.setInterval(() => this.musicTick(), 400);
    this.ready = this.loadSamples(c);
  }
  resume() {
    const c = this.ctx;
    if (!c || (this.sfxVol <= 0 && this.musicVol <= 0)) return;
    if (c.state === "running" || c.state === "closed") return;
    // iOS also reports "interrupted" after switching apps or locking the phone.
    // Retry from each gesture: a previous non-gesture resume may stay pending.
    void c.resume().catch(() => {});
    const prime = c.createBufferSource();
    prime.buffer = c.createBuffer(1, 1, c.sampleRate);
    prime.connect(c.destination);
    prime.onended = () => prime.disconnect();
    prime.start();
  }
  setVolumes(s: number, m: number) {
    this.sfxVol = s;
    this.musicVol = m;
    if (this.ctx) {
      this.sfx.gain.value = s;
      this.music.gain.value = m * 0.5;
      if (this.windOut) this.windOut.gain.value = m * 1.1;
    }
  }
  private noiseBuffer() {
    const c = this.ctx!;
    if (this.noise) return this.noise;
    const len = c.sampleRate * 3,
      b = c.createBuffer(1, len, c.sampleRate),
      d = b.getChannelData(0);
    // pink-ish noise (Paul Kellet's economy filter) with a cross-faded seam so the loop is inaudible
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const wn = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + wn * 0.099046;
      b1 = 0.963 * b1 + wn * 0.2965164;
      b2 = 0.57 * b2 + wn * 1.0526913;
      d[i] = (b0 + b1 + b2 + wn * 0.1848) * 0.18;
    }
    const f = Math.floor(c.sampleRate * 0.1);
    for (let i = 0; i < f; i++) {
      const k = i / f;
      d[len - f + i] = d[len - f + i] * (1 - k) + d[i] * k;
    }
    return (this.noise = b);
  }
  private startWind() {
    const c = this.ctx;
    if (!c || this.wn || !this.windOut) return;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuffer();
    src.loop = true;
    src.loopEnd = 2.9;
    const mk = (type: BiquadFilterType, f: number, q: number) => {
      const b = c.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      return b;
    };
    const body = mk("bandpass", 300, 0.55),
      hiss = mk("bandpass", 3400, 0.8),
      rum = mk("lowpass", 110, 0.7),
      wake = mk("bandpass", 1450, 1.15),
      taut = mk("bandpass", 195, 5.2);
    const gBody = c.createGain(),
      gHiss = c.createGain(),
      gRum = c.createGain(),
      gWake = c.createGain(),
      gTaut = c.createGain();
    gBody.gain.value = gHiss.gain.value = gRum.gain.value = gWake.gain.value = gTaut.gain.value = 0;
    const pan = c.createStereoPanner();
    src.connect(body).connect(gBody).connect(pan);
    src.connect(hiss).connect(gHiss).connect(pan);
    src.connect(rum).connect(gRum).connect(pan);
    src.connect(wake).connect(gWake).connect(this.windOut);
    src.connect(taut).connect(gTaut).connect(this.windOut);
    // leaves flutter: a slow LFO riding on the hiss band
    const lfo = c.createOscillator(),
      lfoGain = c.createGain();
    lfo.frequency.value = 0.43;
    lfoGain.gain.value = 0;
    lfo.connect(lfoGain).connect(gHiss.gain);
    const lfo2 = c.createOscillator(),
      l2g = c.createGain();
    lfo2.frequency.value = 0.11;
    l2g.gain.value = 70;
    lfo2.connect(l2g).connect(body.frequency);
    pan.connect(this.windOut);
    src.start(0, Math.random() * 2);
    lfo.start();
    lfo2.start();
    this.wn = { body, hiss, wake, taut, gBody, gHiss, gRum, gWake, gTaut, pan, lfoGain };
  }
  /** Continuous wind bed driven by the same field & wind-toys as the water (null silences it). */
  setWind(v: WindVoice | null) {
    const c = this.ctx;
    if (!c) return;
    if (!v && !this.wn) return;
    this.startWind();
    const w = this.wn;
    if (!w) return;
    const t = c.currentTime;
    const s = v ? Math.min(1, v.speed / 7) : 0,
      g = v?.gust ?? 0,
      lv = v?.leaves ?? 0,
      sl = v?.sail ?? 0,
      dr = v?.drogue ?? 0;
    const open = 1 - (v?.shelter ?? 0) * 0.55;
    const set = (p: AudioParam, x: number, tc = 0.22) => p.setTargetAtTime(x, t, tc);
    set(w.gBody.gain, v ? (0.02 + 0.42 * Math.pow(s, 1.15) + g * 0.14) * open : 0);
    set(w.body.frequency, 200 + 650 * s + g * 260);
    set(w.gHiss.gain, v ? (0.02 + 0.2 * Math.pow(s, 1.4) * (0.45 + lv * 0.9)) * (0.6 + 0.4 * open) : 0);
    set(w.lfoGain.gain, v ? 0.055 * s * (0.4 + lv) : 0);
    set(w.hiss.frequency, 2400 + 2600 * s);
    set(w.gRum.gain, v ? 0.75 * Math.pow(Math.max(0, s - 0.5), 1.3) * open : 0, 0.5);
    set(w.gWake.gain, v ? sl * 0.18 : 0, 0.16);
    set(w.wake.frequency, 1100 + sl * 1250, 0.18);
    set(w.gTaut.gain, v ? dr * 0.14 : 0, 0.24);
    set(w.taut.frequency, 160 + dr * 95, 0.24);
    set(w.pan.pan, Math.max(-0.8, Math.min(0.8, v?.pan ?? 0)), 0.3);
  }
  private synth(name: string, p: Cue) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const pan = c.createStereoPanner();
    pan.pan.value = Math.max(-0.9, Math.min(0.9, p.pan ?? 0));
    pan.connect(this.sfx);
    const burst = (dur: number, f0: number, f1: number, q: number, peak: number, attack: number) => {
      const n = c.createBufferSource();
      n.buffer = this.noiseBuffer();
      const f = c.createBiquadFilter();
      f.type = "bandpass";
      f.Q.value = q;
      f.frequency.setValueAtTime(f0, t);
      f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      n.connect(f).connect(g).connect(pan);
      n.start(t, Math.random() * 2);
      n.stop(t + dur + 0.05);
      n.onended = () => {
        n.disconnect();
        pan.disconnect();
      };
    };
    const tone = (dur: number, f0: number, f1: number, peak: number, type: OscillatorType = "sine") => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.014, dur * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(pan);
      o.start(t);
      o.stop(t + dur + 0.03);
      o.onended = () => { o.disconnect(); g.disconnect(); pan.disconnect(); };
    };
    if (name === "gust") burst(2.4, 260, 900, 0.7, 0.2 + Math.min(1, (p.v ?? 1) / 4) * 0.45, 0.9);
    else if (name === "puff") burst(0.26, 1900, 650, 1.2, 0.3, 0.03);
    else if (name === "sail_trim") {
      burst(0.21, 980, 420, 1.4, 0.34, 0.015);
      tone(0.14, 155, 88, 0.16, "triangle");
    } else if (name === "sail_luff") {
      burst(0.14, 420, 210, 1.6, 0.22, 0.02);
      window.setTimeout(() => this.ctx && this.sfxVol > 0 && burst(0.13, 360, 190, 1.5, 0.18, 0.02), 115);
    } else if (name === "vane_set") {
      tone(0.12, 245, 165, 0.2, "triangle");
      burst(0.24, 1200, 520, 1.0, 0.22, 0.025);
    } else if (name === "drogue_lock") {
      tone(0.18, 260, 540, 0.2, "sine");
      tone(0.11, 680, 410, 0.1, "triangle");
    } else if (name === "drogue_release") {
      tone(0.19, 320, 820, 0.22, "sine");
      burst(0.16, 2200, 900, 1.8, 0.2, 0.012);
    } else if (name === "wood_knock") {
      const lv = Math.min(1, 0.35 + (p.v ?? 1) * 0.22);
      tone(0.11, 355, 220, 0.22 * lv, "triangle");
      tone(0.07, 610, 440, 0.11 * lv, "sine");
    } else if (name === "reed_brush") {
      burst(0.28, 3100, 1550, 1.3, Math.min(0.28, 0.12 + (p.v ?? 1) * 0.08), 0.035);
    } else if (name === "finale_exhale") {
      [0, 2, 4, 7, 9].forEach((n, idx) => window.setTimeout(() => this.ctx && this.play("chime", { tier: n + 2, pan: (idx - 2) * 0.32 }), idx * 240));
    }
    else if (name === "chute") {
      for (let i = 0; i < 3; i++) window.setTimeout(() => this.ctx && this.sfxVol > 0 && burst(0.11, 700 + i * 120, 420, 1.4, 0.2, 0.012), i * 85);
    } else if (name === "chime") {
      const note = PENTA[Math.max(0, Math.min(PENTA.length - 1, (p.tier ?? 0) % PENTA.length))];
      const f = hz(392, note);
      const o = c.createOscillator(),
        o2 = c.createOscillator(),
        g = c.createGain();
      o.type = "sine";
      o2.type = "triangle";
      o.frequency.value = f;
      o2.frequency.value = f * 2.003;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
      const d = c.createDelay(0.6),
        fb = c.createGain();
      d.delayTime.value = 0.34;
      fb.gain.value = 0.32;
      o.connect(g);
      o2.connect(g);
      g.connect(pan);
      g.connect(d);
      d.connect(fb).connect(d);
      d.connect(pan);
      o.start(t);
      o2.start(t);
      o.stop(t + 2.7);
      o2.stop(t + 2.7);
      window.setTimeout(() => {
        try {
          d.disconnect();
          fb.disconnect();
          pan.disconnect();
        } catch {
          /* ignore */
        }
      }, 4200);
    }
  }
  private async loadSamples(c: AudioContext) {
    const urls = Object.entries(ASMR_BANK);
    await Promise.all(
      urls.map(async ([k, base64]) => {
        try {
          const b = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
          this.buffers.set(k, await c.decodeAudioData(b.buffer));
          if (k === "waterbed") this.startWater();
        } catch (err) {
          console.warn("RIPPLE audio: could not decode " + k, err);
        }
      }),
    );
    this.loading = false;
    for (const e of this.pending.splice(0))
      if (c.currentTime - e.at < 0.22) this.play(e.name, e.cue);
  }
  private startWater() {
    const c = this.ctx,
      b = this.buffers.get("waterbed");
    if (!c || !b || this.water) return;
    // Trim MP3 encoder padding and overlap the final 75 ms into the start.
    const sr = b.sampleRate,
      first = Math.round(0.052 * sr),
      last = Math.min(b.length - Math.round(0.034 * sr), first + 14 * sr);
    const fade = Math.round(0.075 * sr),
      len = last - first - fade;
    const loop = c.createBuffer(b.numberOfChannels, len, sr);
    for (let ch = 0; ch < b.numberOfChannels; ch++) {
      const s = b.getChannelData(ch),
        a = loop.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        if (i < fade) {
          const f = 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
          a[i] = s[first + len + i] * (1 - f) + s[first + i] * f;
        } else a[i] = s[first + i];
      }
    }
    const n = (this.water = c.createBufferSource()),
      level = c.createGain();
    n.buffer = loop;
    n.loop = true;
    level.gain.value = 0.42;
    n.connect(level);
    level.connect(this.music);
    n.start();
  }
  private nextVariant(key: string, count: number) {
    const i = this.variants.get(key) ?? 0;
    this.variants.set(key, (i + 1) % count);
    return key + i;
  }
  private sample(
    id: string,
    level: number,
    rate: number,
    priority = 1,
    delay = 0,
  ) {
    const c = this.ctx,
      b = this.buffers.get(id);
    if (!c || !b) return;
    const now = c.currentTime,
      t = now + delay;
    this.voices = this.voices.filter((v) => v.end > now);
    if (this.voices.length >= 10) {
      const i = this.voices.findIndex((v) => v.priority < priority);
      if (i < 0) return;
      const old = this.voices.splice(i, 1)[0];
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setTargetAtTime(0, now, 0.004);
      old.node.stop(now + 0.016);
    }
    const node = c.createBufferSource(),
      gain = c.createGain();
    node.buffer = b;
    node.playbackRate.value = rate;
    gain.gain.value = level;
    node.connect(gain);
    gain.connect(this.sfx);
    node.start(t);
    this.voices.push({ node, gain, priority, end: t + b.duration / rate });
    node.onended = () => {
      node.disconnect();
      gain.disconnect();
      this.voices = this.voices.filter((v) => v.node !== node);
    };
  }
  play(name: string, p: Cue = {}) {
    const c = this.ctx;
    if (!c || this.sfxVol <= 0) return;
    if (SYNTH.has(name)) {
      if (c.state === "running") this.synth(name, p);
      return;
    }
    if (this.loading) {
      if (this.pending.length < 12)
        this.pending.push({ name, cue: p, at: c.currentTime });
      return;
    }
    const at = c.currentTime;
    if ((this.played.get(name) ?? -100) + (cooldown[name] ?? 0) > at) return;
    this.played.set(name, at);
    const jitter = 1 + (Math.random() - 0.5) * 0.044;
    const tier = Math.min(6, Math.max(1, p.tier ?? 1)),
      combo = Math.min(5, Math.max(1, p.combo ?? 1));
    if (name === "tap") this.sample(this.nextVariant(name, 3), 1, jitter, 2);
    else if (name === "ui") this.sample(this.nextVariant(name, 2), 0.9, jitter);
    else if (name === "hit")
      this.sample(
        this.nextVariant(name, 3),
        0.47 + Math.min(4, Math.max(0, p.v ?? 1)) * 0.115,
        jitter,
      );
    else if (name === "land")
      this.sample(
        p.kind && landings.has(p.kind) ? p.kind : "splash",
        1,
        jitter,
        3,
      );
    else if (name === "capture") {
      this.sample(name, 1, 0.98 + (tier - 1) * 0.045, 4);
      if (combo > 1)
        this.sample(
          "captureChain",
          Math.min(1, 0.57 + 0.1 * combo),
          0.91 + combo * 0.07,
          4,
          0.12,
        );
    } else if (name === "merge") this.sample(name, 1, 0.88 + tier * 0.075, 4);
    else if (name === "star")
      this.sample(name, 1, 0.89 + Math.min(3, p.v ?? 0) * 0.09, 4);
    else
      this.sample(
        name,
        1,
        jitter,
        ["explode", "win", "fail", "lost"].includes(name) ? 4 : 2,
      );
  }
  private musicTick() {
    const c = this.ctx;
    if (!c || !this.ambient || this.musicVol <= 0) return;
    if (c.currentTime < this.nextNote) return;
    // Original sparse pentatonic drops.
    const n = PENTA[(Math.random() * 7) | 0],
      f = hz(261.6, n + (Math.random() < 0.3 ? 12 : 0));
    const t = c.currentTime;
    const o = c.createOscillator(),
      g = c.createGain();
    o.type = "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.14, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    o.connect(g);
    g.connect(this.music);
    o.start(t);
    o.stop(t + 2.3);
    this.nextNote = t + 1.2 + Math.random() * 2.6;
  }
}
export const audio = new AudioEngine();
