// Runtime entry: UI, input, fixed-step simulation, rendering and audio.
const { World } = require("world"),
  { ALL_LEVELS } = require("levels"),
  {
    COLORS,
    OBJECTS,
    OBJ_ORDER,
    L,
    scoreOf,
    DT,
    COMBO_WINDOW,
  } = require("defs"),
  {
    loadSave,
    writeSave,
    levelUnlocked,
    loadoutSlots,
    unlockedObjects,
    totalStars,
    nextLevelIdx,
  } = require("save"),
  { audio } = require("audio"),
  { Renderer, CanvasRenderer } = require("renderer");
const { installToyDrag } = require("toy-drag");
const { rememberThrow } = require("toy-view");
const guideRules = require("guide"),
  { TOOL_TRIALS } = require("tool-trials");
let guide = null,
  trial = null;
const $ = (s) => document.querySelector(s),
  root = $("#shell"),
  ui = $("#ui"),
  fx = $("#fx");
let canvas = $("#pond");
let save = loadSave(),
  screen = "home",
  w,
  index = 0,
  selected = [],
  armed = null,
  commanding = null,
  commandPoint = null,
  paused = false,
  resultShown = false,
  renderer,
  last = performance.now(),
  clock = 0,
  lastHUD = 0,
  endAt = 0,
  replay = null,
  replayIdx = 0;
const tr = (en, vi) => (save.settings.lang === "vi" ? vi : en),
  lt = (t) => t[save.settings.lang],
  esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const MENU = {
  id: "menu",
  name: L("Stillwater", "Mặt nước tĩnh"),
  zone: [{ t: "c", x: 0, z: 0.2, a: 4.3, b: 4.3, r: 0 }],
  balls: [
    { x: -2.4, z: -1.3, c: 0, t: 1 },
    { x: 2.1, z: -0.3, c: 1, t: 2 },
    { x: -1.5, z: 2, c: 2, t: 1 },
    { x: 1.6, z: 2.7, c: 3, t: 1 },
  ],
  holes: [],
  time: 999,
  budget: 50,
  objects: OBJ_ORDER,
  minScore: 0,
  stars: [[], [], []],
  hints: [],
};
const label = (c) => {
  switch (c.k) {
    case "score":
      return tr(`${c.v} points`, `${c.v} điểm`);
    case "tier":
      return tr(`Bank tier ${c.v}+`, `Thu bóng cấp ${c.v}+`);
    case "combo":
      return `Combo ×${c.v}`;
    case "noloss":
      return tr("No loss", "Không mất bóng");
    case "budget":
      return tr(`Keep ${c.v} coins`, `Còn ${c.v} xu`);
    case "merges":
      return tr(`Merge ×${c.v}`, `Merge ×${c.v}`);
    case "swaps":
      return tr(`Swap ×${c.v}`, `Đổi màu ×${c.v}`);
    case "time":
      return tr(`${c.v}s remaining`, `Dư ${c.v} giây`);
    case "clear":
      return tr("Resolve all balls", "Xử lý hết bóng");
    case "object":
      return `${lt(OBJECTS[c.kind].name)} ×${c.v}`;
    case "assist":
      return tr(
        `${lt(OBJECTS[c.kind].name)} assist ×${c.v}`,
        `${lt(OBJECTS[c.kind].name)} hỗ trợ ×${c.v}`,
      );
    default:
      return "";
  }
};
const stars = (n, cls = "") =>
  `<span class="stars ${cls}" aria-label="${n}/3 stars">${[0, 1, 2].map((i) => `<span class="${i < n ? "lit" : ""}">★</span>`).join("")}</span>`;
const button = (a, t, cl = "", extra = "") =>
  `<button class="btn ${cl}" data-action="${a}" ${extra}>${t}</button>`;
const asset = (k) => window.RIPPLE_ASSETS[k === "pebble" ? "stone" : k];
const toyIcon = (k) =>
  asset(k)
    ? `<img class="toyicon" alt="" src="${asset(k)}">`
    : `<span class="toyemoji">${OBJECTS[k].emoji}</span>`;
const smallBadge = (t) => `<span class="pill">${t}</span>`;
function store() {
  writeSave(save);
}
function audioInit() {
  audio.setVolumes(save.settings.sfx, save.settings.music);
  if (save.settings.sfx > 0 || save.settings.music > 0) audio.init();
}
// Touch release is the audio activation gesture on iOS, including tray drags.
for (const event of ["touchend", "pointerup", "keydown"])
  document.addEventListener(event, audioInit, { capture: true, passive: true });
window.addEventListener("pageshow", () => audio.resume());
function setWorld(v) {
  w = v;
  endAt = 0;
  resultShown = false;
  replay = null;
  replayIdx = 0;
  fx.innerHTML = "";
  window.__ripple.world = () => w;
}
function scene(s) {
  toyDrag.cancel();
  screen = s;
  root.dataset.screen = s;
  paused = false;
  armed = null;
  commanding = null;
  commandPoint = null;
  renderUI();
}
function goHome() {
  setWorld(new World(MENU, true));
  scene("home");
}
const calmHome = matchMedia("(prefers-reduced-motion: reduce)");
const homeRipples = [
  [-2.75, -2.35, 0.22, 0.61],
  [2.4, 1.2, 0.24, 0.74],
  [-1.4, 2.6, 0.18, 0.62],
  [2.0, -1.7, 0.2, 0.57],
];
let idleWorld,
  idlePulse = 0,
  idleAt = 0;
