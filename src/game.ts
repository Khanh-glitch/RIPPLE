// Game controller: screens, world lifecycle, input (tap / drag-throw), audio + haptics, UI snapshot store.
import { World, HAND_Y, THROW_MAX, predictLanding, type Ev, type Result } from "./engine/world";
import { ALL_LEVELS } from "./engine/levels";
import { prepareWindPatterns } from "./engine/water";
import type { WindInfo } from "./engine/wind";
import { OBJECTS, OBJ_ORDER, DT, type Cond, type LevelDef, type ObjKind, L } from "./engine/defs";
import { loadSave, writeSave, levelUnlocked, loadoutSlots, unlockedForLevel, totalStars, nextLevelIdx, type Save } from "./engine/save";
import { audio } from "./audio/audio";
import { PondRenderer, setRenderLang, type FrameUI, type HeldToy } from "./render/renderer";

export type Screen = "home" | "map" | "brief" | "play" | "settings" | "guide";
export interface GoalState {
  done: boolean;
  conds: { k: string; label: string; done: boolean }[];
}
export interface Snap {
  v: number;
  screen: Screen;
  lab: boolean;
  paused: boolean;
  levelIndex: number;
  selected: ObjKind[];
  score: number;
  coins: number;
  timeLeft: number;
  timeFrac: number;
  combo: number;
  comboFrac: number;
  phase: "run" | "settle" | "end";
  started: boolean;
  adrift: number;
  goals: GoalState[];
  holding: ObjKind | null;
  armed: ObjKind | null;
  commanding: ObjKind | null;
  hint: string;
  result: (Result & { newBest: boolean; unlocked?: ObjKind; prevStars: number }) | null;
  intro: boolean;
  save: Save;
  ballsLeft: number;
  fps: number;
  held: { valid: boolean; kind: ObjKind } | null;
  wind: (WindInfo & { forecastOn: boolean; sheltered: number }) | null;
  chutes: number;
  giftsLeft: number;
  labWind: number;
  movement: { idx: number; label: string } | null;
}

const LAB_WINDS: { label: { en: string; vi: string }; def: Partial<LevelDef> }[] = [
  { label: L("Still", "Tĩnh"), def: {} },
  {
    label: L("Breeze", "Gió nhẹ"),
    def: {
      wind: { dir: 0.08, keys: [[0, 3.6]], turb: 0.28 },
      terrain: [{ kind: "rock", x: -0.2, z: -0.6, r: 0.72, seed: 3 }],
    },
  },
  {
    label: L("Gale", "Bão gió"),
    def: {
      wind: { dir: 0.05, keys: [[0, 6.2]], auto: { every: [6, 9], amp: [1.5, 2.5], width: 2.4, speed: 3.2, from: 2 }, turb: 0.36, forecast: true },
      terrain: [
        { kind: "rock", x: -0.4, z: -1.1, r: 0.74, seed: 11 },
        { kind: "reeds", x: -4.9, z: 0.4, r: 0.95, seed: 5 },
      ],
    },
  },
  {
    label: L("Loop", "Hồi lưu"),
    def: {
      wind: {
        dir: 0,
        keys: [[0, 1.4]],
        streams: [
          { shape: { t: "b", x: 0, z: -2.6, a: 7, b: 1.6, r: 0.4 }, dir: 0, gain: 0, add: 3.9, soft: 1 },
          { shape: { t: "b", x: 2.9, z: 0.1, a: 1.6, b: 3.6, r: 0.5 }, dir: Math.PI / 2, gain: 0, add: 3.7, soft: 1 },
          { shape: { t: "b", x: 0, z: 2.7, a: 7, b: 1.6, r: 0.4 }, dir: Math.PI, gain: 0, add: 3.9, soft: 1 },
        ],
        turb: 0.22,
      },
      terrain: [{ kind: "isle", x: 0, z: 0.1, r: 0.96, seed: 19 }],
    },
  },
  {
    label: L("Open Gate", "Cửa gió"),
    def: {
      wind: { dir: 0, keys: [[0,4.2]], turb:.24, forecast:true },
      gaps: [{t:"c",x:4.3,z:.2,a:1.3,b:1.3,r:0}],
      drain:.6,
      terrain:[{kind:"driftwood",x:1.4,z:.2,r:.24,len:1.2,angle:Math.PI/2,seed:7}],
    },
  },
];
export const LAB_WIND_LABELS = LAB_WINDS.map((x) => x.label);

const MENU: LevelDef = {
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
  budget: 60,
  objects: OBJ_ORDER,
  minScore: 0,
  stars: [[], [], []],
  hints: [],
};

