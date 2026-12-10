import { useEffect, useRef, useState } from "react";
import { game, type Snap } from "../game";
import { ALL_LEVELS } from "../engine/levels";
import { OBJECTS, OBJ_ORDER, TOOL_RULES, type ObjKind } from "../engine/defs";
import { PHYS } from "../engine/world";
import { THUMBS } from "../render/renderer";

export const toy = (k: ObjKind) => THUMBS[k];

export function useCountUp(v: number, ms = 450) {
  const [d, setD] = useState(v);
  const from = useRef(v);
  useEffect(() => {
    const a = from.current,
      t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      setD(Math.round(a + (v - a) * e));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = v;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = v;
    };
  }, [v, ms]);
  return d;
}

function Ring({ frac, urgent }: { frac: number; urgent: boolean }) {
  const r = 27,
    c = 2 * Math.PI * r;
  return (
    <svg width="62" height="62" viewBox="0 0 62 62">
      <circle cx="31" cy="31" r={r} fill="none" stroke="rgba(0,25,32,.5)" strokeWidth="6" />
      <circle
        cx="31" cy="31" r={r} fill="none" strokeWidth="6" strokeLinecap="round"
        stroke={urgent ? "#ff6b7a" : "#7dffe0"} strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, frac)))}
        style={{ transition: "stroke-dashoffset .3s linear, stroke .3s", filter: `drop-shadow(0 0 5px ${urgent ? "#ff4d60" : "#4dffd7"})` }}
      />
    </svg>
  );
}

