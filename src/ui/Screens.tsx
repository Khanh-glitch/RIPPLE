import { game, type Snap } from "../game";
import { ALL_LEVELS } from "../engine/levels";
import { OBJECTS, type ObjKind } from "../engine/defs";
import { levelUnlocked, loadoutSlots, unlockedObjects, totalStars } from "../engine/save";
import { toy } from "./Hud";

const t = (en: string, vi: string) => game.tr(en, vi);
const Stars = ({ n, total = 3 }: { n: number; total?: number }) => (
  <span className="stars">{Array.from({ length: total }, (_, i) => <span key={i} className={i < n ? "on" : ""}>★</span>)}</span>
);

export function Home({ s }: { s: Snap }) {
  const ts = totalStars(s.save);
  const max = ALL_LEVELS.length * 3;
  const started = Object.keys(s.save.levels).length > 0;
  return (
    <div className="home">
      <div style={{ textAlign: "center" }}>
        <div className="eyebrow" style={{ marginBottom: 14, textShadow: "0 1px 8px rgba(0,40,50,.6)" }}>{t("Physics toybox · Chapter 01", "Hộp đồ chơi vật lý · Chương 01")}</div>
        <div className="logo">ripple<span>.</span></div>
        <div style={{ marginTop: 18, fontSize: 22, fontWeight: 600, textShadow: "0 2px 10px rgba(0,40,50,.7)" }}>{t("Stillwater", "Mặt nước tĩnh")}</div>
        <div style={{ opacity: .85, fontSize: 14, textShadow: "0 1px 8px rgba(0,40,50,.7)" }}>{t("The water is your only tool.", "Mỗi gợn sóng, một lời giải.")}</div>
      </div>
      <div className="stack" style={{ alignItems: "center", width: "100%" }}>
        <div className="progress-pill glass">
          <span style={{ color: "#ffd34d" }}>★</span> {ts} / {max}
          <span style={{ width: 70, height: 5, borderRadius: 9, background: "rgba(0,0,0,.35)", overflow: "hidden" }}>
            <i style={{ display: "block", height: "100%", width: `${(ts / max) * 100}%`, background: "linear-gradient(90deg,#5ff3d0,#ffe27a)" }} />
          </span>
        </div>
        <button className="btn-primary" style={{ minWidth: 230 }} onClick={() => game.continueGame()}>
          {started ? t("Continue", "Tiếp tục") : t("Play", "Bắt đầu")} <span style={{ fontSize: 18 }}>›</span>
        </button>
        <div className="tiles">
          <button className="tile glass" onClick={() => game.go("map")}><span className="ic">☰</span>{t("Levels", "Chọn màn")}</button>
          <button className="tile glass" onClick={() => game.startLab()}><span className="ic">≋</span>{t("Water lab", "Nghịch nước")}</button>
          <button className="tile glass" onClick={() => game.go("settings")}><span className="ic">⚙</span>{t("Settings", "Cài đặt")}</button>
        </div>
        <button className="btn-glass" style={{ opacity: .8, fontSize: 13 }} onClick={() => game.openGuide()}>{t("Meet the toys", "Làm quen đồ chơi")} ›</button>
      </div>
    </div>
  );
}

export function MapScreen({ s }: { s: Snap }) {
  const next = ALL_LEVELS.findIndex((l) => !(s.save.levels[l.id]?.stars > 0));
  return (
    <div className="sheet">
      <div className="head">
        <button className="icon-btn glass" onClick={() => game.go("home")}>‹</button>
        <div style={{ flex: 1 }}>
          <div className="eyebrow">{t("Chapter 01", "Chương 01")} · {totalStars(s.save)} ★</div>
          <div style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.1 }}>{t("Stillwater", "Mặt nước tĩnh")}</div>
        </div>
      </div>
      <div className="levels">
        {ALL_LEVELS.map((l, i) => {
          const un = levelUnlocked(s.save, i);
          const rec = s.save.levels[l.id];
          return (
            <button key={l.id} disabled={!un} className={`lvcard glass ${un ? "" : "locked"} ${i === next ? "current" : ""}`} onClick={() => game.openLevel(i)}>
              <span className="no">{String(i + 1).padStart(2, "0")}</span>
              <span className="nm">{game.lt(l.name)}</span>
              <small>{l.balls.length} {t("balls", "bóng")} · {l.time}s{l.unlocks ? ` · ${game.lt(OBJECTS[l.unlocks].name)}` : ""}</small>
              {un ? <Stars n={rec?.stars ?? 0} /> : <span className="lock"><svg width="16" height="18" viewBox="0 0 16 18" fill="none" stroke="#fff" strokeWidth="2"><rect x="2" y="8" width="12" height="9" rx="2.5" fill="rgba(255,255,255,.25)"/><path d="M4.5 8V5.5a3.5 3.5 0 017 0V8"/></svg></span>}
              {i === next && <span className="new">{t("NEXT", "TIẾP")}</span>}
            </button>
          );
        })}
        <div className="lvcard glass locked" style={{ gridColumn: "1 / -1", minHeight: 0, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 30 }}>≈</span>
          <div><div className="eyebrow">{t("Next chapter", "Chương kế tiếp")}</div><b>{t("Breeze — coming later", "Làn gió — sẽ có sau")}</b></div>
        </div>
      </div>
    </div>
  );
}

export function Brief({ s }: { s: Snap }) {
  const l = ALL_LEVELS[s.levelIndex];
  const avail = l.objects.filter((k) => unlockedObjects(s.save).includes(k));
  const slots = loadoutSlots(s.save);
  const req = l.stars.flat().filter((c) => c.k === "assist" || c.k === "object").map((c: any) => c.kind as ObjKind);
  const missing = req.filter((k) => !s.selected.includes(k));
  return (
    <>
      <button className="icon-btn glass" style={{ position: "absolute", left: 12, top: "calc(var(--sat) + 12px)" }} onClick={() => game.go("map")}>‹</button>
      <div className="brief">
        <div className="card glass-strong stack">
          <div>
            <div className="eyebrow">Stillwater / {String(s.levelIndex + 1).padStart(2, "0")}</div>
            <h2>{game.lt(l.name)}</h2>
            <div className="chips" style={{ marginTop: 8 }}>
              <span className="chip">⏱ {l.time}s</span>
              <span className="chip">● {l.balls.length} {t("balls", "bóng")}</span>
              <span className="chip">◉ {l.budget} {t("coins", "xu")}</span>
              <span className="chip">◎ {l.holes.length} {t("rings", "vòng")}</span>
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
                  <button key={k} className={s.selected.includes(k) ? "sel" : ""} onClick={() => game.toggleSelect(k)}>
                    {req.includes(k) && <span className="req">★</span>}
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
        <div><div className="eyebrow">RIPPLE / STILLWATER</div><div style={{ fontSize: 26, fontWeight: 700 }}>{t("Settings", "Cài đặt")}</div></div>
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
          <span style={{ fontSize: 13, opacity: .8, lineHeight: 1.4 }}>Revision 3 · {t("3D rigid bodies, buoyancy and impact splash over a shared heightfield simulation", "Vật thể 3D, lực đẩy nổi và bắn nước theo va chạm trên mô phỏng mặt nước chung")} · WebGL2 · Offline · {s.fps} fps</span>
        </div>
        <button className="btn-danger" onClick={() => { if (confirm(t("Reset all progress?", "Xóa toàn bộ tiến trình?"))) game.resetProgress(); }}>{t("Reset progress", "Xóa tiến trình")}</button>
      </div>
    </div>
  );
}