function feedHomeWater(clock) {
  if (calmHome.matches || document.hidden) return;
  if (idleWorld !== w) {
    idleWorld = w;
    idlePulse = 0;
    idleAt = clock;
  }
  if (clock < idleAt) return;
  w.water.bump(...homeRipples[idlePulse++ % homeRipples.length]);
  idleAt = clock + 1.08 + (idlePulse % 3) * 0.17;
}
function toMap() {
  setWorld(new World(MENU, true));
  scene("map");
}
function selectLevel(i) {
  if (!levelUnlocked(save, i)) return;
  index = i;
  const lv = ALL_LEVELS[i];
  const avail = lv.objects.filter((k) => unlockedObjects(save).includes(k));
  const required = lv.stars
    .flat()
    .filter((c) => c.k === "assist" || c.k === "object")
    .map((c) => c.kind);
  selected = [
    ...new Set([
      ...required.filter((k) => avail.includes(k)),
      ...save.loadout.filter((k) => avail.includes(k)),
      ...avail,
    ]),
  ].slice(0, loadoutSlots(save));
  setWorld(new World(lv));
  scene("brief");
}
function start() {
  const lv = ALL_LEVELS[index];
  save.loadout = selected.slice();
  store();
  setWorld(new World({ ...lv, objects: selected.slice() }));
  scene("play");
  audioInit();
  if (index === 0 && !Object.keys(save.levels).length && !save.tutorial)
    showHowTo();
}
function sandbox() {
  selected = OBJ_ORDER.slice();
  setWorld(new World(MENU, true));
  scene("sandbox");
  audioInit();
}
function topbar(title, sub = "") {
  return `<div class="sheethead">${button("home", "‹", "icon")}<div><div class="eyebrow">${sub}</div><h2>${title}</h2></div></div>`;
}
function goals(lv, world = null) {
  return lv.stars
    .map(
      (cs, i) =>
        `<div class="goal ${world && cs.every((c) => world.evalCond(c)) ? "done" : ""}"><span class="goalnum">${i + 1}<b>★</b></span><span>${cs.map(label).join(" · ")}</span>${world ? `<span class="check">${cs.every((c) => world.evalCond(c)) ? "✓" : "○"}</span>` : ""}</div>`,
    )
    .join("");
}
function renderUI() {
  const l = ALL_LEVELS[index];
  ui.innerHTML = "";
  if (guide) {
    renderGuideUI();
    return;
  }
  if (screen === "home")
    ui.innerHTML = `<div class="homehero"><span class="eyebrow">PHYSICS TOYBOX · CHAPTER 01</span><h1>ripple<span>.</span></h1><p>${tr("Stillwater", "Mặt nước tĩnh")}</p><div class="fine">${tr("The water is your only tool.", "Mỗi gợn sóng, một lời giải.")}</div></div><div class="homefoot"><div class="homeprogress">${stars(Math.min(3, Math.floor(totalStars(save) / 11)))} <span>${totalStars(save)} / ${ALL_LEVELS.length * 3} ${tr("stars", "sao")}</span></div>${button("continue", `${Object.keys(save.levels).length ? tr("Continue", "Tiếp tục") : tr("Play", "Bắt đầu")} <span class="arrow" aria-hidden="true"></span>`, "primary hero")}<div class="homegrid">${button("map", tr("Chapter", "Chọn màn"))}${button("sandbox", tr("Water lab", "Nghịch nước"))}${button("settings", tr("Settings", "Cài đặt"))}</div><div class="fine small">${tr("A quiet surface. Endless reactions.", "Mặt nước yên, phản ứng bất tận.")}</div></div>`;
  else if (screen === "map")
    ui.innerHTML = `<section class="fullsheet">${topbar(tr("Stillwater", "Mặt nước tĩnh"), `CHAPTER 01 / ${totalStars(save)} ★`)}<div class="mapintro"><p>${tr("Eleven puzzles. Learn to listen to the water.", "Mười một câu đố. Học cách đọc mặt nước.")}</p>${smallBadge(tr("11 levels", "11 màn"))}</div><div class="maplist">${ALL_LEVELS.map(
      (v, i) => {
        const unlocked = levelUnlocked(save, i),
          rec = save.levels[v.id];
        return `<button class="levelcard ${unlocked ? "" : "locked"}" data-action="level:${i}" ${unlocked ? "" : "disabled"}><span class="levelno">${String(i + 1).padStart(2, "0")}</span><span class="levelname">${esc(lt(v.name))}<small>${v.balls.length} ${tr("balls", "bóng")} · ${v.time}s${v.unlocks ? " · " + lt(OBJECTS[v.unlocks].name) : ""}</small></span>${unlocked ? stars(rec?.stars || 0) : '<span class="lock">◇</span>'}</button>`;
      },
    ).join(
      "",
    )}</div><div class="chaptersoon"><span class="eyebrow">NEXT CHAPTER</span><h3>${tr("Breeze", "Làn gió")}</h3><p>${tr("Coming later", "Sẽ phát triển sau")}</p></div></section>`;
  else if (screen === "brief") {
    const avail = l.objects.filter((k) => unlockedObjects(save).includes(k));
    const req = l.stars
        .flat()
        .filter((c) => c.k === "assist" || c.k === "object")
        .map((c) => c.kind),
      missing = req.filter((k) => !selected.includes(k));
    ui.innerHTML = `<div class="briefback">${button("map", "‹", "icon")}</div><section class="bottomsheet"><div class="eyebrow">STILLWATER / ${String(index + 1).padStart(2, "0")}</div><h2>${esc(lt(l.name))}</h2><div class="meta">${smallBadge(l.time + "s")}${smallBadge(l.balls.length + " " + tr("balls", "bóng"))}${smallBadge(l.budget + " " + tr("coins", "xu"))}</div><p class="intro">${esc(lt(l.hints[0]))}</p><div class="goals">${goals(l)}</div>${avail.length ? `<div class="rowline"><span class="eyebrow">${tr("Loadout", "Hộp đồ chơi")} ${selected.length}/${loadoutSlots(save)}</span><span>${l.budget} ◉</span></div><div class="loadout">${avail.map((k) => `<button class="toolcard ${selected.includes(k) ? "selected" : ""}" data-action="select:${k}">${toyIcon(k)}<span><b>${lt(OBJECTS[k].name)}</b><small>${lt(OBJECTS[k].tip)}</small></span><em>${OBJECTS[k].cost} ◉</em>${req.includes(k) ? "<i>★</i>" : ""}</button>`).join("")}</div>${missing.length ? `<p class="notice">${tr("For three stars, equip", "Để đạt ba sao, hãy mang")} ${missing.map((k) => lt(OBJECTS[k].name)).join(", ")}.</p>` : ""}` : ""}${button("start", tr("Dive in", "Vào chơi") + ' <span class="arrow" aria-hidden="true"></span>', "primary wide")}</section>`;
  } else if (screen === "play" || screen === "sandbox") {
    const lab = screen === "sandbox";
    ui.innerHTML = `<header class="hud"><div class="hudmain">${button(trial ? "trialexit" : lab ? "home" : "pause", lab ? "‹" : "Ⅱ", "icon")}<div class="hudscore"><div class="eyebrow">${trial ? lt(TOOL_TRIALS[trial.index].title) : lab ? tr("Water lab", "Phòng nghịch nước") : `${String(index + 1).padStart(2, "0")} / ${esc(lt(l.name))}`}</div><div class="scoreline"><strong id="score">0</strong><small>${lab ? tr("Sandbox", "Tự do") : `/ ${l.minScore} ${tr("target", "mục tiêu")}`}</small></div><div class="progress"><div id="progressfill"></div></div></div><div class="timer"><span id="timer">${lab ? "∞" : l.time}</span><small>${lab ? "LAB" : "SEC"}</small></div></div><div class="hudsub"><div id="hudstars" class="hudgoals"></div>${lab && !trial ? button("trials", tr("Try toys", "Thử đồ"), "guide-button") : ""}${trial ? button("trialprev", "‹", "icon mini") + `<span class="pill">${trial.index + 1}/7</span>` + button("trialnext", "›", "icon mini") : button("howto", tr("Guide", "Cách chơi"), "guide-button")}${trial ? "" : button("goalinfo", "?", "icon mini")}</div><div id="callout" class="callout"></div></header><div class="gamefooter"><div id="combo" class="combo"></div><div class="trayheader"><span id="coin">◉ 0</span><button id="aimcancel" class="btn icon mini" data-action="cancelcommand" hidden>×</button><span id="armedlabel">${tr("Tap the water", "Chạm mặt nước")}</span>${lab ? button("refill", "↻", "icon mini") : button("quickrestart", "↻", "icon mini")}</div><div id="toolhelp" class="toolhelp" role="status"></div><div class="tray">${selected.map((k) => `<button class="trayitem" draggable="false" aria-pressed="false" data-action="arm:${k}" aria-label="${esc(lt(OBJECTS[k].name) + ". " + lt(OBJECTS[k].desc))}">${toyIcon(k)}<span class="toolname">${lt(OBJECTS[k].name)}</span><span class="cost">◉ ${OBJECTS[k].cost}</span></button>`).join("") || `<div class="freehint">${tr("Tap behind a ball. Buoys keep it in.", "Chạm phía sau bóng. Phao sẽ chặn bóng.")}</div>`}</div></div>`;
    updateHUD();
  } else if (screen === "settings")
    ui.innerHTML = `<section class="fullsheet">${topbar(tr("Settings", "Cài đặt"), "RIPPLE / STILLWATER")}<div class="settings"><label>${tr("Sound effects", "Hiệu ứng âm thanh")}<input data-setting="sfx" type="range" min="0" max="1" step=".05" value="${save.settings.sfx}"></label><label>${tr("Ambience", "Âm thanh nền")}<input data-setting="music" type="range" min="0" max="1" step=".05" value="${save.settings.music}"></label><label>${tr("Language", "Ngôn ngữ")}<select data-setting="lang"><option value="vi" ${save.settings.lang === "vi" ? "selected" : ""}>Tiếng Việt</option><option value="en" ${save.settings.lang === "en" ? "selected" : ""}>English</option></select></label><label>${tr("Graphics quality", "Chất lượng đồ họa")}<select data-setting="quality">${["auto", "high", "low"].map((v) => `<option value="${v}" ${save.settings.quality === v ? "selected" : ""}>${v}</option>`).join("")}</select></label><label>${tr("Haptics", "Rung")}<input data-setting="haptics" type="checkbox" ${save.settings.haptics ? "checked" : ""}></label></div><div class="about"><h3>${tr("About this build", "Về phiên bản này")}</h3><p>Revision 2 · Shared heightfield simulation · ${renderer.kind === "webgl2" ? "Native WebGL2" : "Canvas2D compatibility mode"} · Offline</p><p>${tr("No network or in-app purchases. All coins reset each level.", "Không cần mạng, không mua trong ứng dụng. Xu reset theo màn.")}</p>${button("reset", tr("Reset progress", "Xóa tiến trình"), "danger")}</div></section>`;
}
function modal(inner) {
  toyDrag.cancel();
  $("#modal")?.remove();
  const el = document.createElement("div");
  el.id = "modal";
  el.className = "modal";
  el.innerHTML = `<section class="modalcard">${inner}</section>`;
  ui.append(el);
}
function openTrial(i = 0) {
  if (!trial)
    trial = {
      index: i,
      complete: false,
      world: w,
      screen,
      selected: selected.slice(),
      armed,
      paused,
    };
  trial.index = (i + TOOL_TRIALS.length) % TOOL_TRIALS.length;
  trial.complete = false;
  selected = [TOOL_TRIALS[trial.index].kind];
  setWorld(TOOL_TRIALS[trial.index].create());
  scene("sandbox");
}
function closeTrial() {
  const old = trial;
  if (!old) return;
  trial = null;
  selected = old.selected;
  setWorld(old.world);
  scene(old.screen);
  armed = old.armed;
  paused = old.paused;
  updateHUD();
}
function updateTrial() {
  if (!trial) return;
  const task = TOOL_TRIALS[trial.index];
  if (!trial.complete && task.done(w)) {
    trial.complete = true;
    audio.play("win");
  }
  $("#callout").textContent = commanding
    ? tr("Tap water to set the route", "Chạm mặt nước để chỉ đường")
    : trial.complete
      ? tr("✓ You did it", "✓ Làm được rồi")
      : lt(task.task(w));
  $("#callout").classList.toggle("trial-done", trial.complete);
}
function showHowTo() {
  if (guide) return;
  toyDrag.cancel();
  $("#modal")?.remove();
  guide = {
    world: w,
    screen,
    selected: selected.slice(),
    armed,
    paused,
    stage: 0,
    successAt: null,
  };
  beginLesson();
}
function beginLesson() {
  guide.successAt = null;
  guide.idle = 0;
  setWorld(new World(guideRules.lesson(guide.stage), true));
  selected = guide.stage === 2 ? ["duck"] : [];
  scene("sandbox");
  root.dataset.guide = String(guide.stage);
}
function finishGuide() {
  if (!guide) return;
  const previous = guide;
  guide = null;
  save.tutorial = 1;
  store();
  setWorld(previous.world);
  selected = previous.selected;
  scene(previous.screen);
  armed = previous.armed;
  paused = previous.paused;
  delete root.dataset.guide;
  updateHUD();
}
function renderGuideUI() {
  ui.innerHTML = `<header class="learn-header"><div class="learn-progress" aria-label="${guide.stage + 1}/3">${[0, 1, 2].map((i) => `<span class="${i <= guide.stage ? "done" : ""}"></span>`).join("")}</div>${button("learnskip", tr("Play now", "Chơi ngay"), "learn-skip")}</header><div class="learn-caption"><span id="learn-title"></span><small id="learn-feedback" aria-live="polite"></small></div><svg class="learn-lines" width="100%" height="100%" aria-hidden="true"><path id="learn-path"/><circle id="learn-goal" r="24"/></svg><div id="learn-cue" class="learn-cue"><span class="learn-pulse"></span><span class="learn-finger">☝</span><b>${tr("Tap", "Chạm")}</b></div><footer class="gamefooter learn-footer">${guide.stage === 2 ? `<div class="tray"><button class="trayitem" data-action="arm:duck" aria-pressed="false">${toyIcon("duck")}<span>${tr("Duck", "Vịt")}</span></button></div>` : ""}${button("learnretry", tr("↻ Try again", "↻ Thử lại"), "learn-retry")}</footer>`;
}
function updateGuide() {
  if (!guide) return;
  const success = guideRules.achieved(w, guide.stage),
    cue = $("#learn-cue"),
    title = $("#learn-title"),
    feedback = $("#learn-feedback"),
    path = $("#learn-path"),
    goal = $("#learn-goal");
  const duck = w.bodies.find((b) => b.kind === "duck" && !b.dead);
  title.textContent =
    guide.stage === 0
      ? tr("Send it home", "Đưa bóng về lỗ")
      : guide.stage === 1
        ? w.stats.merges
          ? tr("Now, into the ring", "Đưa bóng lớn vào lỗ")
          : tr("Bring them together", "Cho hai bóng chạm nhau")
        : duck
          ? tr("Bounce off the duck", "Cho bóng nảy qua vịt")
          : tr("Drag the duck onto water", "Kéo vịt xuống nước");
  if (success) {
    if (guide.successAt === null) {
      guide.successAt = clock;
      audio.play("ui");
    }
    title.textContent = tr("Nice!", "Được rồi!");
    feedback.textContent =
      guide.stage === 0
        ? tr("A wave did that", "Sóng đã đẩy bóng")
        : guide.stage === 1
          ? tr("Two become one", "Hai bóng thành một")
          : tr("Your floating bumper", "Vịt là tường nổi");
    cue.hidden = true;
    path.setAttribute("d", "");
    goal.style.display = "none";
    if (clock - guide.successAt > 1.4) {
      if (guide.stage < 2) {
        guide.stage++;
        beginLesson();
      } else finishGuide();
    }
    return;
  }
  const target = guideRules.target(w, guide.stage);
  feedback.textContent = "";
  cue.hidden = !target;
  goal.style.display = "none";
  path.setAttribute("d", "");
  if (!target) return;
  const p = renderer.project(target.x, target.z);
  cue.style.left = p.x + "px";
  cue.style.top = p.y + "px";
  const moving =
    w.aliveBalls().some((b) => Math.hypot(b.vx, b.vz) > 0.35) ||
    w.falling.length > 0;
  cue.classList.toggle("waiting", !!moving);
  cue.querySelector("b").textContent = target.drag
    ? tr("Drop here", "Thả ở đây")
    : tr("Tap", "Chạm");
  if (target.drag) {
    const source = $(".trayitem").getBoundingClientRect(),
      r = root.getBoundingClientRect();
    path.setAttribute(
      "d",
      `M ${source.x - r.x + source.width / 2} ${source.y - r.y} Q ${p.x - 60} ${p.y + 70} ${p.x} ${p.y}`,
    );
    cue.classList.add("is-drag");
  } else {
    cue.classList.remove("is-drag");
    const b = renderer.project(target.ball.x, target.ball.z),
      g = renderer.project(target.goal.x, target.goal.z);
    path.setAttribute("d", `M ${b.x} ${b.y} L ${g.x} ${g.y}`);
    goal.setAttribute("cx", g.x);
    goal.setAttribute("cy", g.y);
    goal.style.display = "";
  }
}
function pause() {
  paused = true;
  modal(
    `<div class="eyebrow">STILLWATER</div><h2>${tr("Take a breath", "Tạm dừng")}</h2><div class="stack">${button("resume", tr("Resume", "Tiếp tục"), "primary")}${button("quickrestart", tr("Restart", "Chơi lại"))}${button("map", tr("Level map", "Chọn màn"))}</div>`,
  );
}
function showGoalInfo() {
  paused = true;
  modal(
    `<div class="eyebrow">${tr("Objectives", "Mục tiêu")}</div><h2>${lt(w.lv.name)}</h2><div class="goals">${goals(w.lv, w)}</div><p class="intro">${tr("An assist counts when a ball is captured within 8 seconds of contact with the tool or its marked area.", "Hỗ trợ được tính khi bóng vào lỗ trong 8 giây sau khi chạm công cụ hoặc vùng tác động của nó.")}</p>${button("resume", tr("Back to water", "Trở lại mặt nước"), "primary wide")}`,
  );
}
function result() {
  if (resultShown || !w.result) return;
  resultShown = true;
  paused = true;
  const r = w.result,
    l = w.lv;
  const old = save.levels[l.id];
  if (r.pass) {
    save.levels[l.id] = {
      stars: Math.max(old?.stars || 0, r.count),
      best: Math.max(old?.best || 0, r.score),
    };
    store();
  }
  audio.play(r.pass ? "win" : "fail");
  const remain = w.aliveBalls().length;
  modal(
    `<div class="eyebrow">${r.pass ? (index === ALL_LEVELS.length - 1 ? "CHAPTER COMPLETE" : "LEVEL CLEAR") : "TRY AGAIN"} / ${String(index + 1).padStart(2, "0")}</div><h2>${r.pass ? tr("Beautiful!", "Hoàn thành!") : tr("Almost there", "Suýt nữa rồi")}</h2>${stars(r.count, "big")}<div class="resultscore">${r.score}<small>${tr("points", "điểm")}</small></div><div class="goals">${l.stars.map((cs, i) => `<div class="goal ${r.stars[i] ? "done" : ""}"><span class="goalnum">${i + 1}★</span><span>${cs.map(label).join(" · ")}</span><span>${r.stars[i] ? "✓" : "–"}</span></div>`).join("")}</div><div class="statline"><span>${r.stats.merges} ${tr("merges", "merge")}</span><span>${r.stats.swaps} ${tr("swaps", "đổi màu")}</span><span>${r.stats.lost} ${tr("lost", "mất")}</span><span>${remain} ${tr("adrift", "chưa thu")}</span></div>${r.pass && !old && l.unlocks ? `<div class="unlock">${toyIcon(l.unlocks)}<span><small>${tr("New toy unlocked", "Mở khóa đồ chơi")}</small><b>${lt(OBJECTS[l.unlocks].name)}</b></span></div>` : ""}<div class="stack">${r.pass && index < ALL_LEVELS.length - 1 ? button("next", tr("Next level", "Màn tiếp theo") + " ↗", "primary") : r.pass ? button("map", tr("Chapter map", "Bản đồ chương"), "primary") : button("quickrestart", tr("Try again", "Thử lại"), "primary")}${r.pass ? button("quickrestart", tr("Replay", "Chơi lại")) : ""}${button("map", tr("Level map", "Chọn màn"), "ghost")}</div>`,
  );
}
function updateHUD() {
  if (guide) return;
  if (!w || !$("#score")) return;
  const lab = screen === "sandbox",
    l = w.lv;
  $("#score").textContent = w.score;
  $("#timer").textContent = lab ? "∞" : Math.ceil(w.timeLeft);
  $("#timer").parentElement.style.setProperty(
    "--time",
    String(lab ? 1 : w.timeLeft / l.time),
  );
  $("#progressfill").style.width =
    Math.min(
      100,
      (w.score /
        Math.max(
          1,
          ...l.stars
            .flat()
            .filter((c) => c.k === "score")
            .map((c) => c.v),
        )) *
        100,
    ) + "%";
  $("#coin").textContent = "◉ " + w.coins;
  $("#aimcancel").hidden = !commanding;
  $("#armedlabel").textContent = commanding
    ? tr("Choose a direction", "Chạm chọn hướng")
    : armed
      ? tr(`Drop ${lt(OBJECTS[armed].name)}`, `Thả ${lt(OBJECTS[armed].name)}`)
      : tr("Tap to make waves", "Chạm để tạo sóng");
  $("#hudstars").innerHTML = lab
    ? `<span class="pill">${tr("Free play", "Chơi tự do")}</span>`
    : l.stars
        .map(
          (cs, i) =>
            `<span class="objective ${l.stars.slice(0, i + 1).every((g) => g.every((c) => w.evalCond(c))) ? "done" : ""}"><b>${i + 1}★</b> ${cs.map(label).join(" · ")}</span>`,
        )
        .join("");
  $("#callout").textContent = commanding
    ? tr("Tap water to set the route", "Chạm mặt nước để chỉ đường")
    : lab
      ? ""
      : w.phase === "settle"
        ? tr("Let the water settle…", "Chờ nước lắng…")
        : w.adrift > 0
          ? tr(
              `Adrift · ${Math.ceil(w.adrift)}s`,
              `Bóng trôi · ${Math.ceil(w.adrift)}s`,
            )
          : !w.started
            ? lt(l.hints[0])
            : "";
  $("#toolhelp").textContent = "";
  if (trial) updateTrial();
  $("#combo").textContent = w.combo > 1 ? `COMBO ×${w.combo}` : "";
  document.querySelectorAll(".trayitem").forEach((b) => {
    const k = b.dataset.action.split(":")[1];
    b.classList.toggle("selected", k === armed);
    b.setAttribute("aria-pressed", String(k === armed));
    b.disabled = w.coins < OBJECTS[k].cost || w.phase !== "run";
  });
}
function floater(e, text, color = "#fff") {
  const p = renderer.project(e.x, e.z);
  const node = document.createElement("div");
  node.className = "float";
  node.textContent = text;
  node.style.left = p.x + "px";
  node.style.top = p.y + "px";
  node.style.color = color;
  fx.append(node);
  setTimeout(() => node.remove(), 1050);
}
function splash(e, n = 9, wide = false) {
  const p = renderer.project(e.x, e.z);
  const size = wide ? 70 : 34;
  for (let i = 0; i < n; i++) {
    const node = document.createElement("i");
    node.className = "splash";
    const a = Math.random() * Math.PI * 2,
      r = (0.4 + Math.random() * 0.6) * size;
    node.style.cssText = `left:${p.x}px;top:${p.y}px;--dx:${Math.cos(a) * r}px;--dy:${Math.sin(a) * r - 14}px;--sz:${2 + Math.random() * 3}px`;
    fx.append(node);
    setTimeout(() => node.remove(), 650);
  }
}
function drain() {
  for (const e of w.events) {
    drawToolEffects.receive(w, e);
    switch (e.e) {
      case "tap":
        audio.play("tap");
        splash(e, 5);
        break;
      case "buoy":
        renderer.kickBuoy(w, e, clock);
        audio.play("hit", { v: e.s });
        splash(e, 3);
        break;
      case "badtap":
        renderer.buoyFlashUntil = performance.now() + 600;
        audio.play("badtap");
        floater(e, tr("Release on the water", "Thả trên mặt nước"), "#c7e4dd");
        break;
      case "drop":
        audio.play("drop");
        break;
      case "land":
        audio.play("land", { kind: e.kind });
        splash(e, e.kind === "bowling" ? 20 : 10, true);
        break;
      case "hit":
        audio.play("hit", { v: e.s });
        break;
      case "merge":
        audio.play("merge", { tier: e.tier });
        floater(
          e,
          `L${e.tier}  +${scoreOf(e.tier) - 2 * scoreOf(e.tier - 1)}`,
          "#fff3b4",
        );
        splash(e, 18, true);
        break;
      case "swap":
        audio.play("swap");
        floater(e, "⇄", "#fff");
        break;
      case "capture":
        audio.play(e.ok ? "capture" : "lost", { combo: e.combo, tier: e.tier });
        floater(
          e,
          e.ok ? `+${e.pts}  ◉${e.coins}` : "×",
          e.ok ? "#fff1b0" : "#ffb5a2",
        );
        splash(e, 12, true);
        break;
      case "rebound":
        audio.play("land", { kind: "bowling" });
        splash(e, 18, true);
        break;
      case "anchor":
        audio.play("ui");
        break;
      case "squeeze":
        audio.play("land", { kind: "sponge" });
        splash(e, 8);
        break;
      case "dry":
        audio.play("badtap");
        break;
      case "aim":
        audio.play("ui");
        break;
      case "prime":
        break;
      case "explode":
        audio.play("explode");
        break;
      case "hop":
        audio.play("hop");
        splash(e, 9);
        break;
      case "bonk":
        audio.play("bonk");
        break;
      case "drift":
        floater(e, tr("Adrift", "Trôi mất"), "#c1ddda");
        break;
    }
  }
  w.events = [];
}
window.__ripple = {
  world: () => w,
  renderer: () => renderer,
  goLevel: (i) => selectLevel(i),
  screen: () => screen,
  project: (x, z) => renderer.project(x, z),
};
window.RIPPLE_BOOT?.step(2, "Preparing the pond");
try {
  renderer = new Renderer(canvas, window.RIPPLE_ASSETS.stillwater);
  renderer.kind = "webgl2";
} catch (e) {
  const replacement = canvas.cloneNode(false);
  canvas.replaceWith(replacement);
  canvas = replacement;
  renderer = new CanvasRenderer(canvas, window.RIPPLE_ASSETS.stillwater);
  console.warn(
    "WebGL2 unavailable, using compatibility renderer: " + e.message,
  );
}
renderer.quality = save.settings.quality;
const drawToolEffects = require("tool-effects").install(root, renderer, tr);
window.__ripple.effects = () => drawToolEffects.inspect();
const toyDrag = installToyDrag({
  root,
  ui,
  canvas,
  world: () => w,
  renderer: () => renderer,
  enabled: () =>
    !paused && ["play", "sandbox"].includes(screen) && w.phase === "run",
  drop: (kind, p, pose) => {
    commanding = null;
    commandPoint = null;
    audioInit();
    if (w.drop(kind, p.x, p.z)) {
      rememberThrow(w, w.falling.at(-1), pose);
      armed = null;
    }
    updateHUD();
  },
  asset,
  translate: tr,
  objects: OBJECTS,
});
canvas.addEventListener("pointermove", (e) => {
  if (commanding) commandPoint = renderer.unproject(e.clientX, e.clientY);
});
canvas.addEventListener("pointerdown", (e) => {
  if (
    toyDrag.active() ||
    paused ||
    !["play", "sandbox", "home"].includes(screen)
  )
    return;
  audioInit();
  const p = renderer.unproject(e.clientX, e.clientY);
  if (armed) {
    if (w.drop(armed, p.x, p.z)) armed = null;
  } else if (commanding) {
    if (w.aim(commanding, p.x, p.z)) {
      commanding = null;
      commandPoint = null;
    }
  } else {
    const tool = w.pickTool(p.x, p.z);
    if (tool && (tool.kind === "fish" || tool.kind === "frog")) {
      commanding = tool.id;
      commandPoint = null;
    } else if (!w.use(p.x, p.z)) w.tap(p.x, p.z);
  }
  updateHUD();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && commanding) {
    commanding = null;
    commandPoint = null;
    updateHUD();
  }
});
ui.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-action]");
  if (!b || b.disabled) return;
  audioInit();
  audio.play("ui");
  const [a, k] = b.dataset.action.split(":");
  if (a === "trials") openTrial();
  else if (a === "trialexit") closeTrial();
  else if (a === "trialprev") openTrial(trial.index - 1);
  else if (a === "trialnext") openTrial(trial.index + 1);
  else if (a === "cancelcommand") {
    commanding = null;
    commandPoint = null;
    updateHUD();
  } else if (a === "learnskip") finishGuide();
  else if (a === "learnretry") beginLesson();
  else if (a === "home") goHome();
  else if (a === "map") toMap();
  else if (a === "continue") {
    if (!save.tutorial && !Object.keys(save.levels).length) {
      index = 0;
      selected = [];
      start();
    } else selectLevel(nextLevelIdx(save));
  } else if (a === "level") selectLevel(+k);
  else if (a === "start") start();
  else if (a === "settings") scene("settings");
  else if (a === "sandbox") sandbox();
  else if (a === "select") {
    selected = selected.includes(k)
      ? selected.filter((x) => x !== k)
      : selected.length < loadoutSlots(save)
        ? [...selected, k]
        : selected;
    renderUI();
  } else if (a === "arm") {
    commanding = null;
    commandPoint = null;
    armed = armed === k ? null : k;
    updateHUD();
  } else if (a === "pause") pause();
  else if (a === "goalinfo") showGoalInfo();
  else if (a === "howto") showHowTo();
  else if (a === "resume") {
    paused = false;
    $("#modal")?.remove();
  } else if (a === "quickrestart") start();
  else if (a === "refill") {
    if (trial) openTrial(trial.index);
    else sandbox();
  } else if (a === "next") selectLevel(index + 1);
  else if (
    a === "reset" &&
    confirm(tr("Reset all progress?", "Xóa toàn bộ tiến trình?"))
  ) {
    save.levels = {};
    save.loadout = [];
    delete save.tutorial;
    store();
    renderUI();
  }
});
ui.addEventListener("input", (e) => {
  let k = e.target.dataset.setting;
  if (!k) return;
  save.settings[k] =
    e.target.type === "checkbox"
      ? e.target.checked
      : e.target.type === "range"
        ? +e.target.value
        : e.target.value;
  store();
  audioInit();
  renderer.quality = save.settings.quality;
  if (k === "lang") renderUI();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && screen === "play" && !paused && !resultShown) pause();
  if (!document.hidden) audio.resume();
});
function frame(now) {
  if (document.hidden) {
    last = now;
    requestAnimationFrame(frame);
    return;
  }
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  clock += dt;
  if (
    w &&
    !paused &&
    (!trial || w.started) &&
    screen !== "brief" &&
    screen !== "settings" &&
    screen !== "map"
  ) {
    if (screen === "home") feedHomeWater(clock);
    w.advance(dt);
    drain();
    if (screen === "sandbox" && !guide && !trial) {
      if (w.coins < 10) w.coins = 50;
      if (!w.aliveBalls().length) {
        w.addBall(-1, 0, 0, 1);
        w.addBall(1, 0, 1, 1);
      }
    }
    if (screen === "home" && w.aliveBalls().length < 2)
      setWorld(new World(MENU, true));
    if (screen === "play" && w.phase === "end") {
      if (!endAt) endAt = now;
      if (now - endAt > 650) result();
    }
  }
  if (commanding && !w.bodies.some((b) => b.id === commanding && !b.dead)) {
    commanding = null;
    commandPoint = null;
    updateHUD();
  }
  if (w) {
    renderer.calmHome = calmHome.matches;
    renderer.render(
      w,
      clock,
      screen === "play" || screen === "sandbox"
        ? "play"
        : screen === "home"
          ? "home"
          : "menu",
    );
    drawToolEffects(
      w,
      screen === "play" || screen === "sandbox",
      armed,
      toyDrag.aim(),
      commanding ? { id: commanding, point: commandPoint } : null,
      trial ? TOOL_TRIALS[trial.index].marks : null,
    );
    toyDrag.draw(clock);
    if (guide) updateGuide();
    if (trial) updateTrial();
    if (now - lastHUD > 100 && ["play", "sandbox"].includes(screen)) {
      lastHUD = now;
      updateHUD();
    }
  }
  requestAnimationFrame(frame);
}
goHome();
if (window.RIPPLE_BOOT) {
  window.RIPPLE_BOOT.step(3, "Setting out the toys");
  Promise.all([
    renderer.ready,
    document.fonts.ready,
    Promise.allSettled([...ui.querySelectorAll("img")].map((im) => im.decode())),
  ]).then(() => {
    // Paint the finished scene under the cover before revealing it.
    renderer.render(w, clock, "home");
    window.RIPPLE_BOOT.step(4, "Ready to ripple");
    requestAnimationFrame(() => {
      window.RIPPLE_BOOT.finish();
      last = performance.now();
      requestAnimationFrame(frame);
    });
  }).catch((error) => {
    window.RIPPLE_BOOT.fail();
    console.error(error);
  });
} else requestAnimationFrame(frame);
