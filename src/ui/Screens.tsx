import { useLayoutEffect, useRef } from "react";
import { game, type Snap } from "../game";
import { bootLogoUrl } from "../boot";
import { ALL_LEVELS, CHAPTERS, chapterOf } from "../engine/levels";
import { OBJECTS, type ObjKind } from "../engine/defs";
import { levelUnlocked, loadoutSlots, unlockedForLevel, totalStars, nextLevelIdx } from "../engine/save";
import { toy } from "./Hud";

const t = (en: string, vi: string) => game.tr(en, vi);
const Stars = ({ n, total = 3 }: { n: number; total?: number }) => (
  <span className="stars">{Array.from({ length: total }, (_, i) => <span key={i} className={i < n ? "on" : ""}>★</span>)}</span>
);

/** Home composition uses the same measured safe rectangle as the play HUD. */
function useHomeFraming() {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current;
    const stage = document.getElementById("stage");
    const brand = el?.querySelector<HTMLElement>("[data-home-brand]");
    const actions = el?.querySelector<HTMLElement>("[data-home-actions]");
    if (!el || !stage || !brand || !actions) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const a = stage.getBoundingClientRect(), b = brand.getBoundingClientRect(), c = actions.getBoundingClientRect();
      if (!a.width || !a.height) return;
      const rails = getComputedStyle(el).getPropertyValue("--home-rails").trim() === "1";
      const px = (n: number) => Math.max(0, Math.ceil(n));
      game.setHomeInsets(rails
        ? { left: px(b.right - a.left), right: px(a.right - c.left), top: 0, bottom: 0 }
        : { top: px(b.bottom - a.top), bottom: px(a.bottom - c.top), left: 0, right: 0 });
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(measure); };
    const observer = new ResizeObserver(schedule);
    [stage, brand, actions].forEach((node) => observer.observe(node));
    window.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("resize", schedule);
    measure();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("resize", schedule);
    };
  }, []);
  return root;
}

function HomeIcon({ kind }: { kind: "levels" | "lab" | "settings" | "guide" }) {
  return (
    <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === "levels" && <><rect x="3" y="4" width="7" height="7" rx="2" /><rect x="14" y="4" width="7" height="7" rx="2" /><rect x="3" y="15" width="7" height="6" rx="2" /><rect x="14" y="15" width="7" height="6" rx="2" /></>}
      {kind === "lab" && <><path d="M3 9c2.8-3.5 6.2-3.5 9 0s6.2 3.5 9 0M3 15c2.8-3.5 6.2-3.5 9 0s6.2 3.5 9 0" /></>}
      {kind === "settings" && <><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="8" cy="6" r="2" fill="#14505b" /><circle cx="15" cy="12" r="2" fill="#14505b" /><circle cx="10" cy="18" r="2" fill="#14505b" /></>}
      {kind === "guide" && <><path d="M4 5c3.2-1 5.8-.4 8 1.5C14.2 4.6 16.8 4 20 5v14c-3.2-1-5.8-.4-8 1.5C9.8 18.6 7.2 18 4 19zM12 6.5v14" /></>}
    </svg>
  );
}