export function Hud({ s }: { s: Snap }) {
  const lv = ALL_LEVELS[s.levelIndex];
  const [open, setOpen] = useState(false);
  const score = useCountUp(s.score, 500);
  const [bump, setBump] = useState(0);
  const lastScore = useRef(0);
  useEffect(() => {
    if (s.score > lastScore.current) setBump((b) => b + 1);
    lastScore.current = s.score;
  }, [s.score]);
  const lab = s.lab;
  const urgent = !lab && s.timeLeft < 10 && s.started && s.phase === "run";
  const target = lv?.minScore || 1;
  const t = game.tr;
  const doneCount = s.goals.filter((g) => g.done).length;
  return (
    <>
      {s.adrift > 0 && s.phase === "run" && (
        <>
          <div className="warn" />
          <div className="warn-msg">{t("Balls are drifting away!", "Bóng đang trôi đi mất!")} {s.adrift.toFixed(0)}s</div>
        </>
      )}
      <div className="hud-top" style={{ zIndex: 6 }}>
        <div className="hud-row">
          <button className="icon-btn glass" aria-label="pause" onClick={() => (lab ? game.go("home") : game.pause())}>
            {lab ? "‹" : (
              <svg width="16" height="18" viewBox="0 0 16 18"><rect x="1" y="1" width="5" height="16" rx="2" fill="#fff" /><rect x="10" y="1" width="5" height="16" rx="2" fill="#fff" /></svg>
            )}
          </button>
          <div className="score-card glass">
            <div className="eyebrow" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {lab ? t("Water lab", "Phòng nghịch nước") : `${String(s.levelIndex + 1).padStart(2, "0")} · ${game.lt(lv.name)}`}
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <span key={bump} className="score-num bump">{score}</span>
              {!lab && <small style={{ opacity: .7, fontSize: 12 }}>/ {target} {t("target", "mục tiêu")}</small>}
              {lab && <small style={{ opacity: .7, fontSize: 12 }}>{t("sandbox", "tự do")}</small>}
            </div>
            {!lab && (
              <div className="bar">
                <i style={{ width: `${Math.min(100, (s.score / Math.max(target * 1.6, 1)) * 100)}%` }} />
                <b style={{ left: `${(target / (target * 1.6)) * 100}%` }} />
              </div>
            )}
          </div>
          <div className={`timer glass ${urgent ? "urgent" : ""}`}>
            <Ring frac={lab ? 1 : s.timeFrac} urgent={urgent} />
            <div>
              <div className="t">{lab ? "∞" : Math.ceil(s.timeLeft)}</div>
              <small>{lab ? "LAB" : t("SEC", "GIÂY")}</small>
            </div>
          </div>
        </div>
        {!lab ? (
          <div style={{ width: "100%", maxWidth: 560, display: "flex", flexDirection: "column", gap: 8 }}>
            <div className="goals-strip glass" onClick={() => setOpen((o) => !o)} role="button">
              {s.goals.map((g, i) => (
                <div key={i} className={`star-chip ${g.done ? "done" : ""}`} style={{ flex: 1 }}>
                  <span className="st">★</span>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{g.conds[0]?.label ?? ""}{g.conds.length > 1 ? ` +${g.conds.length - 1}` : ""}</span>
                </div>
              ))}
              <span style={{ opacity: .6, fontSize: 12, paddingRight: 2 }}>{open ? "▴" : "▾"}</span>
            </div>
            {open && (
              <div className="goal-list glass-strong">
                {s.goals.map((g, i) => (
                  <div key={i} className={`goal-row ${g.done ? "done" : ""}`}>
                    <span className="n">{i + 1}</span>
                    <span className="c">{g.conds.map((c, j) => <span key={j} className={c.done ? "ok" : ""}>{c.label}</span>)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn-glass glass" onClick={() => game.openGuide()}>{t("Toy guide", "Cẩm nang đồ chơi")}</button>
            <button className="btn-glass glass" onClick={() => game.restart()}>↻ {t("Reset pond", "Làm mới ao")}</button>
          </div>
        )}
        {!lab && doneCount > 0 && <span className="nopt" style={{ display: "none" }} />}
        {(!s.started || s.hint) && !s.holding && !s.armed && !s.commanding && !lab && s.phase === "run" && !s.intro && (
          <div className="coach glass" key={s.hint}>
            <span className="dot">?</span>
            <span>{s.hint}</span>
          </div>
        )}
      </div>
      <Dock s={s} />
    </>
  );
}

function Dock({ s }: { s: Snap }) {
  const t = game.tr;
  const prevCoins = useRef(s.coins);
  const [flash, setFlash] = useState(0);
  useEffect(() => {
    if (s.coins !== prevCoins.current) setFlash((f) => f + 1);
    prevCoins.current = s.coins;
  }, [s.coins]);
  const hot = !!(s.holding || s.armed || s.commanding);
  const showHint = s.holding || s.armed || s.commanding || s.lab || (s.started && s.selected.length > 0);
  return (
    <div className="dock">
      {s.combo > 1 && (
        <div className="combo glass" style={{ bottom: 150 }}>
          <span className="x">×{s.combo}</span>
          <span className="meter"><i style={{ width: `${s.comboFrac * 100}%` }} /></span>
          <small style={{ opacity: .8, fontSize: 11 }}>COMBO</small>
        </div>
      )}
      {showHint && <div className={`hintbar glass ${hot ? "hot" : ""}`}>{s.hint || t("Drag a toy onto the pond", "Kéo đồ chơi thả xuống ao")}</div>}
      <div className="tray glass" data-tray>
        <div key={flash} className={`purse ${flash ? "flash" : ""}`}>
          <span className="coin">◉</span>
          <b>{s.coins}</b>
        </div>
        {s.selected.length ? (
          <div className={`items ${s.selected.length > 5 ? "many" : ""}`}>
            {s.selected.map((k) => {
              const def = OBJECTS[k];
              const poor = s.coins < def.cost;
              const cls = ["item", poor ? "poor" : "", s.armed === k ? "armed" : "", s.holding === k ? "holding" : ""].join(" ");
              return (
                <button key={k} className={cls} onPointerDown={(e) => { e.preventDefault(); game.beginHold(k, e, e.currentTarget); }} onContextMenu={(e) => e.preventDefault()} aria-label={game.lt(def.name)}>
                  <img src={toy(k)} alt="" draggable={false} />
                  <span className="nm">{game.lt(def.name)}</span>
                  <span className="cost">{def.cost}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="freehint">{t("No toys in this level: the water is your only tool.", "Màn này không có đồ chơi: nước là công cụ duy nhất.")}</div>
        )}
        <button className="icon-btn glass" style={{ alignSelf: "center", width: 40, height: 40, flex: "none" }} onClick={() => game.openGuide()} aria-label="guide">?</button>
      </div>
    </div>
  );
}

export function PauseCard({ s }: { s: Snap }) {
  const t = game.tr;
  const lv = ALL_LEVELS[s.levelIndex];
  return (
    <div className="scrim">
      <div className="card glass-strong stack">
        <div>
          <div className="eyebrow">{t("Paused", "Tạm dừng")}</div>
          <h2>{game.lt(lv.name)}</h2>
        </div>
        <button className="btn-primary" onClick={() => game.resume()}>▶ {t("Resume", "Tiếp tục")}</button>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <button className="btn-glass glass" onClick={() => game.restart()}>↻ {t("Restart", "Chơi lại")}</button>
          <button className="btn-glass glass" onClick={() => game.openGuide()}>? {t("Toy guide", "Cẩm nang")}</button>
          <button className="btn-glass glass" onClick={() => game.go("settings")}>⚙ {t("Settings", "Cài đặt")}</button>
          <button className="btn-glass glass" onClick={() => game.quit()}>☰ {t("Levels", "Chọn màn")}</button>
        </div>
      </div>
    </div>
  );
}

export function ResultCard({ s }: { s: Snap }) {
  const r = s.result!;
  const t = game.tr;
  const lv = ALL_LEVELS[s.levelIndex];
  const score = useCountUp(r.score, 900);
  const hasNext = s.levelIndex < ALL_LEVELS.length - 1;
  return (
    <div className="scrim">
      <div className="card glass-strong stack" style={{ textAlign: "center" }}>
        <div>
          <div className="eyebrow">{r.pass ? t("Level complete", "Hoàn thành màn") : t("Not quite", "Chưa đạt")}</div>
          <h2>{game.lt(lv.name)}</h2>
        </div>
        <div className="bigstars">
          {[0, 1, 2].map((i) => (
            <span key={i} className={`bigstar ${r.stars[i] && r.pass ? "on" : ""}`} style={{ animationDelay: `${0.45 + i * 0.38}s` }}>★</span>
          ))}
        </div>
        <div>
          <div style={{ fontSize: 54, fontWeight: 700, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{score}</div>
          <div className="eyebrow" style={{ marginTop: 4 }}>{t("points", "điểm")} · {t("target", "mục tiêu")} {lv.minScore}{r.newBest && r.pass ? " · ★ " + t("new best", "kỷ lục mới") : ""}</div>
        </div>
        <div className="stat-grid">
          <div className="stat"><b>{r.stats.captured}</b><span>{t("banked", "thu được")}</span></div>
          <div className="stat"><b>{r.stats.merges}</b><span>{t("merges", "ghép")}</span></div>
          <div className="stat"><b>×{r.stats.maxCombo}</b><span>combo</span></div>
        </div>
        {r.unlocked && (
          <div className="unlock" style={{ textAlign: "left" }}>
            <img src={toy(r.unlocked)} alt="" />
            <div>
              <div className="eyebrow" style={{ color: "#ffe27a" }}>{t("New toy unlocked", "Mở khoá đồ chơi mới")}</div>
              <b style={{ fontSize: 18 }}>{game.lt(OBJECTS[r.unlocked].name)}</b>
            </div>
          </div>
        )}
        {!r.pass && <div style={{ opacity: .8, fontSize: 14 }}>{t(`Reach ${lv.minScore} points to clear this level.`, `Đạt ${lv.minScore} điểm để qua màn.`)}</div>}
        {r.pass && hasNext ? (
          <button className="btn-primary" onClick={() => game.nextLevel()}>{t("Next level", "Màn tiếp")} ›</button>
        ) : (
          <button className="btn-primary" onClick={() => game.restart()}>↻ {t("Try again", "Thử lại")}</button>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {r.pass && hasNext ? <button className="btn-glass glass" onClick={() => game.restart()}>↻ {t("Replay", "Chơi lại")}</button> : <span />}
          <button className="btn-glass glass" style={r.pass && hasNext ? {} : { gridColumn: "1 / span 2" }} onClick={() => game.quit()}>☰ {t("Levels", "Chọn màn")}</button>
        </div>
      </div>
    </div>
  );
}

export function GuideCard({ s }: { s: Snap }) {
  const t = game.tr;
  const [k, setK] = useState<ObjKind>(game.guideKind ?? "pebble");
  const def = OBJECTS[k];
  const P = PHYS[k];
  const unlocked = s.lab || OBJ_ORDER.includes(k);
  const rules = TOOL_RULES[k] as Record<string, number>;
  const facts: [string, string][] = [
    [t("Cost", "Giá"), `${def.cost} ◉`],
    [t("Mass", "Khối lượng"), `${P.mass.toFixed(1)}`],
    [t("Air drag", "Cản gió"), P.air > 0.6 ? t("floaty", "bay lơ lửng") : P.air > 0.2 ? t("light", "nhẹ") : t("falls fast", "rơi nhanh")],
    [t("Splash", "Độ bắn"), `${Math.round(P.splash * 100)}%`],
  ];
  if (rules.radius) facts.push([t("Radius", "Bán kính"), `${rules.radius}`]);
  if (rules.fuse) facts.push([t("Fuse", "Ngòi"), `${rules.fuse}s`]);
  if (rules.life) facts.push([t("Lifetime", "Thời gian sống"), `${rules.life}s`]);
  return (
    <div className="scrim">
      <div className="card glass-strong stack">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div className="eyebrow">{t("Toy guide", "Cẩm nang đồ chơi")}</div>
          <button className="icon-btn glass" style={{ width: 36, height: 36 }} onClick={() => game.closeGuide()}>✕</button>
        </div>
        <div className="guide-tabs">
          {OBJ_ORDER.map((o) => (
            <button key={o} className={o === k ? "on" : ""} onClick={() => setK(o)}><img src={toy(o)} alt="" /></button>
          ))}
        </div>
        <div className="guide-hero">
          <img src={toy(k)} alt="" />
          <div>
            <h2 style={{ margin: 0 }}>{game.lt(def.name)}</h2>
            <div className="eyebrow">{game.lt(def.tip)}</div>
          </div>
        </div>
        <p style={{ margin: 0, lineHeight: 1.4, opacity: .92, fontSize: 15 }}>{game.lt(def.desc)}</p>
        <div className="phys-row">{facts.map(([a, b]) => <span className="chip" key={a}>{a} <b>{b}</b></span>)}</div>
        <div className="glass" style={{ borderRadius: 18, padding: "10px 14px", fontSize: 13, lineHeight: 1.4 }}>
          <b>{t("How to throw", "Cách ném")}:</b> {t(
            "press a toy in the tray and drag it over the pond. It swings in your hand, and the dotted ring shows exactly where it will land. Fling fast to throw it further; release over the tray to cancel. Heavier toys make bigger splashes.",
            "nhấn giữ đồ chơi trong khay rồi kéo lên ao. Nó đung đưa theo tay bạn, vòng chấm cho biết chính xác điểm rơi. Vẩy nhanh để ném xa hơn; thả lên khay để huỷ. Vật càng nặng, nước bắn càng mạnh.",
          )}
          {!unlocked && ""}
        </div>
        <button className="btn-primary" onClick={() => game.closeGuide()}>{t("Got it", "Đã hiểu")}</button>
      </div>
    </div>
  );
}
