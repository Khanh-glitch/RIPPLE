import { useState } from "react";
import { COLORS, OBJECTS, type LevelDef, type ObjKind } from "../game/defs";
import { CHAPTERS, ALL_LEVELS } from "../game/levels";
import { levelUnlocked, loadoutSlots, nextLevelIdx, totalStars, unlockedObjects, type Save, type Settings } from "../game/save";
import { Btn, Dot, Glass, IconBtn, Star, Stars, condText, lt, tr } from "./ui";

export function Home({ save, onPlay, onLevels, onSettings }: { save: Save; onPlay: () => void; onLevels: () => void; onSettings: () => void }) {
  const idx = nextLevelIdx(save);
  const started = Object.keys(save.levels).length > 0;
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between px-6 pb-10 pt-[12vh] fade-in">
      <div className="text-center">
        <div className="mb-2 text-sm font-medium uppercase tracking-[0.35em] text-white [text-shadow:0_2px_8px_rgba(0,40,60,.8)]">{tr("Chapter 01", "Chương 01")} · {lt(CHAPTERS[0].name)}</div>
        <h1 className="title-shine text-[22vw] font-bold leading-none tracking-tight drop-shadow-[0_8px_0_rgba(0,60,80,.55)] sm:text-8xl" style={{ fontSize: "min(22vw, 6.5rem)" }}>RIPPLE</h1>
        <p className="mt-3 text-lg text-cyan-50/85">{lt(CHAPTERS[0].tagline)}</p>
      </div>
      <div className="flex flex-col items-center gap-5">
        <div className="bob rounded-full bg-black/20 px-4 py-1.5 text-sm text-white/80 backdrop-blur-sm">👆 {tr("Tap the water", "Chạm vào mặt nước")}</div>
        <Btn onClick={onPlay} className="min-w-[230px] !text-2xl">{started ? tr("Continue", "Tiếp tục") : tr("Play", "Chơi")} · {idx + 1}</Btn>
        <div className="flex items-center gap-3">
          <Btn v="ghost" sm onClick={onLevels}>🗺️ {tr("Levels", "Màn chơi")}</Btn>
          <Btn v="ghost" sm onClick={onSettings}>⚙️ {tr("Settings", "Cài đặt")}</Btn>
        </div>
        <div className="flex items-center gap-1.5 text-sm text-white/80"><Star on size={18} /> {totalStars(save)} / {ALL_LEVELS.length * 3}</div>
      </div>
    </div>
  );
}

