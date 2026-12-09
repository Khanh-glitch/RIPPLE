// Shared definitions: tiers, colours, scoring, object catalogue, level schema, zone SDF.
// Pure data / pure functions only (no DOM, no three) so the same code runs headless for verification.

export type LText = { en: string; vi: string };
export const L = (en: string, vi: string): LText => ({ en, vi });

// ---------- Colours ----------
export const COLORS = [
  { id: 0, name: L("Coral", "San hô"), hex: "#ff4f5e", sym: "tri" },
  { id: 1, name: L("Sun", "Nắng"), hex: "#ffc21a", sym: "star" },
  { id: 2, name: L("Leaf", "Lá"), hex: "#37d36b", sym: "sq" },
  { id: 3, name: L("Grape", "Nho"), hex: "#a05cff", sym: "dia" },
] as const;

// ---------- Size tiers ----------
export const R1 = 0.42;
export const GROW = 1.25;
export const radiusOf = (t: number) => R1 * Math.pow(GROW, t - 1);
/** Hole radius that admits every ball up to tier t but never tier t+1 (radius(t+1)=1.25*radius(t) > 1.2*radius(t)). */
export const holeRadius = (t: number) => radiusOf(t) * 1.2;
export const massOf = (r: number) => (r / R1) * (r / R1);

// ---------- Score ----------
// Rebalanced from the starter 2^L-1 (1,3,7,15,31) after solver playtests: with raw 1,3,7 the combo bonus
// out-scored merging (4 quick L1 captures > one L3). Now x10 and ~2.5x per tier: merging two L(n) always beats
// banking both (+50%, +33%, +25%, +20%) and the combo bonus (max +10%, proportional) preserves merge value.
const SCORE = [0, 10, 30, 80, 200, 480, 1120, 2560];
export const scoreOf = (t: number): number => (t < SCORE.length ? SCORE[t] : Math.round(scoreOf(t - 1) * 2.4));
export const COMBO_WINDOW = 2.6;
export const comboBonus = (base: number, combo: number) => Math.round(base * 0.025 * (Math.min(combo, 5) - 1));

// ---------- Objects (spendable) ----------
export type ObjKind = "pebble" | "bowling" | "bomb" | "duck" | "sponge" | "fish" | "frog";
export interface ObjDef {
  kind: ObjKind;
  cost: number;
  emoji: string;
  name: LText;
  desc: LText;
  tip: LText;
  r: number; // collider radius (0 = no body)
  fall: number; // seconds until it hits the water
}
export const OBJECTS: Record<ObjKind, ObjDef> = {
  pebble: {
    kind: "pebble", cost: 1, emoji: "🪨", r: 0, fall: 0.22,
    name: L("Pebble", "Đá cuội"),
    desc: L("A sharp, narrow plop. Bonks any ball it lands on.", "Một cú plop gọn và hẹp. Đập thẳng vào bóng nếu rơi trúng."),
    tip: L("Precision nudge", "Đẩy chính xác"),
  },
  duck: {
    kind: "duck", cost: 2, emoji: "🦆", r: 0.62, fall: 0.28,
    name: L("Rubber Duck", "Vịt cao su"),
    desc: L("Floats for the whole level. A drifting bumper that balls bounce off.", "Nổi suốt màn. Một cái cản trôi lềnh bềnh để bóng nảy lại."),
    tip: L("Floating wall", "Tường nổi"),
  },
  sponge: {
    kind: "sponge", cost: 3, emoji: "🧽", r: 0.6, fall: 0.25,
    name: L("Sponge", "Bọt biển"),
    desc: L("Drinks up waves around it for 14s. Park a ball in the calm.", "Hút sóng quanh nó trong 14 giây. Đỗ bóng vào vùng lặng."),
    tip: L("Calm zone", "Vùng lặng"),
  },
  bomb: {
    kind: "bomb", cost: 4, emoji: "🎈", r: 0.46, fall: 0.3,
    name: L("Water Bomb", "Bom nước"),
    desc: L("Floats and drifts, then bursts after 2s: a big ring plus a blast.", "Nổi và trôi, nổ sau 2 giây: sóng lớn cùng xung nổ."),
    tip: L("Delayed blast", "Nổ trễ"),
  },
  fish: {
    kind: "fish", cost: 4, emoji: "🐟", r: 0.42, fall: 0.25,
    name: L("Toy Fish", "Cá đồ chơi"),
    desc: L("Swims at the nearest ball for 3s and shoves it along the line.", "Bơi về phía bóng gần nhất 3 giây và đẩy nó theo đường thẳng."),
    tip: L("Aimed push", "Đẩy có hướng"),
  },
  frog: {
    kind: "frog", cost: 4, emoji: "🐸", r: 0.4, fall: 0.3,
    name: L("Toy Frog", "Ếch đồ chơi"),
    desc: L("Hops 3 times toward the nearest ball; each landing is a wave pulse.", "Nhảy 3 lần về phía bóng gần nhất; mỗi lần đáp là một xung sóng."),
    tip: L("Pulse chain", "Chuỗi xung"),
  },
  bowling: {
    kind: "bowling", cost: 5, emoji: "🎳", r: 0, fall: 0.38,
    name: L("Bowling Ball", "Bóng bowling"),
    desc: L("Digs a deep crater: balls slide in, then the rebound ring throws them out.", "Đào một hố sâu: bóng trượt vào, rồi sóng bật lại hất chúng ra."),
    tip: L("Gather & scatter", "Gom rồi tán"),
  },
};
export const OBJ_ORDER: ObjKind[] = ["pebble", "duck", "sponge", "bomb", "fish", "frog", "bowling"];

