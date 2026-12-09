import { useCallback, useEffect, useRef, useState } from "react";
import { Engine } from "./render/engine";
import { World, type Ev, type Result } from "./game/world";
import { COLORS, L, type LevelDef, type ObjKind } from "./game/defs";
import { ALL_LEVELS } from "./game/levels";
import { audio } from "./game/audio";
import { loadSave, loadoutSlots, nextLevelIdx, unlockedObjects, writeSave, isCleared, type Save, type Settings } from "./game/save";
import { Home, LevelSelect, Brief, SettingsScreen } from "./ui/Screens";
import { Hud, Pause, ResultView, type Floater, type HudState } from "./ui/Hud";
import { lt, setLang, tr } from "./ui/ui";

type Screen = "home" | "levels" | "brief" | "play" | "settings";

const MENU: LevelDef = {
  id: "menu", name: L("", ""), zone: [{ t: "c", x: 0, z: 0, a: 4.6, b: 4.6, r: 0 }],
  balls: [{ x: -2, z: -1.5, c: 0, t: 1 }, { x: 2, z: -1, c: 1, t: 1 }, { x: 0.2, z: 1.8, c: 2, t: 2 }, { x: -2.4, z: 1.6, c: 3, t: 1 }, { x: 2.5, z: 2.4, c: 0, t: 1 }],
  holes: [], time: 999, budget: 0, objects: [], minScore: 0, stars: [[], [], []], hints: [], camZ: -0.4,
};
const emptyHud = (lv?: LevelDef): HudState => ({ score: 0, time: lv?.time ?? 0, total: lv?.time ?? 1, coins: lv?.budget ?? 0, combo: 0, comboK: 0, started: false, adrift: 0, phase: "run", conds: [] });

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const eng = useRef<Engine | null>(null);
  const worldRef = useRef<World | null>(null);
  const [save, setSaveS] = useState<Save>(loadSave);
  const [screen, setScreen] = useState<Screen>("home");
  const [idx, setIdx] = useState(0);
  const [loadout, setLoadout] = useState<ObjKind[]>([]);
  const [armed, setArmed] = useState<ObjKind | null>(null);
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState<HudState>(emptyHud());
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [res, setRes] = useState<{ r: Result; best: boolean; unlock: ObjKind | null; slotUp: boolean } | null>(null);
  const saveRef = useRef(save), screenRef = useRef(screen), armedRef = useRef(armed), idxRef = useRef(idx), endedRef = useRef(false), fid = useRef(1);
  saveRef.current = save; screenRef.current = screen; armedRef.current = armed; idxRef.current = idx;
  setLang(save.settings.lang);

  const setSave = useCallback((s: Save) => { saveRef.current = s; setSaveS(s); writeSave(s); }, []);
  const float = useCallback((e: Ev, text: string, color = "#fff", size = 22, dy = 0) => {
    const p = eng.current?.project(e.x, e.z); if (!p) return;
    const f = { id: fid.current++, x: p.x, y: p.y + dy, text, color, size };
    setFloaters((l) => [...l.slice(-8), f]);
    setTimeout(() => setFloaters((l) => l.filter((q) => q.id !== f.id)), 1300);
  }, []);
  const vib = (p: number | number[]) => { if (saveRef.current.settings.haptics) navigator.vibrate?.(p); };

  const showMenuWorld = useCallback(() => {
    const w = new World(MENU, true); worldRef.current = w; eng.current?.setShift(0); eng.current?.setWorld(w); eng.current?.setPaused(false);
  }, []);

  // ---------- engine lifecycle ----------
  useEffect(() => {
    const e = new Engine(host.current!); eng.current = e;
    e.onPointer = (x, z) => {
      audio.init();
      const w = worldRef.current; if (!w) return;
      const a = armedRef.current;
      if (screenRef.current === "play") { if (a) { if (w.drop(a, x, z)) setArmed(null); } else w.tap(x, z); }
      else if (screenRef.current === "home") w.tap(x, z);
    };
    e.onEvent = (ev) => {
      const col = ev.color !== undefined ? COLORS[ev.color].hex : "#fff";
      switch (ev.e) {
        case "tap": audio.play("tap"); audio.play("splash"); break;
        case "badtap": audio.play("badtap"); break;
        case "drop": audio.play("drop"); break;
        case "land": audio.play("land", { kind: ev.kind }); break;
        case "hit": audio.play("hit", { v: ev.s }); break;
        case "ring": audio.play("hit", { v: ev.s }); break;
        case "bonk": audio.play("bonk"); break;
        case "merge": audio.play("merge", { tier: ev.tier }); float(ev, `L${ev.tier}`, col, 28 + ev.tier * 3, -20); vib(18); break;
        case "swap": audio.play("swap"); float(ev, "⇄", "#ffffff", 30); vib(10); break;
        case "capture":
          if (ev.ok) { audio.play("capture", { combo: ev.combo, tier: ev.tier }); float(ev, `+${ev.pts}`, "#ffe066", 26 + ev.tier * 3); if (ev.combo > 1) float(ev, `×${ev.combo}`, "#ff9ec4", 24, -26); float(ev, `+${ev.coins}🪙`, "#fff6b0", 16, 24); vib(25); }
          else { audio.play("lost"); float(ev, "✕", "#ff8a8a", 30); vib([20, 40, 20]); }
          break;
        case "explode": audio.play("explode"); vib([30, 20, 30]); break;
        case "hop": audio.play("hop"); break;
        case "vanish": audio.play("splash"); break;
        case "drift": float(ev, tr("adrift", "trôi mất"), "#a8d8ff", 16); audio.play("lost"); break;
      }
    };
    (window as any).__ripple = { world: () => worldRef.current, engine: e };
    showMenuWorld();
    return () => e.dispose();
  }, [showMenuWorld, float]);

  // settings -> engines
  useEffect(() => { audio.setVolumes(save.settings.sfx, save.settings.music); eng.current?.setQuality(save.settings.quality); }, [save.settings.sfx, save.settings.music, save.settings.quality]);

  // menu pond refresh (merges would otherwise consume it)
  useEffect(() => {
    const id = setInterval(() => { if (screenRef.current === "home" || screenRef.current === "levels" || screenRef.current === "settings") { const w = worldRef.current; if (w?.sandbox && w.aliveBalls().length < 4) showMenuWorld(); } }, 4000);
    return () => clearInterval(id);
  }, [showMenuWorld]);

  // ---------- game flow ----------
  const finish = useCallback((w: World) => {
    const r = w.result!, lv = w.lv, s = saveRef.current;
    const old = s.levels[lv.id];
    const first = r.pass && !(old && old.stars > 0);
    const nextLv: Save = { ...s, levels: { ...s.levels } };
    if (r.pass) nextLv.levels[lv.id] = { stars: Math.max(old?.stars ?? 0, r.count), best: Math.max(old?.best ?? 0, r.score) };
    else if (old) nextLv.levels[lv.id] = old;
    setSave(nextLv);
    setRes({ r, best: r.score > (old?.best ?? 0), unlock: first && lv.unlocks ? lv.unlocks : null, slotUp: first && (lv.id === "1-4" || lv.id === "1-8") });
  }, [setSave]);

  useEffect(() => {
    if (screen !== "play") return;
    const id = setInterval(() => {
      const w = worldRef.current; if (!w || w.sandbox) return;
      setHud({
        score: w.score, time: w.timeLeft, total: w.lv.time, coins: w.coins, combo: w.combo, comboK: w.combo ? Math.max(0, 1 - (w.clock - w.lastCap) / 2.6) : 0,
        started: w.started, adrift: w.adrift, phase: w.phase, conds: w.lv.stars.map((cs) => cs.map((c) => w.evalCond(c))),
      });
      if (w.phase === "end" && !endedRef.current) { endedRef.current = true; setTimeout(() => { if (worldRef.current === w && screenRef.current === "play") finish(w); }, 1100); }
    }, 100);
    return () => clearInterval(id);
  }, [screen, finish]);

  const openBrief = (i: number) => {
    const lv = ALL_LEVELS[i], s = saveRef.current;
    const avail = lv.objects.filter((k) => unlockedObjects(s).includes(k)), slots = loadoutSlots(s);
    const pref = s.loadout.filter((k) => avail.includes(k));
    const fill = [...pref, ...avail.filter((k) => !pref.includes(k))].slice(0, slots);
    setLoadout(fill); setIdx(i); setRes(null);
    const w = new World(lv); worldRef.current = w;
    eng.current?.setWorld(w); eng.current?.setShift(3.6); eng.current?.setPaused(true);
    setHud(emptyHud(lv)); setScreen("brief");
  };
  const startLevel = () => {
    const lv = ALL_LEVELS[idxRef.current];
    setSave({ ...saveRef.current, loadout });
    const w = new World(lv);
    // the loadout chooses which objects can be bought this run
    w.lv = { ...lv, objects: loadout };
    worldRef.current = w; endedRef.current = false; setRes(null); setFloaters([]); setArmed(null); setPaused(false);
    eng.current!.setShift(0); eng.current!.setWorld(w); eng.current!.setPaused(false);
    setHud(emptyHud(w.lv)); setScreen("play");
  };
  const restart = () => { const lv = ALL_LEVELS[idxRef.current]; void lv; startLevel(); };
  const toLevels = () => { showMenuWorld(); setPaused(false); setRes(null); setScreen("levels"); };
  const goNext = () => { const n = idxRef.current + 1; if (n < ALL_LEVELS.length) openBrief(n); else toLevels(); };
  const lvNow = ALL_LEVELS[idx];
  const w = worldRef.current;

  const setSettings = (p: Partial<Settings>) => setSave({ ...saveRef.current, settings: { ...saveRef.current.settings, ...p } });
  const hint = screen === "play" && !paused && !res ? (!hud.started ? lvNow.hints[0] : lvNow.hints[1] && hud.total - hud.time < 7 ? lvNow.hints[1] : null) : null;

  return (
    <div className="fixed inset-0 flex justify-center bg-[#021219]">
      <div className="relative h-full w-full max-w-[520px] overflow-hidden shadow-[0_0_90px_rgba(0,0,0,.7)]" style={{ touchAction: "none" }}>
        <div ref={host} className="absolute inset-0" />
        {screen === "home" && <Home save={save} onPlay={() => openBrief(nextLevelIdx(save))} onLevels={() => setScreen("levels")} onSettings={() => setScreen("settings")} />}
        {screen === "levels" && <LevelSelect save={save} onBack={() => setScreen("home")} onPick={openBrief} />}
        {screen === "settings" && <SettingsScreen s={save.settings} set={setSettings} onBack={() => setScreen("home")} onReset={() => { localStorage.removeItem("ripple.revision2.save.v1"); setSave(loadSave()); }} />}
        {screen === "brief" && <Brief save={save} lv={lvNow} idx={idx} loadout={loadout} setLoadout={setLoadout} onStart={startLevel} onBack={toLevels} />}
        {screen === "play" && w && (
          <>
            <Hud hud={hud} lv={w.lv} loadout={loadout} armed={armed} onArm={setArmed} onPause={() => { setPaused(true); eng.current?.setPaused(true); }} hint={hint ? lt(hint) : null} floaters={floaters} />
            {paused && !res && <Pause onResume={() => { setPaused(false); eng.current?.setPaused(false); }} onRestart={restart} onQuit={toLevels} canFinish={hud.started && hud.phase === "run" && hud.score >= lvNow.minScore} onFinish={() => { w.finish(); setPaused(false); eng.current?.setPaused(false); }} />}
            {res && <ResultView res={res.r} lv={w.lv} idx={idx} best={res.best} unlock={res.unlock} slotUp={res.slotUp} hasNext={idx + 1 < ALL_LEVELS.length && isCleared(save, lvNow.id)} onNext={goNext} onReplay={restart} onLevels={toLevels} />}
          </>
        )}
      </div>
    </div>
  );
}