type Hand = {
  kind: ObjKind;
  pid: number;
  startX: number; startY: number;
  active: boolean;
  touch: boolean;
  px: number; py: number;
  gx: number; gz: number;
  x: number; z: number; vx: number; vz: number;
  y: number;
  sx: number; sz: number; svx: number; svz: number;
  t: number;
  valid: boolean;
  land: { x: number; z: number; speed: number } | null;
  yaw: number;
  src: HTMLElement | null;
};

class Game {
  save: Save = loadSave();
  screen: Screen = "home";
  world!: World;
  renderer: PondRenderer | null = null;
  canvas: HTMLCanvasElement | null = null;
  levelIndex = 0;
  lab = false;
  labWind = 0;
  selected: ObjKind[] = [];
  armed: ObjKind | null = null;
  commanding: number | null = null;
  commandPoint: { x: number; z: number } | null = null;
  paused = false;
  hand: Hand | null = null;
  suppressClick = 0;
  result: Snap["result"] = null;
  endAt = 0;
  prevScreen: Screen = "home";
  guideReturn: Screen = "home";
  private guideWasPaused = false;
  private bootFinishing = false;
  listeners = new Set<() => void>();
  version = 0;
  snap!: Snap;
  last = performance.now();
  lastSnap = 0;
  ambient = 2;
  fps = 60;
  frames = 0;
  fpsT = 0;
  private lastPresented = 0;
  raf = 0;
  hint = "";
  hintSet = 0;
  guideKind: ObjKind | null = null;

  constructor() {
    this.applySettings();
    this.setWorld(new World(MENU, true), true);
    this.refresh();
  }

  // ---------- store ----------
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnap = () => this.snap;
  get lang() {
    return this.save.settings.lang;
  }
  tr = (en: string, vi: string) => (this.lang === "vi" ? vi : en);
  lt = (t: { en: string; vi: string }) => t[this.lang];

  refresh() {
    const w = this.world;
    const lv = w.lv;
    const goals: GoalState[] = lv.stars.map((cs) => {
      const conds = cs.map((c) => ({ k: c.k, label: this.condLabel(c), done: w.evalCond(c) }));
      return { done: conds.length > 0 && conds.every((c) => c.done), conds };
    });
    const h = this.hand;
    this.snap = {
      v: ++this.version,
      screen: this.screen,
      lab: this.lab,
      paused: this.paused,
      levelIndex: this.levelIndex,
      selected: this.selected,
      score: w.score,
      coins: w.coins,
      timeLeft: w.timeLeft,
      timeFrac: w.timeLeft / lv.time,
      combo: w.combo,
      comboFrac: w.combo > 0 ? Math.max(0, 1 - (w.clock - w.lastCap) / 2.6) : 0,
      phase: w.phase,
      started: w.started,
      adrift: w.adrift,
      goals,
      holding: h?.active ? h.kind : null,
      armed: this.armed,
      commanding: this.commanding ? (w.bodies.find((b) => b.id === this.commanding)?.kind as ObjKind) ?? null : null,
      hint: this.currentHint(),
      result: this.result,
      intro: w.air.some((a) => a.intro),
      save: this.save,
      ballsLeft: w.aliveBalls().length + w.air.filter((a) => a.kind === "ball").length,
      fps: this.fps,
      held: h?.active ? { valid: h.valid, kind: h.kind } : null,
      wind: this.windSnap(),
      chutes: w.air.filter((a) => a.chute > 0).length,
      giftsLeft: w.lv.gifts ? w.giftsLeft() : 0,
      labWind: this.labWind,
      movement: this.finaleMovement(),
    };
    for (const f of this.listeners) f();
  }

  private finaleMovement(): Snap["movement"] {
    const w = this.world;
    if (this.screen !== "play" || this.lab || !w.lv.finale || !w.started) return null;
    const t = w.time;
    const clear = w.aliveBalls().length === 0 && !w.air.some((a) => a.kind === "ball");
    if (clear || t >= 88) return { idx: 3, label: this.tr("IV · Exhale", "IV · Lắng dịu") };
    if (t >= 56) return { idx: 2, label: this.tr("III · Crescendo", "III · Cao trào bão tố") };
    if (t >= 25) return { idx: 1, label: this.tr("II · Tradewinds", "II · Gió mậu dịch") };
    return { idx: 0, label: this.tr("I · Prelude", "I · Khúc dạo đầu") };
  }

  private windSnap(): Snap["wind"] {
    const w = this.world;
    const i = w.windInfo();
    if (!i || this.screen === "home") return null;
    return { ...i, forecastOn: !!w.lv.wind?.forecast, sheltered: w.wind ? w.wind.shelter(0, 0.5) : 0 };
  }

