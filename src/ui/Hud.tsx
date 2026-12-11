import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { game, LAB_WIND_LABELS, type Snap } from "../game";
import { ALL_LEVELS } from "../engine/levels";
import { OBJECTS, OBJ_ORDER, SAIL, TOOL_RULES, type ObjKind } from "../engine/defs";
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

/** Measure real occupied screen space, never a guessed HUD height.
 * Stable regions avoid moving the camera when a hint, combo or score changes. */
function useHudFraming(toyCount: number) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current;
    const stage = document.getElementById("stage");
    const head = el?.querySelector<HTMLElement>("[data-play-header]");
    const dock = el?.querySelector<HTMLElement>("[data-play-dock]");
    if (!el || !stage || !head || !dock) return;
    let pending = 0;
    const measure = () => {
      pending = 0;
      const a = stage.getBoundingClientRect();
      const h = head.getBoundingClientRect();
      const d = dock.getBoundingClientRect();
      if (a.width < 1 || a.height < 1) return;
      const rails = getComputedStyle(el).getPropertyValue("--hud-rails").trim() === "1";
      const px = (n: number) => Math.max(0, Math.ceil(n));
      game.setHudInsets(rails
        ? { left: px(h.right - a.left), right: px(a.right - d.left),
            top: px(Math.max(h.top, d.top) - a.top),
            bottom: px(a.bottom - Math.min(h.bottom, d.bottom)) + (toyCount ? 16 : 0) }
        : { left: 0, right: 0, top: px(h.bottom - a.top),
            bottom: px(a.bottom - d.top) + (toyCount ? 16 : 0) });
    };
    const schedule = () => { if (!pending) pending = requestAnimationFrame(measure); };
    const ro = new ResizeObserver(schedule);
    [stage, head, dock].forEach((node) => ro.observe(node));
    window.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("resize", schedule);
    measure();
    return () => {
      ro.disconnect();
      cancelAnimationFrame(pending);
      window.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("resize", schedule);
    };
  }, [toyCount]);
  return root;
}

export function Hud({ s }: { s: Snap }) {
  const lv = ALL_LEVELS[s.levelIndex];
  const score = useCountUp(s.score, 420);
  const [bump, setBump] = useState(0);
  const lastScore = useRef(0);
  const root = useHudFraming(s.selected.length);
  useEffect(() => {
    if (s.score > lastScore.current) setBump((b) => b + 1);
    lastScore.current = s.score;
  }, [s.score]);
  const lab = s.lab;
  const urgent = !lab && s.timeLeft < 10 && s.started && s.phase === "run";
  const target = lv?.minScore || 1;
  const t = game.tr;
  const doneCount = s.goals.filter((g) => g.done).length;
  const levelName = lab ? t("Water lab", "Nghịch nước") : `${String(s.levelIndex + 1).padStart(2, "0")} · ${game.lt(lv.name)}`;
  return (
    <div ref={root} className="play-hud">
      {s.adrift > 0 && s.phase === "run" && <div className="warn" />}
      <header className="hud-top" data-play-header>
        <div className="hud-row glass">
          <button className="icon-btn hud-back" data-hud-control aria-label={lab ? t("Back", "Quay lại") : t("Pause", "Tạm dừng")} onClick={() => lab ? game.go("home") : game.pause()}>
            {lab ? "‹" : <svg width="16" height="18" viewBox="0 0 16 18" aria-hidden="true"><rect x="1" y="1" width="5" height="16" rx="2" fill="currentColor" /><rect x="10" y="1" width="5" height="16" rx="2" fill="currentColor" /></svg>}
          </button>
          <div className="score-card">
            <div className="eyebrow level-name" title={levelName}>{levelName}</div>
            <div className="score-line">
              <span key={bump} className="score-num bump">{score}</span>
              {!lab && <small className="score-target">/ {target}</small>}
              {lab && <small className="score-target">{t("sandbox", "tự do")}</small>}
            </div>
            <div className={lab ? "bar lab-bar" : "bar"} aria-hidden="true">
              <i style={{ width: lab ? "100%" : `${Math.min(100, Math.max(0, s.score / target * 100))}%` }} />
            </div>
          </div>
          <div className={`timer ${urgent ? "urgent" : ""}`} aria-label={lab ? t("Unlimited time", "Không giới hạn thời gian") : `${Math.ceil(s.timeLeft)} ${t("seconds", "giây")}`}>
            <Ring frac={lab ? 1 : s.timeFrac} urgent={urgent} />
            <div><div className="t">{lab ? "∞" : Math.ceil(s.timeLeft)}</div><small>{lab ? "LAB" : t("SEC", "GIÂY")}</small></div>
          </div>
          {lab ? (
            <button className="hud-goals hud-reset" data-hud-control onClick={() => game.restart()} aria-label={t("Reset pond", "Làm mới ao")}><span aria-hidden="true">↻</span><small>{t("Reset", "Làm mới")}</small></button>
          ) : (
            <button className="hud-goals" data-hud-control onClick={() => game.pause()} aria-label={`${t("Objectives", "Mục tiêu")}: ${doneCount}/${s.goals.length}. ${t("Pause to see details", "Tạm dừng để xem chi tiết")}`}>
              <span className="hud-stars" aria-hidden="true">{s.goals.map((g, i) => <span key={i} className={g.done ? "on" : ""}>★</span>)}</span>
              <small>{t("Goals", "Mục tiêu")}</small>
            </button>
          )}
        </div>
        {s.movement && (
          <div key={s.movement.idx} className="movement-pill" aria-live="polite">
            {s.movement.label}
          </div>
        )}
      </header>
      <Dock s={s} />
    </div>
  );
}