export function LevelSelect({ save, onBack, onPick }: { save: Save; onBack: () => void; onPick: (i: number) => void }) {
  const lvls = CHAPTERS[0].levels;
  const now = nextLevelIdx(save);
  const STEP = 104;
  const xs = lvls.map((_, i) => 50 + Math.sin(i * 1.25) * 26);
  const path = lvls.map((_, i) => `${i ? "L" : "M"} ${xs[i]} ${i * STEP + 50}`).join(" ");
  return (
    <div className="absolute inset-0 flex flex-col bg-[#031c26]/75 backdrop-blur-md fade-in">
      <div className="flex items-center gap-3 px-4 pb-2 pt-[max(14px,env(safe-area-inset-top))]">
        <IconBtn label="back" onClick={onBack}>‹</IconBtn>
        <div>
          <div className="text-xs uppercase tracking-[0.3em] text-cyan-200/70">{tr("Chapter 01", "Chương 01")}</div>
          <div className="text-2xl font-semibold leading-tight">{lt(CHAPTERS[0].name)}</div>
        </div>
        <div className="ml-auto flex items-center gap-1 text-lg"><Star on size={22} /> {totalStars(save)}</div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pb-10">
        <div className="relative mx-auto max-w-[420px]" style={{ height: lvls.length * STEP + 30 }}>
          <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 100 ${lvls.length * STEP + 30}`} preserveAspectRatio="none"><path d={path} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="5" strokeDasharray="2 12" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>
          {lvls.map((l, i) => {
            const un = levelUnlocked(save, i), st = save.levels[l.id]?.stars ?? 0;
            return (
              <button key={l.id} disabled={!un} onClick={() => onPick(i)} className="absolute flex -translate-x-1/2 flex-col items-center disabled:opacity-60" style={{ left: `${xs[i]}%`, top: i * STEP + 12 }}>
                <span className={`rubber flex h-[66px] w-[66px] items-center justify-center rounded-full text-2xl font-bold transition-transform active:scale-95 ${i === now ? "node-now" : ""} ${!un ? "bg-slate-600 text-slate-300 shadow-[0_5px_0_#334155]" : st > 0 ? "bg-gradient-to-b from-[#7ef0dc] to-[#16b8a4] text-[#04332e] shadow-[0_5px_0_#0b7a6f]" : "bg-gradient-to-b from-[#ffe066] to-[#ffb100] text-[#4a2c00] shadow-[0_5px_0_#b86f00]"}`}>
                  {un ? i + 1 : "🔒"}
                </span>
                <span className="mt-2 max-w-[150px] truncate text-sm font-medium text-white/90">{un ? lt(l.name) : "???"}</span>
                {un && <Stars n={st} size={16} />}
              </button>
            );
          })}
        </div>
        <div className="mx-auto mt-4 grid max-w-[420px] gap-3">
          {CHAPTERS.slice(1).map((c) => (
            <Glass key={c.id} className="flex items-center gap-3 !bg-white/5 p-4 opacity-80">
              <span className="text-3xl">🔒</span>
              <div><div className="text-sm uppercase tracking-widest text-cyan-200/70">{tr("Chapter", "Chương")} 0{c.id}</div><div className="text-lg font-semibold">{lt(c.name)}</div><div className="text-sm text-white/65">{lt(c.tagline)}</div></div>
              <span className="ml-auto rounded-full bg-white/10 px-3 py-1 text-xs">{tr("Soon", "Sắp ra mắt")}</span>
            </Glass>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Brief({ save, lv, idx, loadout, setLoadout, onStart, onBack }: { save: Save; lv: LevelDef; idx: number; loadout: ObjKind[]; setLoadout: (l: ObjKind[]) => void; onStart: () => void; onBack: () => void }) {
  const owned = unlockedObjects(save);
  const avail = lv.objects.filter((k) => owned.includes(k));
  const slots = loadoutSlots(save);
  const best = save.levels[lv.id];
  const toggle = (k: ObjKind) => {
    if (loadout.includes(k)) setLoadout(loadout.filter((x) => x !== k));
    else if (loadout.length < slots) setLoadout([...loadout, k]);
  };
  const cols = [...new Set(lv.holes.map((h) => h.c))];
  return (
    <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-b from-transparent via-[#021a24]/50 to-[#021a24]/90 fade-in">
      <div className="px-4 pt-[max(14px,env(safe-area-inset-top))] absolute top-0 left-0"><IconBtn label="back" onClick={onBack}>‹</IconBtn></div>
      <Glass className="pop-in m-3 mb-[max(14px,env(safe-area-inset-bottom))] p-5">
        <div className="flex items-baseline justify-between">
          <div><div className="text-xs uppercase tracking-[0.3em] text-cyan-200/70">{tr("Level", "Màn")} {idx + 1}</div><h2 className="text-3xl font-semibold leading-tight">{lt(lv.name)}</h2></div>
          {best && <div className="text-right text-sm text-white/70">{tr("Best", "Cao nhất")} {best.best}<br /><Stars n={best.stars} size={16} /></div>}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/85">
          <span>⏱ {lv.time}s <span className="text-white/50">({tr("starts on first tap", "tính từ cú chạm đầu")})</span></span>
          <span className="flex items-center gap-1">{lv.balls.length} {tr("balls", "bóng")}</span>
          <span className="flex items-center gap-1">{cols.map((c) => <Dot key={c} c={c} size={18} />)}</span>
        </div>
        <div className="mt-3 space-y-1.5">
          {lv.stars.map((cs, i) => (
            <div key={i} className="flex items-center gap-3 rounded-2xl bg-black/20 px-3 py-1.5">
              <Stars n={i + 1} size={15} /><span className="text-[15px]">{cs.map(condText).join("  +  ")}</span>
              {(best?.stars ?? 0) > i && <span className="ml-auto text-emerald-300">✓</span>}
            </div>
          ))}
        </div>
        {avail.length > 0 && (
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between text-sm"><span className="font-medium">{tr("Loadout", "Bộ vật thể")} <span className="text-white/60">{loadout.length}/{slots}</span></span><span className="rounded-full bg-black/25 px-3 py-0.5">🪙 {lv.budget} {tr("budget", "ngân sách")}</span></div>
            <div className="flex flex-wrap gap-2">
              {avail.map((k) => {
                const on = loadout.includes(k), d = OBJECTS[k];
                return (
                  <button key={k} onClick={() => toggle(k)} className={`rounded-2xl border px-3 py-2 text-left transition active:scale-95 ${on ? "border-amber-300 bg-amber-300/25 shadow-[0_0_0_2px_#ffd24a66]" : "border-white/20 bg-white/10"}`} style={{ width: "calc(50% - 4px)" }}>
                    <div className="flex items-center gap-2"><span className="text-2xl">{d.emoji}</span><div className="leading-tight"><div className="text-[15px] font-semibold">{lt(d.name)}</div><div className="text-xs text-white/65">{lt(d.tip)} · 🪙{d.cost}</div></div></div>
                  </button>
                );
              })}
            </div>
            {loadout.length > 0 && <p className="mt-2 text-xs text-white/65">{lt(OBJECTS[loadout[loadout.length - 1]].desc)}</p>}
          </div>
        )}
        <Btn onClick={onStart} className="mt-5 w-full !text-2xl">{tr("Dive in", "Bắt đầu")}</Btn>
      </Glass>
    </div>
  );
}

export function SettingsScreen({ s, set, onBack, onReset }: { s: Settings; set: (p: Partial<Settings>) => void; onBack: () => void; onReset: () => void }) {
  const [sure, setSure] = useState(false);
  const Seg = <T extends string>({ val, opts, on }: { val: T; opts: [T, string][]; on: (v: T) => void }) => (
    <div className="flex rounded-full bg-black/25 p-1">{opts.map(([v, l]) => <button key={v} onClick={() => on(v)} className={`rounded-full px-3 py-1 text-sm ${val === v ? "bg-amber-300 text-[#4a2c00]" : "text-white/80"}`}>{l}</button>)}</div>
  );
  return (
    <div className="absolute inset-0 flex flex-col bg-[#031c26]/80 backdrop-blur-md fade-in">
      <div className="flex items-center gap-3 px-4 pb-2 pt-[max(14px,env(safe-area-inset-top))]"><IconBtn label="back" onClick={onBack}>‹</IconBtn><div className="text-2xl font-semibold">{tr("Settings", "Cài đặt")}</div></div>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-10">
        <Glass className="space-y-4 p-4">
          <label className="block"><div className="mb-1 flex justify-between"><span>🔊 {tr("Sound effects", "Hiệu ứng âm thanh")}</span><span className="text-white/60">{Math.round(s.sfx * 100)}</span></div><input type="range" min={0} max={1} step={0.05} value={s.sfx} onChange={(e) => set({ sfx: +e.target.value })} /></label>
          <label className="block"><div className="mb-1 flex justify-between"><span>🎵 {tr("Ambience", "Nhạc nền")}</span><span className="text-white/60">{Math.round(s.music * 100)}</span></div><input type="range" min={0} max={1} step={0.05} value={s.music} onChange={(e) => set({ music: +e.target.value })} /></label>
          <div className="flex items-center justify-between"><span>📳 {tr("Haptics", "Rung")}</span><Seg val={s.haptics ? "on" : "off"} opts={[["on", tr("On", "Bật")], ["off", tr("Off", "Tắt")]]} on={(v) => set({ haptics: v === "on" })} /></div>
          <div className="flex items-center justify-between"><span>🖥 {tr("Graphics", "Đồ họa")}</span><Seg val={s.quality} opts={[["auto", "Auto"], ["high", tr("High", "Cao")], ["low", tr("Low", "Thấp")]]} on={(v) => set({ quality: v })} /></div>
          <div className="flex items-center justify-between"><span>🌐 {tr("Language", "Ngôn ngữ")}</span><Seg val={s.lang} opts={[["vi", "Tiếng Việt"], ["en", "English"]]} on={(v) => set({ lang: v })} /></div>
        </Glass>
        <Glass className="space-y-2 p-4 text-sm text-white/75">
          <div className="text-base font-semibold text-white">{tr("Credits & licences", "Ghi công & giấy phép")}</div>
          <p>Water technique references: evanw/webgl-water (MIT), Aureliengmz/clearwater (MIT), skywalkerqqq/water-three-js (MIT). Rendering: three.js (MIT). Font: Fredoka (OFL). All audio is generated live; all models are procedural.</p>
        </Glass>
        <div className="pt-2 text-center">
          {sure ? <div className="flex items-center justify-center gap-3"><span className="text-sm">{tr("Erase all progress?", "Xóa toàn bộ tiến trình?")}</span><Btn v="coral" sm onClick={() => { onReset(); setSure(false); }}>{tr("Erase", "Xóa")}</Btn><Btn v="ghost" sm onClick={() => setSure(false)}>{tr("Cancel", "Hủy")}</Btn></div> : <Btn v="ghost" sm onClick={() => setSure(true)}>{tr("Reset progress", "Đặt lại tiến trình")}</Btn>}
        </div>
      </div>
    </div>
  );
}

export { COLORS };
