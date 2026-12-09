#!/usr/bin/env node
// Assemble two real RIPPLE gameplay captures into a vertical, captioned promo.
// Requires FFmpeg on PATH (or set FFMPEG_PATH). No third-party JS packages are used.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const [firstArg, secondArg, outputArg] = process.argv.slice(2);
if (!firstArg || !secondArg || !outputArg) {
  console.error('Usage: node scripts/assemble-promo.cjs <level-1.mp4> <level-2.mp4> <output.mp4>');
  process.exit(2);
}

const first = path.resolve(firstArg);
const second = path.resolve(secondArg);
const output = path.resolve(outputArg);
for (const file of [first, second]) {
  if (!fs.existsSync(file)) throw new Error(`Capture not found: ${file}`);
}
fs.mkdirSync(path.dirname(output), { recursive: true });

const clipOneSeconds = 6.6;
const clipTwoSeconds = 8.4;
const fadeSeconds = 0.35;
const fadeOffset = clipOneSeconds - fadeSeconds;
const totalSeconds = clipOneSeconds + clipTwoSeconds - fadeSeconds;
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'ripple-promo-'));
const captionsPath = path.join(scratch, 'captions.ass');
const musicPath = path.join(scratch, 'music.wav');

function assTime(seconds) {
  const centiseconds = Math.round(seconds * 100);
  const hours = Math.floor(centiseconds / 360000);
  const minutes = Math.floor((centiseconds % 360000) / 6000);
  const secs = Math.floor((centiseconds % 6000) / 100);
  const cs = centiseconds % 100;
  return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function writeCaptions() {
  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Caption,Arial,44,&H00F8FFF1,&H000000FF,&HAA00171B,&HCC032A30,-1,0,0,0,100,100,1,0,3,3,1,2,64,64,380,1
Style: Endcard,Arial,54,&H00F8FFF1,&H000000FF,&HAA00171B,&HCC032A30,-1,0,0,0,100,100,1,0,3,3,1,8,64,64,260,1

[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text`;
  const lines = [
    [0.15, 1.15, 'Caption', 'CHẠM NHẸ. NGHĨ SÂU.\\NMỗi gợn sóng, một lời giải.'],
    [1.15, 3.35, 'Caption', '01 · CHẠM MẶT NƯỚC\\NSóng đẩy bóng theo mọi hướng.'],
    [3.35, 6.35, 'Caption', '02 · DẪN BI VÀO HỐ ĐÚNG MÀU\\NXâu chuỗi cú chạm để ghi điểm.'],
    [6.95, 9.65, 'Caption', '03 · GHÉP HAI BI CÙNG MÀU\\NTạo viên bi cấp cao hơn.'],
    [9.65, 12.55, 'Caption', 'TÍNH ĐƯỜNG ĐI · GIÀNH 3 SAO\\NMỗi màn là một lời giải mới.'],
    [12.75, totalSeconds, 'Endcard', 'RIPPLE · CHƠI THỬ NGAY\\Ngithub.com/Khanh-glitch/RIPPLE'],
  ];
  const dialogues = lines.map(([start, end, style, text]) =>
    `Dialogue: 0,${assTime(start)},${assTime(end)},${style},,0,0,0,,{\\fad(180,160)\\q2}${text}`,
  );
  fs.writeFileSync(captionsPath, `${header}\n${dialogues.join('\n')}\n`, 'utf8');
}

function writeMusic() {
  const sampleRate = 48000;
  const frames = Math.ceil(totalSeconds * sampleRate);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  const addTone = (at, hz, amp, length, pan = 0) => {
    const firstFrame = Math.max(0, Math.floor(at * sampleRate));
    const lastFrame = Math.min(frames, Math.ceil((at + length) * sampleRate));
    const lGain = Math.sqrt((1 - pan) * 0.5);
    const rGain = Math.sqrt((1 + pan) * 0.5);
    for (let i = firstFrame; i < lastFrame; i++) {
      const t = i / sampleRate - at;
      const envelope = (1 - Math.exp(-t * 95)) * Math.exp(-t * 7.2);
      const sound = amp * envelope * (Math.sin(2 * Math.PI * hz * t) + 0.18 * Math.sin(2 * Math.PI * hz * 2.01 * t));
      left[i] += sound * lGain;
      right[i] += sound * rGain;
    }
  };

  // Warm sustained notes under a bright, original pentatonic arpeggio.
  const chords = [
    [130.81, 196.0, 261.63], [110.0, 164.81, 220.0],
    [87.31, 130.81, 174.61], [98.0, 146.83, 196.0],
    [130.81, 196.0, 261.63], [98.0, 146.83, 196.0],
  ];
  for (let i = 0; i < frames; i++) {
    const t = i / sampleRate;
    const chord = chords[Math.min(chords.length - 1, Math.floor(t / 2.4))];
    const pulse = 0.82 + 0.18 * Math.sin(2 * Math.PI * 0.55 * t);
    const bed = chord.reduce((sum, hz, index) => sum + Math.sin(2 * Math.PI * hz * t + index * 0.4), 0) * 0.012 * pulse;
    left[i] += bed;
    right[i] += bed * 0.96;
  }
  const notes = [523.25, 659.25, 783.99, 987.77, 783.99, 659.25, 587.33, 493.88];
  for (let beat = 0, at = 0.16; at < totalSeconds; beat++, at += 0.30) {
    addTone(at, notes[beat % notes.length], 0.075, 0.28, (beat % 4 - 1.5) * 0.10);
  }

  // Gentle original water-drop accents at the moments the player makes a move.
  let seed = 0x51f15e;
  const noise = () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) / 0xffffffff * 2 - 1;
  };
  for (const at of [1.25, 2.15, 2.75, 3.45, 7.20]) {
    const length = 0.30;
    const firstFrame = Math.floor(at * sampleRate);
    const lastFrame = Math.min(frames, Math.ceil((at + length) * sampleRate));
    for (let i = firstFrame; i < lastFrame; i++) {
      const t = i / sampleRate - at;
      const env = Math.exp(-t * 18) * (1 - Math.exp(-t * 110));
      const drop = env * (0.055 * noise() + 0.035 * Math.sin(2 * Math.PI * (920 - 1450 * t) * t));
      left[i] += drop;
      right[i] += drop * 0.82;
    }
  }

  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + frames * 4, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22); header.writeUInt32LE(sampleRate, 24); header.writeUInt32LE(sampleRate * 4, 28);
  header.writeUInt16LE(4, 32); header.writeUInt16LE(16, 34); header.write('data', 36); header.writeUInt32LE(frames * 4, 40);
  const pcm = Buffer.alloc(frames * 4);
  for (let i = 0; i < frames; i++) {
    const fadeIn = Math.min(1, i / (sampleRate * 0.7));
    const fadeOut = Math.min(1, (frames - i) / (sampleRate * 1.15));
    const fade = fadeIn * fadeOut;
    const l = Math.max(-0.82, Math.min(0.82, left[i] * fade));
    const r = Math.max(-0.82, Math.min(0.82, right[i] * fade));
    pcm.writeInt16LE(Math.round(l * 32767), i * 4);
    pcm.writeInt16LE(Math.round(r * 32767), i * 4 + 2);
  }
  fs.writeFileSync(musicPath, Buffer.concat([header, pcm]));
}

function filterPath(file) {
  return file.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'").replace(/,/g, '\\,');
}

try {
  writeCaptions();
  writeMusic();
  const subtitles = `subtitles=filename='${filterPath(captionsPath)}'`;
  const filters = [
    `[0:v]trim=start=0:duration=${clipOneSeconds},setpts=PTS-STARTPTS,fps=30,scale=1080:1920:flags=lanczos,setsar=1,format=yuv420p[v0]`,
    `[1:v]trim=start=0:duration=${clipTwoSeconds},setpts=PTS-STARTPTS,fps=30,scale=1080:1920:flags=lanczos,setsar=1,format=yuv420p[v1]`,
    `[v0][v1]xfade=transition=fade:duration=${fadeSeconds}:offset=${fadeOffset},${subtitles}[v]`,
    `[2:a]afade=t=in:st=0:d=0.7,afade=t=out:st=${totalSeconds - 1.15}:d=1.15,volume=0.88[a]`,
  ].join(';');
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
  const result = spawnSync(ffmpeg, [
    '-hide_banner', '-y', '-i', first, '-i', second, '-i', musicPath,
    '-filter_complex', filters, '-map', '[v]', '-map', '[a]', '-t', String(totalSeconds),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '30',
    '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
    '-metadata', 'title=RIPPLE — Stillwater gameplay promo', output,
  ], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`FFmpeg exited with status ${result.status}`);
  console.log(`Created ${output}`);
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}