/** A small compass for the air: where it blows, how hard, and (when the level allows) what is coming. */
function WindChip({ s }: { s: Snap }) {
  const w = s.wind;
  if (!w) return null;
  const t = game.tr;
  const len = 7 + Math.min(1, w.speed / 6) * 11;
  const label = { calm: t("calm", "lặng"), light: t("light", "nhẹ"), breeze: t("breeze", "gió"), strong: t("strong", "mạnh"), gale: t("gale", "bão") }[w.label];
  const soon = w.nextGust !== null && w.nextGust < 9;
  return (
    <div className={`windchip ${w.forecastOn ? "wide" : ""} ${soon ? "soon" : ""}`} role="img" aria-label={`${t("Wind", "Gió")}: ${label}${w.sheltered > 0.5 ? ", " + t("sheltered", "khuất gió") : ""}${w.nextGust !== null ? ", " + t("next gust in", "cơn giật tiếp theo sau") + " " + Math.ceil(w.nextGust) + "s" : ""}`}>
      <svg width="34" height="34" viewBox="-17 -17 34 34" aria-hidden="true">
        <circle r="15.5" fill="rgba(0,25,32,.34)" stroke="rgba(255,255,255,.2)" />
        <g style={{ transform: `rotate(${w.dir}rad)`, transition: "transform .5s cubic-bezier(.3,.8,.3,1)" }} opacity={w.speed < 0.3 ? 0.25 : 1}>
          <path d={`M ${-len / 2} 0 L ${len / 2 - 3} 0`} stroke="#bff6ff" strokeWidth={1.8 + Math.min(1.6, w.speed / 4)} strokeLinecap="round" />
          <path d={`M ${len / 2 + 1} 0 l -5 -4 l 0 8 z`} fill="#bff6ff" />
        </g>
        {w.sheltered > 0.5 && <circle r="15.5" fill="none" stroke="#7dffe0" strokeDasharray="2 3" opacity=".8" />}
      </svg>
      <div className="wc-text">
        <b>{label}</b>
        {w.forecastOn && (
          <span className="wc-bars" aria-hidden="true">
            {w.forecast.map((f, i) => <i key={i} className={i === 0 ? "now" : ""} style={{ height: `${12 + f * 88}%` }} />)}
          </span>
        )}
        {!w.forecastOn && <small>{w.sheltered > 0.5 ? t("shelter", "khuất") : `${w.speed.toFixed(1)}`}</small>}
      </div>
    </div>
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
  const warning = s.adrift > 0 && s.phase === "run";
  const hasToys = s.selected.length > 0;
  const hint = warning
    ? `${t("Balls drifting away!", "Bóng đang trôi mất!")} ${Math.ceil(s.adrift)}s`
    : s.hint || (hasToys ? t("Drag a toy onto the pond", "Kéo đồ chơi xuống ao") : t("Tap the water to guide the balls", "Chạm nước để dẫn bóng"));
  return (
    <footer className={`dock ${hasToys ? "has-toys" : "no-toys"}`} data-play-dock>
      <div className="dock-panel glass" data-tray={hasToys ? "" : undefined}>
        <div className="dock-meta">
          {s.lab && (
            <button
              className="lab-wind-btn"
              data-hud-control
              onClick={() => game.cycleLabWind()}
              aria-label={t("Switch lab wind preset", "Đổi chế độ gió")}
            >
              <span aria-hidden="true">≋</span>
              <b>{game.lt(LAB_WIND_LABELS[s.labWind] ?? LAB_WIND_LABELS[0])}</b>
            </button>
          )}
          {!s.lab && <WindChip s={s} />}
          {hasToys && <div key={flash} className={`purse ${flash ? "flash" : ""}`} aria-label={`${s.coins} ${t("coins", "xu")}`}><span className="coin" aria-hidden="true">◉</span><b>{s.coins}</b></div>}
          <div className={`hintbar ${hot ? "hot" : ""} ${warning ? "danger" : ""}`} title={hint}>
            <span className="hint-copy">{hint}</span>
            <span className={`dock-combo ${s.combo > 1 ? "active" : ""}`} aria-hidden={s.combo <= 1}>
              ×{s.combo > 1 ? s.combo : 1}<i><b style={{ width: `${s.comboFrac * 100}%` }} /></i>
            </span>
          </div>
          <button className="icon-btn dock-help" data-hud-control onClick={() => game.openGuide()} aria-label={t("Toy guide", "Cẩm nang đồ chơi")}>?</button>
        </div>
        {hasToys && (
          <div className={`items ${s.selected.length > 5 ? "many" : ""}`} style={{ "--toy-count": s.selected.length } as CSSProperties}>
            {s.selected.map((k) => {
              const def = OBJECTS[k];
              const poor = s.coins < def.cost;
              const cls = ["item", poor ? "poor" : "", s.armed === k ? "armed" : "", s.holding === k ? "holding" : ""].join(" ");
              return (
                <button key={k} className={cls} onPointerDown={(e) => { e.preventDefault(); game.beginHold(k, e, e.currentTarget); }} onContextMenu={(e) => e.preventDefault()} aria-label={`${game.lt(def.name)} · ${def.cost} ${t("coins", "xu")}`} aria-pressed={s.armed === k} title={game.lt(def.name)}>
                  <img src={toy(k)} alt="" draggable={false} />
                  <span className="nm">{game.lt(def.name)}</span>
                  <span className="cost">{def.cost}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </footer>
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
        <div className="pause-goals">
          <div className="eyebrow">{t("Level objectives", "Mục tiêu màn chơi")} · {s.goals.filter((g) => g.done).length}/{s.goals.length} ★</div>
          {s.goals.map((g, i) => (
            <div key={i} className={`goal-row ${g.done ? "done" : ""}`}>
              <span className="n">{i + 1}★</span>
              <span className="c">{g.conds.map((c, j) => <span key={j} className={c.done ? "ok" : ""}>{c.label}</span>)}</span>
            </div>
          ))}
          {s.hint && <p className="pause-hint">{s.hint}</p>}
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
          <div className="eyebrow">{r.pass ? (lv.finale ? t("Chapter 02 complete", "Hoàn thành Chương 02") : t("Level complete", "Hoàn thành màn")) : t("Not quite", "Chưa đạt")}</div>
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
              <div className="eyebrow" style={{ color: OBJECTS[r.unlocked].chapter === 2 ? "#7dffe0" : "#ffe27a" }}>
                {OBJECTS[r.unlocked].chapter === 2 ? t("Breeze toy unlocked", "Mở khoá đồ chơi gió mới") : t("New toy unlocked", "Mở khoá đồ chơi mới")}
              </div>
              <b style={{ fontSize: 18 }}>{game.lt(OBJECTS[r.unlocked].name)}</b>
              <div style={{ fontSize: 12, opacity: 0.85 }}>{game.lt(OBJECTS[r.unlocked].tip)}</div>
            </div>
          </div>
        )}
        {r.pass && lv.id === "2-4" && r.prevStars === 0 && (
          <div className="unlock breeze-unlock" style={{ textAlign: "left" }}>
            <span style={{ fontSize: 28, lineHeight: 1, padding: "0 8px" }}>🎒</span>
            <div>
              <div className="eyebrow" style={{ color: "#7dffe0" }}>{t("Toybox expanded", "Mở rộng hộp đồ chơi")}</div>
              <b style={{ fontSize: 16 }}>{t("6th loadout slot unlocked!", "Mở khoá ô mang đồ chơi thứ 6!")}</b>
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
    [t("Wind catch", "Hứng gió"), SAIL[k] < 0.2 ? t("steady", "vững") : SAIL[k] < 0.8 ? t("light", "ít") : t("sail", "như buồm")],
  ];
  if (rules.radius) facts.push([t("Radius", "Bán kính"), `${rules.radius}`]);
  if (rules.halfWidth) facts.push([t("Span", "Bề rộng"), `${(rules.halfWidth * 2).toFixed(1)}`]);
  if (rules.shelter) facts.push([t("Shelter", "Che gió"), `${Math.round(rules.shelter * 100)}%`]);
  if (rules.maxSpeed) facts.push([t("Peak reach", "Tốc độ tối đa"), `${rules.maxSpeed.toFixed(1)}`]);
  if (rules.windCut) facts.push([t("Drift cut", "Giảm trôi"), `-${Math.round(rules.windCut * 100)}%`]);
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
            {def.chapter === 2 && <span className="breeze-tag">BREEZE</span>}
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
          <br /><b>{t("In the wind", "Khi có gió")}:</b> {t(
            "light toys drift and curve in the air; pebbles and bowling balls fly true. The dotted ring already includes the wind. On the water, big balls resist the breeze and small ones sail away. A duck or sponge breaks the wind behind it.",
            "đồ nhẹ bị thổi lệch khi bay; đá cuội và bóng bowling bay thẳng. Vòng chấm đã tính cả gió. Trên mặt nước, bóng lớn chống gió tốt còn bóng nhỏ bị cuốn đi. Vịt hoặc bọt biển che gió cho vùng phía sau.",
          )}
        </div>
        <button className="btn-primary" onClick={() => game.closeGuide()}>{t("Got it", "Đã hiểu")}</button>
      </div>
    </div>
  );
}