export function Home({ s }: { s: Snap }) {
  const root = useHomeFraming();
  const ts = totalStars(s.save);
  const max = ALL_LEVELS.length * 3;
  const started = Object.keys(s.save.levels).length > 0;
  const edition = chapterOf(nextLevelIdx(s.save)).chapter;
  const nav = [
    { kind: "levels" as const, title: t("Levels", "Chọn màn"), run: () => game.go("map") },
    { kind: "lab" as const, title: t("Water lab", "Nghịch nước"), run: () => game.startLab() },
    { kind: "settings" as const, title: t("Settings", "Cài đặt"), run: () => game.go("settings") },
    { kind: "guide" as const, title: t("Toy guide", "Cẩm nang"), run: () => game.openGuide() },
  ];
  return (
    <div ref={root} className="home">
      <header className="home-brand" data-home-brand>
        <div className="home-edition">{edition.name.en.toUpperCase()} <span>·</span> {String(edition.id).padStart(2, "0")}</div>
        <img className="home-logo" src={bootLogoUrl} width="800" height="408" alt="RIPPLE" draggable={false} />
        <div className="home-tagline">{t("Every ripple, a possibility.", "Mỗi gợn sóng, một lời giải.")}</div>
      </header>
      <footer className="home-actions" data-home-actions>
        <button className="btn-primary home-launch" onClick={() => game.continueGame()}>
          <span className="home-launch-title"><svg width="15" height="18" viewBox="0 0 15 18" aria-hidden="true"><path fill="currentColor" d="M2 1.5 13 9 2 16.5z" /></svg>{started ? t("Continue", "Tiếp tục") : t("Play", "Bắt đầu")}</span>
          <span className="home-progress" aria-label={`${ts}/${max} ${t("stars", "sao")}`}>
            <span>★ {ts}/{max}</span><i><b style={{ width: `${Math.min(100, ts / max * 100)}%` }} /></i>
          </span>
        </button>
        <nav className="home-nav glass" aria-label={t("Main menu", "Menu chính")}>
          {nav.map(({kind, title, run}) => (
            <button key={kind} className="home-link" onClick={run}><HomeIcon kind={kind} /><span>{title}</span></button>
          ))}
        </nav>
      </footer>
    </div>
  );
}

