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
export const scoreOf = (t: number): number =>
  t < SCORE.length ? SCORE[t] : Math.round(scoreOf(t - 1) * 2.4);
export const COMBO_WINDOW = 2.6;
export const comboBonus = (base: number, combo: number) =>
  Math.round(base * 0.025 * (Math.min(combo, 5) - 1));

// ---------- Objects (spendable) ----------
export type ObjKind =
  | "pebble"
  | "bowling"
  | "bomb"
  | "duck"
  | "sponge"
  | "fish"
  | "frog";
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
    kind: "pebble",
    cost: 1,
    emoji: "🪨",
    r: 0,
    fall: 0.22,
    name: L("Pebble", "Đá cuội"),
    desc: L(
      "A precise strike on one ball, with very little disturbance to its neighbors. Aim just behind your target.",
      "Búng một bóng, ít làm xáo trộn bóng bên cạnh. Ngắm sát phía sau bóng cần đẩy.",
    ),
    tip: L("Precision nudge", "Đẩy chính xác"),
  },
  duck: {
    kind: "duck",
    cost: 2,
    emoji: "🦆",
    r: 0.62,
    fall: 0.28,
    name: L("Rubber Duck", "Vịt cao su"),
    desc: L(
      "A rubber bumper. Tap it to release its anchor; move it with waves, then tap again to pin its new position.",
      "Chạm vịt để nhả neo, dùng sóng di chuyển, rồi chạm lại để neo tại chỗ mới.",
    ),
    tip: L("Bank-shot bumper", "Cản bóng có neo"),
  },
  sponge: {
    kind: "sponge",
    cost: 3,
    emoji: "🧽",
    r: 0.6,
    fall: 0.25,
    name: L("Sponge", "Bọt biển"),
    desc: L(
      "Absorbs waves into stored energy and brakes balls. Tap a charged sponge to squeeze a wave out and briefly open its calm zone.",
      "Hút sóng để tích nước và hãm bóng. Khi vạch sáng, chạm để vắt ra một sóng và tạm mở vùng hãm.",
    ),
    tip: L("Absorb & release", "Hút rồi vắt sóng"),
  },
  bomb: {
    kind: "bomb",
    cost: 4,
    emoji: "🎈",
    r: 0.46,
    fall: 0.3,
    name: L("Water Bomb", "Bom nước"),
    desc: L(
      "Pops after 2 seconds, or when you tap it. Choose the moment to scatter a cluster or ignite a bomb chain.",
      "Tự nổ sau 2 giây; chạm để nổ sớm đúng lúc. Có thể kích nổ bom bên cạnh.",
    ),
    tip: L("Choose the blast moment", "Chọn thời điểm nổ"),
  },
  fish: {
    kind: "fish",
    cost: 4,
    emoji: "🐟",
    r: 0.42,
    fall: 0.25,
    name: L("Toy Fish", "Cá đồ chơi"),
    desc: L(
      "A 6-second motor. Tap the fish, then tap water to choose its heading; it only pushes balls ahead of its nose.",
      "Động cơ 6 giây. Chạm cá rồi chạm nước để chỉ hướng; cá chỉ đẩy bóng phía trước mũi.",
    ),
    tip: L("Steer the thrust", "Lái hướng đẩy"),
  },
  frog: {
    kind: "frog",
    cost: 4,
    emoji: "🐸",
    r: 0.4,
    fall: 0.3,
    name: L("Toy Frog", "Ếch đồ chơi"),
    desc: L(
      "Three wave pulses along a route. Tap the frog, then a destination to route its remaining hops. You choose the collisions.",
      "Ba nhịp sóng theo đường bạn chỉ. Chạm ếch rồi chạm đích để đổi đường các cú nhảy còn lại.",
    ),
    tip: L("Route three pulses", "Vạch đường ba nhịp"),
  },
  bowling: {
    kind: "bowling",
    cost: 5,
    emoji: "🎳",
    r: 0,
    fall: 0.38,
    name: L("Bowling Ball", "Bóng bowling"),
    desc: L(
      "Sinks into a broad, damped trough. Gathers balls for one second, then settles with a soft ripple. Set up a merge or a later blast.",
      "Chìm tạo vùng trũng gom và làm chậm bóng trong 1 giây. Tụ cụm để ghép hoặc chuẩn bị một cú nổ.",
    ),
    tip: L("Gather the cluster", "Gom và tụ cụm"),
  },
};
export const OBJ_ORDER: ObjKind[] = [
  "pebble",
  "duck",
  "sponge",
  "bomb",
  "fish",
  "frog",
  "bowling",
];

// ---------- Level schema ----------
export interface ZonePrim {
  t: "c" | "b";
  x: number;
  z: number;
  a: number;
  b: number;
  r: number;
}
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
  | { k: "assist"; kind: ObjKind | "wind"; v: number } // banked balls affected by the object (or carried by wind)
  | { k: "assists"; v: number } // banked balls helped by any toy
  | { k: "lee"; v: number } // balls banked after resting in a wind shadow
  | { k: "gift"; v: number }; // parachuted toys that changed the outcome
