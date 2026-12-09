import { useEffect, useState } from "react";
import { OBJECTS, type LevelDef, type ObjKind } from "../game/defs";
import type { Result } from "../game/world";
import { audio } from "../game/audio";
import { Btn, Glass, IconBtn, Star, condText, lt, tr } from "./ui";

export interface HudState { score: number; time: number; total: number; coins: number; combo: number; comboK: number; started: boolean; adrift: number; phase: string; conds: boolean[][] }
export interface Floater { id: number; x: number; y: number; text: string; color: string; size: number }

export function Hud({ hud, lv, loadout, armed, onArm, onPause, hint, floaters }: { hud: HudState; lv: LevelDef; loadout: ObjKind[]; armed: ObjKind | null; onArm: (k: ObjKind | null) => void; onPause: () => void; hint: string | null; floaters: Floater[] }) {
  const max = Math.max(...lv.stars.flat().filter((c) => c.k === "score").map((c) => (c as any).v), 1);
  const frac = Math.min(1, hud.score / max);
  const R = 19, C = 2 * Math.PI * R, tf = hud.time / hud.total;
  const low = hud.started && hud.time < 10 && hud.phase === "run";
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 px-3 pt-[max(12px,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2.5">
          <IconBtn label="pause" onClick={onPause}>❚❚</IconBtn>
          <div className="min-w-0 flex-1 rounded-2xl border border-white/20 bg-[#06303c]/50 px-3 pb-2 pt-1 backdrop-blur-md">
            <div className="flex items-baseline justify-between"><span className="text-2xl font-bold tabular-nums leading-tight">{hud.score}</span><span className="text-xs text-white/60">{tr("target", "mục tiêu")} {lv.minScore}</span></div>
            <div className="relative h-2.5 rounded-full bg-black/30">
              <div className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-amber-300 transition-[width] duration-300" style={{ width: `${frac * 100}%` }} />
              {lv.stars.map((cs, i) => { const sc = cs.find((c) => c.k === "score") as any; return sc ? <span key={i} className="absolute -top-[5px]" style={{ left: `calc(${(sc.v / max) * 100}% - 10px)` }}><Star on={hud.score >= sc.v} size={20} /></span> : null; })}
            </div>
          </div>
          <div className={`relative flex h-12 w-12 items-center justify-center ${low ? "animate-pulse" : ""}`}>
            <svg width="48" height="48" viewBox="0 0 48 48" className="-rotate-90"><circle cx="24" cy="24" r={R} fill="rgba(6,48,60,.55)" stroke="rgba(255,255,255,.2)" strokeWidth="5" /><circle cx="24" cy="24" r={R} fill="none" stroke={low ? "#ff6b6b" : "#7ef0dc"} strokeWidth="5" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - tf)} /></svg>
            <span className="absolute text-[13px] font-bold tabular-nums">{Math.ceil(hud.time)}</span>
          </div>
        </div>
        <div className="mt-2 flex gap-1.5">
          {lv.stars.map((cs, i) => {
            const ok = hud.conds[i]?.every(Boolean);
            return <div key={i} className={`flex min-w-0 flex-1 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] leading-5 backdrop-blur-sm transition ${ok ? "border-amber-300/80 bg-amber-300/25 text-amber-50" : "border-white/15 bg-black/20 text-white/70"}`}><span className="shrink-0 text-amber-300">{"★".repeat(i + 1)}</span><span className="truncate">{cs.map(condText).join(" + ")}</span></div>;
          })}
        </div>
        {hud.combo > 1 && (
          <div className="mx-auto mt-2 w-fit rounded-full bg-gradient-to-r from-orange-400 to-pink-500 px-4 py-1 text-lg font-bold shadow-lg pop-in" key={hud.combo}>
            COMBO ×{hud.combo}<div className="mt-0.5 h-1 rounded-full bg-white/80" style={{ width: `${hud.comboK * 100}%` }} />
          </div>
        )}
        {hint && <div key={hint} className="slide-down mx-auto mt-3 w-fit max-w-[88%] rounded-2xl bg-black/35 px-4 py-2 text-center text-[15px] backdrop-blur-md">{hint}</div>}
        {hud.phase === "settle" && <div className="slide-down mx-auto mt-3 w-fit rounded-full bg-amber-400/90 px-4 py-1 font-semibold text-[#4a2c00]">{tr("Time! Letting it settle…", "Hết giờ! Chờ nước lắng…")}</div>}
      </div>
      {hud.adrift > 0 && hud.phase === "run" && <div className="pointer-events-none absolute inset-x-0 bottom-28 mx-auto w-fit rounded-full bg-sky-400/85 px-4 py-1.5 text-sm font-semibold text-[#032b3a] backdrop-blur">🌊 {tr("Balls adrift — make waves to bring them back", "Bóng đang trôi — tạo sóng để kéo chúng về")} {Math.ceil(hud.adrift)}</div>}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end gap-2 px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        {loadout.length > 0 ? (
          <>
            <div className="mb-1 rounded-full border border-white/20 bg-[#06303c]/60 px-3 py-2 text-base font-bold tabular-nums backdrop-blur-md">🪙 {hud.coins}</div>
            <div className="flex flex-1 justify-end gap-2">
              {loadout.map((k) => {
                const d = OBJECTS[k], can = hud.coins >= d.cost && hud.phase === "run", on = armed === k;
                return (
                  <button key={k} disabled={!can && !on} onClick={() => { audio.init(); audio.play("ui"); onArm(on ? null : k); }} className={`pointer-events-auto relative flex h-[68px] w-[60px] flex-col items-center justify-center rounded-2xl border backdrop-blur-md transition active:scale-95 ${on ? "-translate-y-2 border-amber-300 bg-amber-300/35 shadow-[0_0_0_3px_#ffd24a77,0_10px_24px_rgba(0,0,0,.4)]" : "border-white/25 bg-[#06303c]/60"} ${!can && !on ? "opacity-40" : ""}`}>
                    <span className="text-[28px] leading-none">{d.emoji}</span>
                    <span className="mt-1 rounded-full bg-black/35 px-1.5 text-[11px] font-bold">🪙{d.cost}</span>
                  </button>
                );
              })}
            </div>
          </>
        ) : <div className="mx-auto mb-2 rounded-full bg-black/20 px-4 py-1.5 text-sm text-white/75 backdrop-blur-sm">{tr("Tap the water inside the buoys", "Chạm mặt nước trong vòng phao")}</div>}
      </div>
      {armed && <div className="pointer-events-none absolute inset-x-0 bottom-[96px] mx-auto w-fit rounded-full bg-amber-300 px-4 py-1 text-sm font-semibold text-[#4a2c00] shadow-lg slide-down">{OBJECTS[armed].emoji} {tr("Tap the water to drop", "Chạm mặt nước để thả")} · {lt(OBJECTS[armed].tip)}</div>}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {floaters.map((f) => <div key={f.id} className="floater" style={{ left: f.x, top: f.y, color: f.color, fontSize: f.size }}>{f.text}</div>)}
      </div>
    </>
  );
}