  condLabel(c: Cond): string {
    const t = this.tr;
    switch (c.k) {
      case "score": return t(`${c.v} points`, `${c.v} điểm`);
      case "tier": return t(`Bank tier ${c.v}+`, `Thu bóng cấp ${c.v}+`);
      case "combo": return `Combo ×${c.v}`;
      case "noloss": return t("No ball lost", "Không mất bóng");
      case "budget": return t(`Keep ${c.v} coins`, `Còn ${c.v} xu`);
      case "merges": return t(`Merge ×${c.v}`, `Ghép ×${c.v}`);
      case "swaps": return t(`Swap colours ×${c.v}`, `Đổi màu ×${c.v}`);
      case "time": return t(`${c.v}s to spare`, `Dư ${c.v} giây`);
      case "clear": return t("Clear every ball", "Dọn hết bóng");
      case "object": return t(`Use ${this.lt(OBJECTS[c.kind].name)} ×${c.v}`, `Dùng ${this.lt(OBJECTS[c.kind].name)} ×${c.v}`);
      case "assist":
        if (c.kind === "wind") return t(`Wind carries ×${c.v}`, `Gió đưa bóng ×${c.v}`);
        return t(`${this.lt(OBJECTS[c.kind].name)} assists ×${c.v}`, `${this.lt(OBJECTS[c.kind].name)} hỗ trợ ×${c.v}`);
      case "assists": return t(`Toy assists ×${c.v}`, `Đồ chơi hỗ trợ ×${c.v}`);
      case "lee": return t(`Bank from a wind shadow ×${c.v}`, `Thu bóng từ vùng khuất gió ×${c.v}`);
      case "gift": return t(`Catch ${c.v} parachutes in the pond`, `Đón ${c.v} chiếc dù vào hồ`);
    }
    return "";
  }

  currentHint(): string {
    const w = this.world;
    const t = this.tr;
    if (this.hand?.active) return this.lt(OBJECTS[this.hand.kind].tip) + " · " + t("release to throw", "thả để ném");
    if (this.screen === "play" && w.air.some((a) => a.chute > 0) && !this.hand?.active) return t("Tap a canopy to puff it away from your finger · watch its shadow", "Chạm vào tán dù để thổi nó tránh xa ngón tay · nhìn bóng của nó");
    if (this.commanding) {
      const ck = w.bodies.find((b) => b.id === this.commanding)?.kind;
      if (ck === "sail") return t("Tap water to tack · gold arc = fastest crosswind reach", "Chạm nước để chỉnh lái · cung vàng = gió ngang nhanh nhất");
      if (ck === "vane") return t("Tap water to rotate the windbreak angle", "Chạm nước để xoay góc chắn / chuyển hướng gió");
      return t("Tap the water to set the heading", "Chạm mặt nước để chỉ hướng");
    }
    if (this.armed) return t(`Tap the water to drop ${this.lt(OBJECTS[this.armed].name)}`, `Chạm mặt nước để thả ${this.lt(OBJECTS[this.armed].name)}`);
    if (this.screen !== "play" || this.lab) return this.lab ? t("Water lab · drag toys onto the pond", "Phòng nghịch nước · kéo đồ chơi thả xuống ao") : "";
    const hs = w.lv.hints;
    if (!w.started && hs[0]) return this.lt(hs[0]);
    if (hs[1] && w.time < 14) return this.lt(hs[1]);
    if (!this.selected.length) return t("Tap behind a ball. Buoys keep it in.", "Chạm phía sau bóng. Phao sẽ chặn bóng.");
    return t("Drag a toy from the tray and let go over the water", "Kéo đồ chơi từ khay và thả xuống nước");
  }