export interface BallDef {
  x: number;
  z: number;
  c: number;
  t: number;
}
export interface HoleDef {
  x: number;
  z: number;
  c: number;
  t: number;
}
// ---------- Wind (chapter 02) — pure data, consumed by engine/wind.ts ----------
/** A travelling gust front. `lane` limits it to a strip [centre, half-width] across the wind direction. */
export interface GustDef {
  at: number; // game-clock second the front enters the lake
  amp: number; // peak extra wind speed
  width?: number;
  speed?: number; // front travel speed (units/s)
  dir?: number;
  lane?: [number, number];
}
/** A region with its own wind direction (cross-winds, channelled flow). Speed = base*gain + add. */
export interface StreamDef {
  shape: ZonePrim;
  dir: number;
  gain: number;
  add: number;
  soft?: number;
}
export interface WindDef {
  dir: number; // radians; the wind blows toward (cos, sin) in (x, z)
  keys: [number, number][]; // [game second, base speed]
  dirKeys?: [number, number][];
  loop?: number;
  gusts?: GustDef[];
  auto?: { every: [number, number]; amp: [number, number]; width: number; speed: number; from?: number; until?: number };
  streams?: StreamDef[];
  turb?: number; // 0..1 background gustiness
  forecast?: boolean; // show the forecast ribbon in the HUD
}
/** Landscape that blocks, shelters and absorbs. */
export interface TerrainDef {
  kind: "rock" | "isle" | "reeds";
  x: number;
  z: number;
  r: number;
  seed?: number;
}
/** Parachute drops (Level 15): toys float down on canopies carried by the wind. */
export interface GiftPlan {
  from: number;
  every: [number, number];
  kinds: ObjKind[]; // each is used exactly once per run (order shuffled)
  x: [number, number];
  z: [number, number];
  altitude?: number;
}
export interface ModDef {
  type: "current" | "wind";
  x: number;
  z: number;
} // data-driven environment modifiers (future chapters)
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
  wind?: WindDef;
  terrain?: TerrainDef[];
  gifts?: GiftPlan;
  finale?: boolean; // let the lake exhale before the result card
}
export interface ChapterDef {
  id: number;
  mood?: string;
  name: LText;
  tagline: LText;
  levels: LevelDef[];
  locked?: boolean;
}

// ---------- Zone signed distance (negative inside) ----------
function sdPrim(p: ZonePrim, x: number, z: number) {
  const dx = x - p.x,
    dz = z - p.z;
  if (p.t === "c") return Math.hypot(dx, dz) - p.a;
  const qx = Math.abs(dx) - (p.a - p.r),
    qz = Math.abs(dz) - (p.b - p.r);
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) +
    Math.min(Math.max(qx, qz), 0) -
    p.r
  );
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

// One geometry source for the visible buoy floats and their ball colliders.
export const BUOY_RADIUS = 0.17;
export function buoyPoints(zone: ZonePrim[]): { x: number; z: number }[] {
  const cx = zone.reduce((s, p) => s + p.x, 0) / zone.length;
  const cz = zone.reduce((s, p) => s + p.z, 0) / zone.length;
  const poly: { x: number; z: number }[] = [];
  for (let i = 0; i < 360; i++) {
    const a = (i / 360) * Math.PI * 2,
      dx = Math.cos(a),
      dz = Math.sin(a);
    let lo = 0,
      hi = 14;
    for (let k = 0; k < 22; k++) {
      const mid = (lo + hi) / 2;
      if (zoneSd(zone, cx + dx * mid, cz + dz * mid) < 0) lo = mid;
      else hi = mid;
    }
    poly.push({ x: cx + dx * lo, z: cz + dz * lo });
  }
  const pts = [poly[0]];
  let distance = 0;
  for (let i = 1; i < poly.length; i++) {
    distance += Math.hypot(
      poly[i].x - poly[i - 1].x,
      poly[i].z - poly[i - 1].z,
    );
    if (distance >= 0.72) {
      distance = 0;
      pts.push(poly[i]);
    }
  }
  return pts;
}

// Mechanical roles, shared with aiming and the in-game effect display.
export const TOOL_RULES = {
  pebble: { reach: 0.26, strike: 4.4, wave: 0.22, width: 0.2 },
  duck: { anchor: 18, damping: 6, restitution: 0.95 },
  sponge: {
    radius: 2.2,
    life: 18,
    absorb: 0.24,
    brake: 4.8,
    anchor: 25,
    damping: 7,
    capacity: 1,
    minimum: 0.15,
    refill: 3,
    release: 0.65,
  },
  bomb: { radius: 3.3, fuse: 2, blast: 7.2, chain: 0.18 },
  fish: { life: 6, speed: 2.8, motor: 8, steering: 4, reach: 0.22 },
  frog: { hops: 3, reach: 2.0, kick: 3.1, jump: 2.6, wave: 0.62 },
  bowling: { radius: 3.3, gather: 1, life: 1.5, pull: 7.5, rebound: 0.18 },
} as const;

// ---------- Wind coupling constants (shared by simulation, prediction and UI) ----------
export const WIND_RULES = {
  /** surface drift: acceleration = drag * sail * |rel| * rel (rel = air velocity - body velocity) */
  drag: 0.072,
  /** toys in flight relax toward the local air velocity at this multiple of their air drag */
  airRate: 1.25,
  /** how fast a parachute follows the air */
  chuteFollow: 1.7,
  chuteFall: 1.15,
  /** a canopy only drifts at this fraction of the air speed (it hangs, it does not sail) */
  chuteWind: 0.3,
};
/** Wind catch (area / mass) of every body kind; balls scale down with tier (see sailOfBall). */
export const SAIL: Record<ObjKind, number> = {
  pebble: 0.1,
  bowling: 0.05,
  duck: 1.7,
  sponge: 0.5,
  bomb: 1.15,
  fish: 0.85,
  frog: 0.9,
};
export const sailOfBall = (t: number) => 1 / Math.pow(massOf(radiusOf(t)), 0.6);