export function Pause({ onResume, onRestart, onQuit, onFinish, canFinish }: { onResume: () => void; onRestart: () => void; onQuit: () => void; onFinish: () => void; canFinish: boolean }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-[#021a24]/70 backdrop-blur-md fade-in">
      <Glass className="pop-in flex w-[82%] max-w-[340px] flex-col items-stretch gap-3 p-6 text-center">
        <h2 className="mb-1 text-3xl font-semibold">{tr("Paused", "Tạm dừng")}</h2>
        <Btn onClick={onResume}>▶ {tr("Resume", "Tiếp tục")}</Btn>
        <Btn v="teal" onClick={onRestart}>↻ {tr("Restart", "Chơi lại")}</Btn>
        {canFinish && <Btn v="ghost" sm onClick={onFinish}>🏁 {tr("Finish now", "Kết thúc ngay")}</Btn>}
        <Btn v="ghost" sm onClick={onQuit}>☰ {tr("Levels", "Chọn màn")}</Btn>
      </Glass>
    </div>
  );
}

function Count({ to }: { to: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0; const t0 = performance.now();
    const f = (n: number) => { const k = Math.min(1, (n - t0) / 900); setV(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{v}</>;
}

export function ResultView({ res, lv, idx, best, unlock, slotUp, hasNext, onNext, onReplay, onLevels }: { res: Result; lv: LevelDef; idx: number; best: boolean; unlock: ObjKind | null; slotUp: boolean; hasNext: boolean; onNext: () => void; onReplay: () => void; onLevels: () => void }) {
  useEffect(() => {
    audio.play(res.pass ? "win" : "fail");
    const ts: number[] = [];
    for (let i = 0; i < res.count; i++) ts.push(window.setTimeout(() => audio.play("star", { v: i }), 700 + i * 450));
    return () => ts.forEach(clearTimeout);
  }, [res]);
  const finale = res.pass && !hasNext;
  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-[#021a24]/75 py-6 backdrop-blur-md fade-in">
      <Glass className="pop-in my-auto w-[88%] max-w-[380px] p-5 text-center">
        <div className="text-xs uppercase tracking-[0.3em] text-cyan-200/70">{tr("Level", "Màn")} {idx + 1} · {lt(lv.name)}</div>
        <h2 className="mt-1 text-4xl font-bold">{finale ? tr("Stillwater!", "Mặt nước lặng!") : res.pass ? tr("Cleared!", "Hoàn thành!") : tr("So close…", "Suýt nữa…")}</h2>
        <div className="my-3 flex items-end justify-center gap-2">
          {[0, 1, 2].map((i) => <div key={i} className={i === 1 ? "-translate-y-3" : ""}><Star on={res.stars[i] && res.pass} size={i === 1 ? 70 : 56} anim delay={700 + i * 450} /></div>)}
        </div>
        <div className="text-5xl font-bold tabular-nums text-amber-200"><Count to={res.score} /></div>
        <div className="text-sm text-white/65">{tr("Needed", "Cần")} {lv.minScore}{best && res.pass && <span className="ml-2 rounded-full bg-amber-300 px-2 py-0.5 text-xs font-bold text-[#4a2c00]">{tr("NEW BEST", "KỶ LỤC")}</span>}</div>
        <div className="mt-3 space-y-1.5 text-left">
          {lv.stars.map((cs, i) => (
            <div key={i} className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm ${res.stars[i] ? "bg-emerald-400/20" : "bg-black/20 text-white/65"}`}>
              <span className="text-amber-300">{"★".repeat(i + 1)}</span><span className="flex-1">{cs.map(condText).join(" + ")}</span><span>{res.stars[i] ? "✓" : "–"}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex justify-center gap-4 text-xs text-white/70">
          <span>🫧 {res.stats.captured} {tr("banked", "thu")}</span><span>🔗 {res.stats.merges} {tr("merges", "hợp nhất")}</span><span>⇄ {res.stats.swaps}</span><span>💧 {res.stats.lost} {tr("lost", "mất")}</span>
        </div>
        {unlock && (
          <div className="pop-in mt-3 flex items-center gap-3 rounded-2xl border border-amber-300/60 bg-amber-300/15 p-3 text-left" style={{ animationDelay: "1.6s" }}>
            <span className="bob text-4xl">{OBJECTS[unlock].emoji}</span>
            <div><div className="text-xs font-bold uppercase tracking-widest text-amber-200">{tr("New object unlocked", "Mở khóa vật thể mới")}</div><div className="text-lg font-semibold leading-tight">{lt(OBJECTS[unlock].name)}</div><div className="text-xs text-white/75">{lt(OBJECTS[unlock].desc)}</div></div>
          </div>
        )}
        {slotUp && <div className="mt-2 rounded-xl bg-sky-400/20 px-3 py-1.5 text-sm">🎒 {tr("Loadout slot unlocked!", "Mở thêm một ô vật thể!")}</div>}
        {finale && <div className="mt-2 text-sm text-cyan-100">{tr("Chapter 01 complete. Breeze is coming…", "Hoàn thành Chương 01. Làn gió sắp tới…")}</div>}
        <div className="mt-4 flex flex-col gap-2.5">
          {res.pass && hasNext ? <Btn onClick={onNext}>{tr("Next level", "Màn kế tiếp")} ›</Btn> : null}
          <Btn v={res.pass ? "ghost" : "primary"} onClick={onReplay} sm={res.pass}>↻ {res.pass ? tr("Replay for stars", "Chơi lại lấy sao") : tr("Try again", "Thử lại")}</Btn>
          <Btn v="ghost" sm onClick={onLevels}>☰ {tr("Levels", "Chọn màn")}</Btn>
        </div>
      </Glass>
    </div>
  );
}