export function MapScreen({ s }: { s: Snap }) {
  const next = ALL_LEVELS.findIndex((l) => !(s.save.levels[l.id]?.stars > 0));
  let offset = 0;
  return (
    <div className="sheet">
      <div className="head">
        <button className="icon-btn glass" onClick={() => game.go("home")}>‹</button>
        <div style={{ flex: 1 }}>
          <div className="eyebrow">{t("Campaign", "Chiến dịch")} · {totalStars(s.save)} / {ALL_LEVELS.length * 3} ★</div>
          <div style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.1 }}>{t("Levels", "Chọn màn")}</div>
        </div>
      </div>
      <div className="levels">
        {CHAPTERS.map((c) => {
          const base = offset;
          offset += c.levels.length;
          const open = c.levels.length > 0 && levelUnlocked(s.save, base);
          return (
            <div key={c.id} className="chapter-block">
              <div className={`chapter-head ${open ? "" : "off"}`}>
                <div className="chapter-head-row">
                  <div>
                    <span className="eyebrow">{t("Chapter", "Chương")} {String(c.id).padStart(2, "0")}</span>
                    <b style={{ display: "block" }}>{game.lt(c.name)}</b>
                    <small>{c.levels.length ? (open ? game.lt(c.tagline) : t("Clear Stillwater to open", "Hoàn thành Mặt nước tĩnh để mở")) : t("Coming later", "Sẽ có sau")}</small>
                  </div>
                  {c.id === 2 && !open && (
                    <button className="breeze-open-btn glass" onClick={() => game.openBreeze()}>
                      {t("Explore Breeze", "Mở Chương 02")} ›
                    </button>
                  )}
                </div>
              </div>
              {c.levels.length > 0 && (
                <div className="levels-grid">
                  {c.levels.map((l, k) => {
                    const i = base + k;
                    const un = levelUnlocked(s.save, i);
                    const rec = s.save.levels[l.id];
                    return (
                      <button key={l.id} disabled={!un} className={`lvcard glass ${un ? "" : "locked"} ${i === next ? "current" : ""} ${c.mood ?? ""}`} onClick={() => game.openLevel(i)}>
                        <span className="no">{String(i + 1).padStart(2, "0")}</span>
                        <span className="nm">{game.lt(l.name)}</span>
                        <small>{l.gifts && l.objects.length === 0 ? t("parachutes", "nhảy dù") : `${l.balls.length} ${t("balls", "bóng")}`} · {l.time}s{l.unlocks ? ` · ${game.lt(OBJECTS[l.unlocks].name)}` : ""}</small>
                        {un ? <Stars n={rec?.stars ?? 0} /> : <span className="lock"><svg width="16" height="18" viewBox="0 0 16 18" fill="none" stroke="#fff" strokeWidth="2"><rect x="2" y="8" width="12" height="9" rx="2.5" fill="rgba(255,255,255,.25)"/><path d="M4.5 8V5.5a3.5 3.5 0 017 0V8"/></svg></span>}
                        {i === next && <span className="new">{t("NEXT", "TIẾP")}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Brief({ s }: { s: Snap }) {
  const l = ALL_LEVELS[s.levelIndex];
  const avail = l.objects.filter((k) => unlockedForLevel(s.save, s.levelIndex).includes(k));
  const slots = loadoutSlots(s.save);
  // Wind assistance is a level goal, not a toy that can be equipped.
  // Narrow the condition before reading kind; never cast an assist to ObjKind.
  const req: ObjKind[] = l.stars.flat().flatMap((c) => {
    if (c.k === "object") return [c.kind];
    if (c.k === "assist" && c.kind !== "wind") return [c.kind];
    return [];
  });
  const missing = req.filter((k) => !s.selected.includes(k));
  return (
    <>
      <button className="icon-btn glass" style={{ position: "absolute", left: 12, top: "calc(var(--sat) + 12px)" }} onClick={() => game.go("map")}>‹</button>
      <div className="brief">
        <div className="card glass-strong stack">
          <div>
            <div className="eyebrow">{game.lt(chapterOf(s.levelIndex).chapter.name)} / {String(s.levelIndex + 1).padStart(2, "0")}</div>
            <h2>{game.lt(l.name)}</h2>
            <div className="chips" style={{ marginTop: 8 }}>
              <span className="chip">⏱ {l.time}s</span>
              <span className="chip">● {l.balls.length} {t("balls", "bóng")}</span>
              <span className="chip">◉ {l.budget} {t("coins", "xu")}</span>
              <span className="chip">◎ {l.holes.length} {t("rings", "vòng")}</span>
              {l.wind && <span className="chip breeze-chip">≋ {l.wind.forecast ? t("Forecast", "Có dự báo") : t("Live wind", "Gió động")}</span>}
              {l.terrain?.some((tr) => tr.kind === "driftwood") && <span className="chip breeze-chip">{t("Driftwood", "Gỗ trôi")}</span>}
            </div>
          </div>
          <p style={{ margin: 0, opacity: .9, fontSize: 14, lineHeight: 1.35 }}>{game.lt(l.hints[0])}</p>
          <div className="stack" style={{ gap: 6 }}>
            {l.stars.map((cs, i) => (
              <div key={i} className="set-row" style={{ padding: "8px 12px", fontSize: 13 }}>
                <span style={{ color: "#ffd34d", fontWeight: 700 }}>{"★".repeat(i + 1)}</span>
                <span style={{ flex: 1, textAlign: "right" }}>{cs.map((c) => game.condLabel(c)).join(" · ")}</span>
              </div>
            ))}
          </div>
          {avail.length > 0 && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span className="eyebrow">{t("Toybox", "Hộp đồ chơi")} {s.selected.length}/{slots}</span>
                <span className="eyebrow">{l.budget} ◉</span>
              </div>
              <div className="tool-pick">
                {avail.map((k) => (
                  <button key={k} className={`${s.selected.includes(k) ? "sel" : ""} ${OBJECTS[k].chapter === 2 ? "breeze-tool" : ""}`} onClick={() => game.toggleSelect(k)}>
                    {req.includes(k) && <span className="req">★</span>}
                    {OBJECTS[k].chapter === 2 && <span className="req" style={{ left: "auto", right: 6, color: "#7dffe0", fontSize: 10 }}>≋</span>}
                    <img src={toy(k)} alt="" />
                    <b style={{ fontSize: 13 }}>{game.lt(OBJECTS[k].name)}</b>
                    <small>{OBJECTS[k].cost} ◉ · {game.lt(OBJECTS[k].tip)}</small>
                  </button>
                ))}
              </div>
              {missing.length > 0 && <div className="chip" style={{ background: "rgba(255,194,26,.2)", borderColor: "#ffe27a" }}>★ {t("For 3 stars, equip", "Để đạt 3 sao, hãy mang")}: {missing.map((k) => game.lt(OBJECTS[k].name)).join(", ")}</div>}
            </>
          )}
          <button className="btn-primary" onClick={() => game.playCurrent()}>{t("Dive in", "Vào chơi")} ›</button>
        </div>
      </div>
    </>
  );
}

export function Settings({ s }: { s: Snap }) {
  const st = s.save.settings;
  return (
    <div className="sheet">
      <div className="head">
        <button className="icon-btn glass" onClick={() => (game.world.sandbox && !game.lab && s.levelIndex >= 0 && game.prevScreen === "play" ? game.go("home") : game.go("home"))}>‹</button>
        <div><div className="eyebrow">RIPPLE / STILLWATER · BREEZE</div><div style={{ fontSize: 26, fontWeight: 700 }}>{t("Settings", "Cài đặt")}</div></div>
      </div>
      <div className="stack" style={{ width: "min(560px,100%)", overflowY: "auto" }}>
        <label className="set-row">{t("Sound effects", "Hiệu ứng âm thanh")}<input type="range" min="0" max="1" step=".05" value={st.sfx} onChange={(e) => game.setSetting("sfx", +e.target.value)} /></label>
        <label className="set-row">{t("Ambience", "Âm thanh nền")}<input type="range" min="0" max="1" step=".05" value={st.music} onChange={(e) => game.setSetting("music", +e.target.value)} /></label>
        <div className="set-row">{t("Language", "Ngôn ngữ")}
          <span className="seg">{(["vi", "en"] as const).map((l) => <button key={l} className={st.lang === l ? "on" : ""} onClick={() => game.setSetting("lang", l)}>{l === "vi" ? "Tiếng Việt" : "English"}</button>)}</span>
        </div>
        <div className="set-row">{t("Graphics", "Đồ họa")}
          <span className="seg">{(["auto", "high", "low"] as const).map((q) => <button key={q} className={st.quality === q ? "on" : ""} onClick={() => game.setSetting("quality", q)}>{q}</button>)}</span>
        </div>
        <div className="set-row">{t("Haptics", "Rung")}<button className={`switch ${st.haptics ? "on" : ""}`} onClick={() => game.setSetting("haptics", !st.haptics)} aria-label="haptics" /></div>
        <div className="set-row" style={{ flexDirection: "column", alignItems: "flex-start", gap: 6 }}>
          <b>{t("About this build", "Về phiên bản này")}</b>
          <span style={{ fontSize: 13, opacity: .8, lineHeight: 1.4 }}>Revision 5 · {t("one heightfield driven by a shared aerodynamic wind field: cat's-paw chop, Venturi throats, 3D botanical water garden, drifting cedar logs, 3D silk parachutes, and wind-powered toys (Windbreak, Sailboat, Drift Anchor)", "một mặt nước duy nhất vận hành cùng trường gió khí động lực: gợn cat's-paw, khe Venturi, vườn nước thực vật 3D, gỗ tuyết tùng trôi, dù lụa 3D 10 múi và bộ đồ chơi gió mới (Phao chắn gió, Thuyền buồm, Neo nước)")} · WebGL2 · Offline · {s.fps} fps</span>
        </div>
        <button className="btn-danger" onClick={() => { if (confirm(t("Reset all progress?", "Xóa toàn bộ tiến trình?"))) game.resetProgress(); }}>{t("Reset progress", "Xóa tiến trình")}</button>
      </div>
    </div>
  );
}