  // ---------- setup ----------
  attach(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement) {
    if (this.renderer) return;
    this.canvas = canvas;
    window.RIPPLE_BOOT?.step(2, this.tr("Preparing the pond", "Đang chuẩn bị mặt hồ"));
    this.renderer = new PondRenderer(canvas, overlay);
    prepareWindPatterns();
    this.renderer.quality = this.save.settings.quality;
    this.renderer.setWorld(this.world);
    this.refresh();
    canvas.addEventListener("pointerdown", this.onCanvasDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onCancel);
    // Backport the original iOS audio activation on release (including tray drags).
    const activateAudio = () => this.audioInit();
    for (const event of ["touchend", "pointerup", "keydown"])
      document.addEventListener(event, activateAudio, { capture: true, passive: true });
    window.addEventListener("pageshow", () => audio.resume());
    document.addEventListener("visibilitychange", () => { if (!document.hidden) audio.resume(); });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (this.hand?.active) this.cancelHold();
        else if (this.screen === "play" && !this.lab) this.paused ? this.resume() : this.pause();
      }
    });
    this.last = performance.now();
    const loop = (t: number) => {
      this.raf = requestAnimationFrame(loop);
      this.frame(t);
    };
    this.raf = requestAnimationFrame(loop);
  }

  applySettings() {
    audio.setVolumes(this.save.settings.sfx, this.save.settings.music);
    setRenderLang(this.save.settings.lang);
    if (this.renderer) this.renderer.quality = this.save.settings.quality;
  }
  store() {
    writeSave(this.save);
  }
  setSetting<K extends keyof Save["settings"]>(k: K, v: Save["settings"][K]) {
    this.save = { ...this.save, settings: { ...this.save.settings, [k]: v } };
    this.store();
    this.applySettings();
    this.refresh();
  }
  audioInit() {
    const { sfx, music } = this.save.settings;
    audio.setVolumes(sfx, music);
    if (sfx > 0 || music > 0) audio.init();
  }

  private setWorld(w: World, home = false) {
    this.cancelHold();
    this.world = w;
    this.armed = null;
    this.commanding = null;
    this.commandPoint = null;
    this.result = null;
    this.endAt = 0;
    this.renderer?.setWorld(w);
    if (home) this.ambient = 2.4;
  }

  // ---------- navigation ----------
  go(s: Screen) {
    audio.play("ui");
    this.audioInit();
    if (s === "home" || s === "map" || s === "settings") {
      if (this.screen === "play" || !this.world.sandbox || this.lab) {
        this.lab = false;
        this.paused = false;
        this.selected = [];
        this.setWorld(new World(MENU, true), true);
      }
    }
    this.screen = s;
    this.refresh();
  }
  openBreeze() {
    audio.play("ui");
    this.save = { ...this.save, breezeOpen: true };
    this.store();
    this.refresh();
  }
  cycleLabWind() {
    audio.play("ui");
    this.labWind = (this.labWind + 1) % LAB_WINDS.length;
    if (this.lab) this.startLab();
    else this.refresh();
  }
  openLevel(i: number) {
    if (!levelUnlocked(this.save, i)) return;
    audio.play("ui");
    this.levelIndex = i;
    const l = ALL_LEVELS[i];
    const avail = l.objects.filter((k) => unlockedForLevel(this.save, i).includes(k));
    const slots = loadoutSlots(this.save);
    // Prioritize required 3-star toys & fresh Chapter 02 wind tools if not yet chosen
    const req = l.stars
      .flat()
      .filter((c): c is { k: "object" | "assist"; kind: ObjKind; v: number } => (c.k === "object" || c.k === "assist") && c.kind !== "wind")
      .map((c) => c.kind)
      .filter((k) => avail.includes(k));
    const prev = this.save.loadout.filter((k) => avail.includes(k));
    const order = Array.from(new Set([...req, ...prev, ...avail]));
    this.selected = order.slice(0, slots);
    this.screen = "brief";
    this.refresh();
  }
  toggleSelect(k: ObjKind) {
    audio.play("ui");
    const slots = loadoutSlots(this.save);
    if (this.selected.includes(k)) this.selected = this.selected.filter((x) => x !== k);
    else if (this.selected.length < slots) this.selected = [...this.selected, k];
    this.refresh();
  }
  playCurrent() {
    this.audioInit();
    audio.play("ui");
    const lv = ALL_LEVELS[this.levelIndex];
    this.save.loadout = this.selected.slice();
    this.store();
    this.lab = false;
    this.paused = false;
    this.setWorld(new World({ ...lv, objects: this.selected.slice() }));
    this.screen = "play";
    this.refresh();
  }
  continueGame() {
    this.audioInit();
    this.openLevel(nextLevelIdx(this.save));
  }
  startLab() {
    this.audioInit();
    audio.play("ui");
    this.lab = true;
    this.paused = false;
    this.selected = OBJ_ORDER.slice();
    const preset = LAB_WINDS[this.labWind];
    this.setWorld(new World({ ...MENU, ...preset.def, id: `lab-${this.labWind}` }, true));
    this.screen = "play";
    this.refresh();
  }
  restart() {
    audio.play("ui");
    if (this.lab) return this.startLab();
    this.playCurrent();
  }
  nextLevel() {
    const n = Math.min(ALL_LEVELS.length - 1, this.levelIndex + 1);
    this.openLevel(n);
  }
  pause() {
    if (this.screen !== "play" || this.lab) return;
    this.cancelHold();
    this.paused = true;
    audio.play("ui");
    this.refresh();
  }
  resume() {
    this.paused = false;
    audio.play("ui");
    this.refresh();
  }
  quit() {
    this.go("map");
  }
  refill() {
    this.world.coins = 60;
    this.refresh();
  }
  openGuide(kind?: ObjKind) {
    if (this.screen !== "guide") {
      this.guideReturn = this.screen;
      this.guideWasPaused = this.paused;
    }
    this.guideKind = kind ?? null;
    this.cancelHold();
    this.prevScreen = this.screen;
    this.paused = this.screen === "play" ? true : this.paused;
    this.screen = "guide";
    audio.play("ui");
    this.refresh();
  }
  closeGuide() {
    this.screen = this.guideReturn;
    if (this.screen === "play") this.paused = this.lab ? false : this.guideWasPaused;
    audio.play("ui");
    this.refresh();
  }
  resetProgress() {
    const settings = this.save.settings;
    this.save = { ...loadSave(), v: 1, breezeOpen: false, levels: {}, loadout: [], seen: [], settings };
    this.store();
    this.go("home");
  }

  // ---------- input ----------
  private hudInsets: FrameUI["insets"] = { top: 70, bottom: 125, left: 0, right: 0 };
  private homeInsets: FrameUI["insets"] = { top: 115, bottom: 132, left: 0, right: 0 };
  setHomeInsets(insets: FrameUI["insets"]) { this.homeInsets = insets; }
  private ui: FrameUI = { lang: "en", insets: this.hudInsets, mode: "play" };
  setHudInsets(insets: FrameUI["insets"]) { this.hudInsets = insets; }
  private toWorld(cx: number, cy: number) {
    return this.renderer!.unproject(cx, cy);
  }
  onCanvasDown = (e: PointerEvent) => {
    if (!e.isPrimary || !this.renderer || this.renderer.blocked) return;
    // A living home pond: taps make real waves, but never affect campaign progress.
    if (this.screen === "home") {
      this.audioInit();
      const p = this.toWorld(e.clientX, e.clientY);
      this.world.tap(p.x, p.z);
      return;
    }
    if (this.screen !== "play" || this.paused) return;
    this.audioInit();
    const w = this.world;
    const p = this.toWorld(e.clientX, e.clientY);
    if (w.phase !== "run") return;
    // 1) steering a fish / frog
    if (this.commanding) {
      const ok = w.aim(this.commanding, p.x, p.z);
      if (ok) {
        this.commanding = null;
        this.commandPoint = null;
      } else {
        const tool = w.pickTool(p.x, p.z);
        if (tool && (tool.kind === "fish" || tool.kind === "frog" || tool.kind === "sail" || tool.kind === "vane")) this.commanding = tool.id;
        else this.commanding = null;
      }
      this.refresh();
      return;
    }
    // 1b) a parachute in the air: puff it (free, rate-limited)
    const chute = w.pickChute(p.x, p.z);
    if (chute) {
      if (w.puff(chute, p.x, p.z)) this.refresh();
      return;
    }
    // 2) interact with a floating toy
    const tool = w.pickTool(p.x, p.z);
    if (tool) {
      if (tool.kind === "fish" || tool.kind === "frog" || tool.kind === "sail" || tool.kind === "vane") {
        this.commanding = tool.id;
        this.commandPoint = { x: p.x, z: p.z };
        audio.play("ui");
      } else w.use(p.x, p.z);
      this.refresh();
      return;
    }
    // 3) armed toy: drop straight down at the tapped spot
    if (this.armed) {
      const k = this.armed;
      if (w.drop(k, p.x, p.z, { y: HAND_Y * 0.85 })) {
        if (w.coins < OBJECTS[k].cost) this.armed = null;
      }
      this.refresh();
      return;
    }
    // 4) plain water tap
    w.tap(p.x, p.z);
    this.refresh();
  };

  /** Called by the tray buttons (React) on pointerdown. */
  beginHold(kind: ObjKind, e: PointerEvent | React.PointerEvent, src: HTMLElement | null) {
    if (this.renderer?.blocked || this.screen !== "play" || this.paused || this.world.phase !== "run" || this.hand) return;
    if (!e.isPrimary) return;
    this.audioInit();
    const touch = e.pointerType !== "mouse";
    this.hand = {
      kind, pid: e.pointerId, startX: e.clientX, startY: e.clientY, active: false, touch, px: e.clientX, py: e.clientY,
      gx: 0, gz: 0, x: 0, z: 0, vx: 0, vz: 0, y: 0.3, sx: 0, sz: 0, svx: 0, svz: 0, t: 0, valid: false, land: null, yaw: -0.4, src,
    };
  }
  private cost(k: ObjKind) {
    return OBJECTS[k].cost;
  }
  onMove = (e: PointerEvent) => {
    if (this.renderer?.blocked) { this.cancelHold(); return; }
    if (this.commanding && this.renderer && this.screen === "play" && !this.paused) {
      this.commandPoint = this.toWorld(e.clientX, e.clientY);
    }
    const h = this.hand;
    if (!h || h.pid !== e.pointerId) return;
    h.px = e.clientX; h.py = e.clientY;
    if (!h.active) {
      if (Math.hypot(e.clientX - h.startX, e.clientY - h.startY) < (h.touch ? 9 : 5)) return;
      if (this.world.coins < this.cost(h.kind)) return;
      h.active = true;
      const g = this.groundPoint(h);
      h.x = h.gx = g.x; h.z = h.gz = g.z;
      h.vx = h.vz = 0;
      this.armed = null;
      audio.play("ui");
      this.refresh();
    }
  };
  private groundPoint(h: Hand) {
    const off = h.touch ? 58 : 30;
    return this.toWorld(h.px, h.py - off);
  }
  onUp = (e: PointerEvent) => {
    if (this.renderer?.blocked) { this.cancelHold(); return; }
    const h = this.hand;
    if (!h || h.pid !== e.pointerId) return;
    this.hand = null;
    const w = this.world;
    if (!h.active) {
      // a plain tap on the tray item: arm / disarm it
      const k = h.kind;
      if (this.world.coins >= this.cost(k) && w.phase === "run") {
        this.armed = this.armed === k ? null : k;
        audio.play("ui");
      } else audio.play("badtap");
      this.refresh();
      return;
    }
    this.suppressClick = performance.now();
    const overTray = !!document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-tray], [data-hud-control]");
    if (h.valid && !overTray && h.land) {
      const { tvx, tvz } = this.throwVel(h);
      w.drop(h.kind, h.x, h.z, { y: h.y, vx: tvx, vz: tvz, yaw: h.yaw, wy: -h.vx * 0.9 + (Math.random() - 0.5) });
    } else if (!overTray) w.drop(h.kind, -999, -999);
    this.refresh();
  };
  onCancel = (e: PointerEvent) => {
    if (this.hand?.pid === e.pointerId) this.cancelHold();
  };
  cancelHold() {
    if (this.hand) {
      this.hand = null;
      if (this.snap) this.refresh();
    }
  }
  private throwVel(h: Hand) {
    const k = 0.5;
    let tvx = h.vx * k, tvz = h.vz * k;
    const m = Math.hypot(tvx, tvz);
    if (m > THROW_MAX) { tvx *= THROW_MAX / m; tvz *= THROW_MAX / m; }
    return { tvx, tvz };
  }
  private updateHand(dt: number, now: number) {
    const h = this.hand;
    if (!h || !h.active) return;
    const g = this.groundPoint(h);
    h.gx = g.x; h.gz = g.z;
    const om = 24;
    // exact critically-damped spring (unconditionally stable at any frame time)
    const e = Math.exp(-om * dt);
    for (const ax of ["x", "z"] as const) {
      const g = ax === "x" ? h.gx : h.gz;
      const pos = h[ax], vel = ax === "x" ? h.vx : h.vz;
      const dx = pos - g, tmp = (vel + om * dx) * dt;
      h[ax] = g + (dx + tmp) * e;
      const nv = (vel - om * tmp) * e;
      if (ax === "x") h.vx = nv; else h.vz = nv;
    }
    h.t += dt;
    h.y += (HAND_Y - h.y) * (1 - Math.exp(-dt * 8));
    // pendulum sway: the toy lags behind the hand and swings
    const tx = Math.max(-0.55, Math.min(0.55, -h.vx * 0.075)), tz = Math.max(-0.55, Math.min(0.55, -h.vz * 0.075));
    h.svx += ((tx - h.sx) * 150 - h.svx * 8) * dt;
    h.svz += ((tz - h.sz) * 150 - h.svz * 8) * dt;
    h.sx += h.svx * dt; h.sz += h.svz * dt;
    h.yaw = -0.4 + Math.sin(now * 3.2) * 0.18 + h.vx * 0.05;
    const { tvx, tvz } = this.throwVel(h);
    const land = predictLanding(h.kind, h.x, h.y, h.z, tvx, tvz, this.world.windFn);
    h.land = land;
    const w = this.world;
    h.valid = w.canDrop(land.x, land.z) && w.coins >= this.cost(h.kind) && w.lv.objects.includes(h.kind) && w.phase === "run";
  }

  // ---------- main loop ----------
  private frame(now: number) {
    const r = this.renderer;
    if (!r) return;
    const elapsed = Math.max(0, (now - this.last) / 1000);
    const dt = Math.min(0.05, elapsed);
    this.last = now;
    // Count submitted render frames, not rAF callbacks or clamped physics dt.
    this.frames = r.framesSubmitted;
    this.fpsT += elapsed;
    if (this.fpsT > 0.7) {
      this.fps = Math.round((this.frames - this.lastPresented) / this.fpsT);
      this.lastPresented = this.frames; this.fpsT = 0;
    }
    // Pause the world during a lost context; resume the exact same world after
    // restoration and texture re-upload. Do not fast-forward or consume the timer.
    if (r.blocked) {
      this.cancelHold();
      this.updateWindAudio(now, false);
      if (r.lost || r.recoveryError || !r.bedReady) return;
      r.render(this.world, 0, this.ui, now / 1000);
      return;
    }
    const w = this.world;
    const playing = this.screen === "play";
    const running = !(playing && this.paused) && this.screen !== "guide";
    if (running) {
      if (this.screen === "home" || this.screen === "map" || this.screen === "brief" || this.screen === "settings") this.ambientLife(dt, w);
      w.advance(dt);
      if (this.lab && w.coins < 12) w.coins = 60;
    }
    this.updateWindAudio(now, running && playing && !this.paused);
    this.updateHand(dt, now / 1000);
    // events: audio / haptics / state transitions (renderer consumes the same array afterwards)
    if (w.events.length) this.handleEvents(w.events);
    if (playing && !this.lab && w.phase === "end" && w.result && !this.result) {
      if (!this.endAt) this.endAt = now + 900;
      else if (now > this.endAt) this.finishLevel(w.result);
    }
    const home = !playing && !(this.screen === "guide" && this.guideReturn === "play");
    const tv = this.hand?.active ? this.throwVel(this.hand) : null;
    const heldToy: HeldToy | null =
      this.hand?.active
        ? { kind: this.hand.kind, x: this.hand.x, z: this.hand.z, y: this.hand.y, vx: tv!.tvx, vz: tv!.tvz, yaw: this.hand.yaw, tx: this.hand.sx, tz: this.hand.sz, valid: this.hand.valid, land: this.hand.land, scale: 1 + 0.12 * Math.exp(-this.hand.t * 6) * Math.sin(this.hand.t * 30) }
        : null;
    this.ui = {
      held: heldToy, commandId: this.commanding, commandPoint: this.commandPoint, lang: this.lang,
      insets: home ? (this.screen === "home" ? this.homeInsets : (this.screen === "brief" ? { top: 70, bottom: 500 } : { top: 110, bottom: 120 })) : this.hudInsets,
      mode: this.screen === "home" ? "menu" : home ? "home" : "play",
    };
    r.render(w, dt, this.ui, now / 1000);
    // Only reveal the game once the actual water texture and first real frame exist.
    if (!this.bootFinishing && window.RIPPLE_BOOT && r.bedReady && !r.lost && r.w > 1 && r.h > 1) {
      this.bootFinishing = true;
      window.RIPPLE_BOOT.step(4, this.tr("Ready to ripple", "Mặt hồ đã sẵn sàng"));
      requestAnimationFrame(() => window.RIPPLE_BOOT?.finish());
    }
    if (now - this.lastSnap > 70 || (this.hand?.active && now - this.lastSnap > 40)) {
      this.lastSnap = now;
      this.refresh();
    }
  }

  private lastWindAudio = 0;
  private windAudioOn = false;
  private updateWindAudio(now: number, live: boolean) {
    if (now - this.lastWindAudio < 90) return;
    this.lastWindAudio = now;
    const w = this.world;
    if (!live || !w.wind) {
      if (this.windAudioOn) {
        audio.setWind(null);
        this.windAudioOn = false;
      }
      return;
    }
    const info = w.wind.info(w.time, 1, 1);
    const gp = w.wind.gustPan();
    const ta = w.toyAudio();
    this.windAudioOn = true;
    audio.setWind({
      speed: info.speed + gp.amp * 0.15,
      gust: Math.min(1, info.gust + gp.amp / 8),
      pan: gp.amp > 0.4 ? gp.x / 6 : 0,
      leaves: w.terrain.some((t) => t.kind === "reeds") ? 1 : 0.6,
      shelter: w.wind.shelter(0, 0.5),
      sail: ta.sail,
      drogue: ta.drogue,
    });
  }

  private ambientLife(dt: number, w: World) {
    this.ambient -= dt;
    if (this.ambient <= 0 && w.sandbox) {
      this.ambient = 1.6 + Math.random() * 2.8;
      const a = Math.random() * 6.283, d = Math.random() * 3.6;
      const x = Math.cos(a) * d, z = 0.2 + Math.sin(a) * d;
      w.water.crater(x, z, 0.2, 0.1);
      w.events.push({ e: "splash", x, z, kind: "ball", speed: 5, energy: 4, depth: 0.1, r: 0.2, jet: 0.1, id: 0 });
    }
  }

  private handleEvents(evs: Ev[]) {
    const haptic = (ms: number) => {
      if (this.save.settings.haptics && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* ignore */ }
    };
    for (const e of evs) {
      switch (e.e) {
        case "tap": audio.play("tap"); break;
        case "buoyhit": audio.play("hit", { v: e.s * 0.6 }); break;
        case "badtap": audio.play("badtap"); break;
        case "drop": audio.play("drop"); break;
        case "land": if (e.kind !== "ball" || this.screen === "play") audio.play("land", { kind: e.kind }); break;
        case "hit": audio.play("hit", { v: e.s }); break;
        case "merge": audio.play("merge", { tier: e.tier }); haptic(12); break;
        case "swap": audio.play("swap"); break;
        case "capture": audio.play(e.ok ? "capture" : "lost", { combo: e.combo, tier: e.tier }); haptic(e.ok ? 18 : 40); break;
        case "rebound": audio.play("land", { kind: "bowling" }); break;
        case "anchor": audio.play("ui"); break;
        case "squeeze": audio.play("land", { kind: "sponge" }); break;
        case "dry": audio.play("badtap"); break;
        case "aim": audio.play("ui"); break;
        case "explode": audio.play("explode"); haptic(60); break;
        case "hop": audio.play("hop"); break;
        case "bonk": audio.play("bonk"); haptic(10); break;
        case "drift": audio.play("lost"); break;
        case "timeup": audio.play("tick"); break;
        case "gust": {
          const w = this.world;
          const gp = w.wind?.gustPan();
          audio.play("gust", { v: e.amp, pan: gp ? gp.x / 6 : 0 });
          if (e.amp >= 3) haptic(8);
          if (w.lv.finale) audio.play("chime", { tier: Math.min(10, Math.round(e.amp * 1.6)) });
          break;
        }
        case "puff": audio.play("puff", { pan: (e.x || 0) / 6 }); haptic(6); break;
        case "gift": audio.play("chute", { pan: (e.x || 0) / 6 }); break;
        case "catch": if (e.inside) audio.play("star", { v: 0 }); break;
        case "terrainhit": audio.play("hit", { v: Math.min(3, e.s * 0.6) }); break;
        case "wood_knock": audio.play("wood_knock", { v: Math.min(3, e.s * 0.65), pan: (e.x || 0) / 6 }); haptic(8); break;
        case "reed_brush": audio.play("reed_brush", { v: Math.min(3, e.s * 0.6), pan: (e.x || 0) / 6 }); break;
        case "sail_trim": audio.play("sail_trim", { pan: (e.x || 0) / 6 }); haptic(9); break;
        case "sail_luff": audio.play("sail_luff", { pan: (e.x || 0) / 6 }); break;
        case "vane_set": audio.play("vane_set", { pan: (e.x || 0) / 6 }); haptic(10); break;
        case "drogue_lock": audio.play("drogue_lock", { pan: (e.x || 0) / 6 }); haptic(12); break;
        case "drogue_release": audio.play("drogue_release", { pan: (e.x || 0) / 6 }); haptic(14); break;
        case "finale_exhale": audio.play("finale_exhale"); haptic(15); break;
      }
    }
  }

  private finishLevel(r: Result) {
    const lv = ALL_LEVELS[this.levelIndex];
    const prev = this.save.levels[lv.id];
    const newBest = !prev || r.count > prev.stars || r.score > prev.best;
    let unlocked: ObjKind | undefined;
    if (r.pass) {
      if (lv.unlocks && (prev?.stars ?? 0) <= 0) unlocked = lv.unlocks;
      this.save = { ...this.save, levels: { ...this.save.levels, [lv.id]: { stars: Math.max(prev?.stars ?? 0, r.count), best: Math.max(prev?.best ?? 0, r.score) } } };
      this.store();
    }
    this.result = { ...r, newBest, unlocked, prevStars: prev?.stars ?? 0 };
    audio.play(r.pass ? "win" : "fail");
    if (r.pass) for (let i = 0; i < r.count; i++) setTimeout(() => audio.play("star", { v: i }), 500 + i * 380);
    this.refresh();
  }

  totalStars() {
    return totalStars(this.save);
  }
}

export const game = new Game();
export { ALL_LEVELS, DT };
if (typeof window !== "undefined") (window as any).__game = game;