// ---------- Level schema ----------
export interface ZonePrim { t: "c" | "b"; x: number; z: number; a: number; b: number; r: number }
export type Cond =
  | { k: "score"; v: number }
  | { k: "tier"; v: number } // captured a ball of at least tier v
  | { k: "combo"; v: number }
  | { k: "noloss" }
  | { k: "budget"; v: number } // coins left at the end
  | { k: "merges"; v: number }
  | { k: "swaps"; v: number }
  | { k: "time"; v: number } // seconds left at the end
  | { k: "clear" } // every ball resolved
  | { k: "object"; kind: ObjKind; v: number } // landed/used object
  | { k: "assist"; kind: ObjKind; v: number }; // banked balls affected by the object
export interface BallDef { x: number; z: number; c: number; t: number }
export interface HoleDef { x: number; z: number; c: number; t: number }
export interface ModDef { type: "current" | "wind"; x: number; z: number } // data-driven environment modifiers (future chapters)
export interface LevelDef {
  id: string;
  name: LText;
  zone: ZonePrim[];
  balls: BallDef[];
  holes: HoleDef[];
  time: number;
  budget: number;
  objects: ObjKind[];
  minScore: number;
  stars: [Cond[], Cond[], Cond[]];
  hints: LText[];
  unlocks?: ObjKind;
  camZ?: number;
  mods?: ModDef[];
}
export interface ChapterDef { id: number; name: LText; tagline: LText; levels: LevelDef[]; locked?: boolean }

// ---------- Zone signed distance (negative inside) ----------
function sdPrim(p: ZonePrim, x: number, z: number) {
  const dx = x - p.x, dz = z - p.z;
  if (p.t === "c") return Math.hypot(dx, dz) - p.a;
  const qx = Math.abs(dx) - (p.a - p.r), qz = Math.abs(dz) - (p.b - p.r);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - p.r;
}
export const ZONE_K = 0.9;
export function zoneSd(zone: ZonePrim[], x: number, z: number) {
  let d = sdPrim(zone[0], x, z);
  for (let i = 1; i < zone.length; i++) {
    const e = sdPrim(zone[i], x, z);
    const h = Math.max(ZONE_K - Math.abs(d - e), 0) / ZONE_K;
    d = Math.min(d, e) - h * h * ZONE_K * 0.25;
  }
  return d;
}

export const DT = 1 / 60;
