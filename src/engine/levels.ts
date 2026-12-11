// Chapter 01 — Stillwater. Pure data: add chapters/levels/modifiers without touching gameplay code.
import { L, type ChapterDef, type LevelDef, type ZonePrim, type ObjKind } from "./defs";

const circ = (x: number, z: number, r: number): ZonePrim => ({
  t: "c",
  x,
  z,
  a: r,
  b: r,
  r: 0,
});
const box = (
  x: number,
  z: number,
  a: number,
  b: number,
  r: number,
): ZonePrim => ({ t: "b", x, z, a, b, r });
const B = (x: number, z: number, c: number, t = 1) => ({ x, z, c, t });
const H = (x: number, z: number, c: number, t: number) => ({ x, z, c, t });

const lv: LevelDef[] = [
  {
    id: "1-1",
    name: L("First Ripple", "Gợn sóng đầu tiên"),
    zone: [circ(0, 0, 4.2)],
    balls: [B(-2.0, -1.8, 0), B(2.1, -0.6, 0), B(-0.6, 2.0, 0)],
    holes: [H(0.4, -3.0, 0, 2)],
    time: 60,
    budget: 0,
    objects: [],
    minScore: 20,
    stars: [
      [{ k: "score", v: 20 }],
      [{ k: "score", v: 30 }],
      [{ k: "combo", v: 3 }, { k: "clear" }],
    ],
    hints: [
      L(
        "Tap the water. Waves push balls away from the tap.",
        "Chạm mặt nước. Sóng đẩy bóng ra xa chỗ chạm.",
      ),
      L(
        "Roll every coral ball into the coral ring.",
        "Lăn mọi bóng san hô vào vòng san hô.",
      ),
    ],
  },
  {
    id: "1-2",
    name: L("Two Become One", "Hai thành một"),
    zone: [circ(0, 0, 4.2)],
    balls: [B(-0.9, 0, 0), B(0.9, 0, 0)],
    holes: [H(2.9, 0, 0, 2)],
    time: 45,
    budget: 0,
    objects: [],
    unlocks: "pebble",
    minScore: 10,
    stars: [
      [{ k: "score", v: 10 }],
      [{ k: "score", v: 20 }],
      [{ k: "score", v: 30 }, { k: "tier", v: 2 }, { k: "clear" }],
    ],
    hints: [
      L(
        "Two small balls can become one more valuable ball. Try a tap to their left.",
        "Hai bóng nhỏ hợp thành một bóng giá trị hơn. Thử chạm phía trái hai bóng.",
      ),
      L(
        "Bank a Tier 2 ball for all three stars.",
        "Thu bóng cấp 2 để đạt cả ba sao.",
      ),
    ],
  },
  {
    id: "1-3",
    name: L("Swap Meet", "Đổi màu"),
    zone: [box(0, 0, 3.6, 4.8, 1.6)],
    balls: [B(-1.8, -2.6, 0), B(1.8, -2.6, 1), B(-1.8, 0.2, 0), B(1.8, 0.2, 1)],
    holes: [H(-2.2, 3.2, 1, 2), H(2.2, 3.2, 0, 2)],
    time: 70,
    budget: 3,
    objects: ["pebble"],
    unlocks: "duck",
    minScore: 20,
    stars: [
      [{ k: "score", v: 20 }],
      [{ k: "score", v: 30 }],
      [
        { k: "swaps", v: 1 },
        { k: "assist", kind: "pebble", v: 1 },
      ],
    ],
    hints: [
      L(
        "Different colours swap when they touch.",
        "Hai màu khác nhau sẽ đổi màu khi chạm nhau.",
      ),
      L(
        "Coins buy objects. Pebbles give a sharp push.",
        "Xu mua vật thể. Đá cuội tạo cú đẩy gọn.",
      ),
    ],
  },
  {
    id: "1-4",
    name: L("Right Size", "Đúng cỡ"),
    zone: [box(0, 0, 4.2, 4.4, 2)],
    balls: [B(-2, -2, 0, 2), B(1.5, -2.5, 0), B(-1.5, 0.5, 1), B(2, 1, 1, 2)],
    holes: [H(-2.6, 3.0, 0, 1), H(2.6, 3.0, 1, 2)],
    time: 80,
    budget: 4,
    objects: ["pebble", "duck"],
    unlocks: "sponge",
    minScore: 40,
    stars: [
      [{ k: "score", v: 40 }],
      [{ k: "score", v: 60 }],
      [
        { k: "score", v: 70 },
        { k: "tier", v: 2 },
        { k: "swaps", v: 1 },
      ],
    ],
    hints: [
      L(
        "A ball too big for a ring just rides over it.",
        "Bóng quá to sẽ không lọt vòng, chỉ trượt qua.",
      ),
      L(
        "Wrong colour in a ring? It's lost. Swap first!",
        "Sai màu mà rơi vào vòng sẽ mất bóng. Hãy đổi màu trước!",
      ),
    ],
  },
  {
    id: "1-5",
    name: L("Calm Corner", "Góc lặng"),
    zone: [{ t: "b", x: 0, z: 0, a: 4.2, b: 4.6, r: 1.3 }],
    balls: [
      { x: -0.3, z: -1.8, c: 0, t: 1 },
      { x: -1.3, z: 1.8, c: 1, t: 1 },
      { x: -0.1, z: 2.5, c: 1, t: 1 },
    ],
    holes: [
      { x: 1.4, z: -1.8, c: 0, t: 1 },
      { x: 2.5, z: 1.8, c: 1, t: 2 },
    ],
    time: 55,
    budget: 5,
    objects: ["pebble", "duck", "sponge"],
    unlocks: "bomb",
    minScore: 20,
    stars: [
      [{ k: "score", v: 20 }],
      [{ k: "score", v: 30 }],
      [
        { k: "score", v: 40 },
        { k: "assist", kind: "sponge", v: 1 },
        { k: "merges", v: 1 },
        { k: "clear" },
      ],
    ],
    hints: [
      L(
        "A sponge creates a calm pocket. Use its physical contact and damped water to guide the coral ball.",
        "Bọt biển tạo vùng nước lặng. Dùng tương tác vật lý và vùng giảm sóng để hướng bóng đỏ.",
      ),
    ],
  },
  {
    id: "1-6",
    name: L("Chain Reaction", "Phản ứng dây chuyền"),
    zone: [circ(-1.4, -2.0, 3.1), circ(1.4, 2.2, 3.3)],
    balls: [
      B(-1.0, -2.0, 0),
      B(0.2, -1.8, 0),
      B(1.4, 0.4, 0, 2),
      B(-2.4, -3.2, 1),
      B(1.8, 3.0, 1),
    ],
    holes: [H(2.2, 4.0, 0, 3), H(-2.6, -0.2, 1, 2)],
    time: 80,
    budget: 6,
    objects: ["pebble", "duck", "bomb"],
    unlocks: "fish",
    minScore: 50,
    stars: [
      [{ k: "score", v: 50 }],
      [{ k: "score", v: 70 }],
      [
        { k: "score", v: 90 },
        { k: "merges", v: 2 },
        { k: "tier", v: 3 },
      ],
    ],
    hints: [
      L(
        "Merges can trigger more merges. Line them up.",
        "Hợp nhất có thể kéo theo hợp nhất khác. Hãy xếp thẳng hàng.",
      ),
    ],
  },
  {
    id: "1-7",
    name: L("Fish Courier", "Cá đưa thư"),
    zone: [{ t: "b", x: 0, z: 0, a: 4.1, b: 4.5, r: 1.3 }],
    balls: [
      { x: -0.3, z: -1.7, c: 0, t: 2 },
      { x: -1.5, z: 2.2, c: 1, t: 1 },
      { x: 0.3, z: 2.2, c: 2, t: 1 },
    ],
    holes: [
      { x: 2, z: -1.7, c: 0, t: 2 },
      { x: -2.8, z: 3.2, c: 1, t: 1 },
      { x: 2.3, z: 2.2, c: 2, t: 1 },
    ],
    time: 55,
    budget: 6,
    objects: ["pebble", "duck", "fish"],
    unlocks: "frog",
    minScore: 30,
    stars: [
      [{ k: "score", v: 30 }],
      [{ k: "score", v: 40 }],
      [
        { k: "score", v: 50 },
        { k: "assist", kind: "fish", v: 1 },
        { k: "clear" },
        { k: "noloss" },
      ],
    ],
    hints: [
      L(
        "Send the fish behind the heavy coral ball; it swims toward the nearest ball.",
        "Thả cá phía sau bóng đỏ lớn; cá bơi về quả bóng gần nhất.",
      ),
    ],
  },
  {
    id: "1-8",
    name: L("Hop & Merge", "Nhảy và hợp nhất"),
    zone: [{ t: "b", x: 0, z: 0, a: 4.2, b: 4.6, r: 1.4 }],
    balls: [
      { x: -0.3, z: -1.9, c: 0, t: 1 },
      { x: -1.3, z: 1.7, c: 1, t: 1 },
      { x: 0.3, z: 1.7, c: 1, t: 1 },
    ],
    holes: [
      { x: 1.8, z: -1.9, c: 0, t: 1 },
      { x: 2.8, z: 1.7, c: 1, t: 2 },
    ],
    time: 55,
    budget: 6,
    objects: ["pebble", "duck", "frog", "sponge"],
    unlocks: "bowling",
    minScore: 20,
    stars: [
      [{ k: "score", v: 20 }],
      [{ k: "score", v: 30 }],
      [
        { k: "score", v: 40 },
        { k: "assist", kind: "frog", v: 1 },
        { k: "merges", v: 1 },
        { k: "clear" },
      ],
    ],
    hints: [
      L(
        "Use the frog for a capture, then merge the two Sun balls.",
        "Dùng ếch hỗ trợ thu bóng rồi hợp nhất hai bóng vàng.",
      ),
    ],
  },
  {
    id: "1-9",
    name: L("Gather & Scatter", "Gom rồi tán"),
    zone: [{ t: "b", x: 0, z: 0, a: 4.4, b: 4.5, r: 1.4 }],
    balls: [
      { x: -0.3, z: -1.8, c: 0, t: 1 },
      { x: -1.5, z: 1.8, c: 1, t: 1 },
      { x: 0.2, z: 1.8, c: 1, t: 1 },
      { x: 2.4, z: 0, c: 2, t: 1 },
    ],
    holes: [
      { x: 1.8, z: -1.8, c: 0, t: 1 },
      { x: 2.5, z: 1.8, c: 1, t: 2 },
      { x: 3.2, z: -0.6, c: 2, t: 1 },
    ],
    time: 55,
    budget: 7,
    objects: ["pebble", "duck", "sponge", "bowling"],
    minScore: 20,
    stars: [
      [{ k: "score", v: 20 }],
      [{ k: "score", v: 30 }],
      [
        { k: "score", v: 40 },
        { k: "assist", kind: "bowling", v: 1 },
        { k: "merges", v: 1 },
      ],
    ],
    hints: [
      L(
        "A heavy bowling ball creates a trough and a powerful rebound. Keep the green ball away from danger.",
        "Bóng bowling tạo hõm nước và sóng bật mạnh. Cẩn thận với bóng xanh.",
      ),
    ],
  },
  {
    id: "1-10",
    name: L("Delayed Splash", "Sóng trễ"),
    zone: [{ t: "b", x: 0, z: 0, a: 4.1, b: 4.4, r: 1.5 }],
    balls: [
      { x: 0, z: -1.3, c: 0, t: 1 },
      { x: 0, z: 1.3, c: 1, t: 1 },
      { x: 1.6, z: 0, c: 2, t: 1 },
    ],
    holes: [
      { x: 1.7, z: -2.1, c: 0, t: 1 },
      { x: 1.7, z: 2.1, c: 1, t: 1 },
      { x: 3.2, z: 0, c: 2, t: 1 },
    ],
    time: 55,
    budget: 6,
    objects: ["pebble", "duck", "bomb", "fish"],
    minScore: 10,
    stars: [
      [{ k: "score", v: 10 }],
      [{ k: "score", v: 20 }],
      [
        { k: "score", v: 30 },
        { k: "assist", kind: "bomb", v: 2 },
        { k: "combo", v: 3 },
        { k: "clear" },
      ],
    ],
    hints: [
      L(
        "A timed bomb has a two-second fuse. One blast can set multiple balls moving.",
        "Bom có độ trễ hai giây. Một cú nổ có thể đẩy nhiều bóng cùng lúc.",
      ),
    ],
  },
  {
    id: "1-11",
    name: L("Stillwater", "Mặt nước tĩnh lặng"),
    zone: [box(0, -1.2, 4.3, 4.8, 2), circ(0, 3.6, 3.2)],
    balls: [
      B(-2.6, -4.0, 0),
      B(-1.0, -3.2, 0),
      B(2.4, -3.6, 1),
      B(1.2, -1.6, 1),
      B(-3.0, 0.0, 2),
      B(-1.0, 1.0, 2, 2),
      B(3.0, 0.4, 3),
      B(1.0, 2.2, 3),
      B(-1.8, 3.6, 3, 2),
      B(2.2, 4.2, 0),
    ],
    holes: [
      H(-2.5, -4.8, 0, 4),
      H(2.8, -4.5, 1, 3),
      H(-2.1, 4.0, 2, 3),
      H(1.9, 3.4, 3, 4),
    ],
    time: 110,
    budget: 12,
    objects: ["pebble", "duck", "sponge", "bomb", "fish", "frog", "bowling"],
    minScore: 70,
    stars: [
      [{ k: "score", v: 70 }],
      [{ k: "score", v: 90 }],
      [
        { k: "score", v: 100 },
        { k: "merges", v: 2 },
        { k: "swaps", v: 1 },
      ],
    ],
    hints: [
      L(
        "Everything you've learned, in one calm sea.",
        "Mọi điều bạn đã học, trong một vùng nước phẳng lặng.",
      ),
    ],
  },
];


// ======================================================================================================
// Chapter 02 — Breeze. Wind is data: a WindDef (base flow, gusts, streams) plus TerrainDef (rocks, islets,
// reed beds). Angles: 0 blows toward +x (right), PI/2 toward +z (down the screen), -PI/2 toward the top.
// Every level introduces one idea and then turns it over; see docs/chapter-02-breeze.md for the design notes.
// ======================================================================================================
const PI = Math.PI;
const all10: ObjKind[] = ["pebble", "vane", "sail", "drogue", "duck", "sponge", "bomb", "fish", "frog", "bowling"];

// Chapter 02 — BREEZE: The Art of Harnessing Wind (Levels 12–20).
// Every level follows a PvZ progression from Discovery → Inversion → Counterplay → Spectacle →
// Recontextualization → Dynamic Topology → Original 4-Movement Systemic Set Piece.
const lv2: LevelDef[] = [
  {
    // 12 — First Breath: Mechanic Introduction. Watch the western reeds bend before the first cat's-paw crosses the lake.
    id: "2-1",
    name: L("First Breath", "Hơi thở đầu tiên"),
    zone: [circ(0, 0, 4.25)],
    balls: [B(-2.5, -0.58, 0), B(-2.4, 0.68, 0), B(-1.05, 0.08, 0)],
    holes: [H(2.95, 0.12, 0, 2)],
    time: 70,
    budget: 0,
    objects: [],
    unlocks: "vane",
    minScore: 30,
    wind: {
      dir: 0.03,
      keys: [[0, 0], [1.4, 0.4], [5.5, 2.8], [16, 4.0], [42, 3.5], [70, 4.2]],
      gusts: [
        { at: 9, amp: 2.7, width: 2.7, speed: 2.8 },
        { at: 26, amp: 3.0, width: 2.8, speed: 3.0 },
      ],
      turb: 0.24,
    },
    terrain: [
      { kind: "reeds", x: -5.3, z: -2.1, r: 0.95, seed: 2 },
      { kind: "reeds", x: -5.5, z: 0.3, r: 1.05, seed: 5 },
      { kind: "reeds", x: -5.2, z: 2.7, r: 0.9, seed: 9 },
      { kind: "rock", x: 5.5, z: -3.2, r: 0.72, seed: 4 },
    ],
    stars: [
      [{ k: "score", v: 30 }],
      [{ k: "score", v: 40 }],
      [{ k: "score", v: 40 }, { k: "assist", kind: "wind", v: 2 }, { k: "clear" }],
    ],
    hints: [
      L("Tap once, then lift your hand. Watch the western reeds bend as the breeze wakes.", "Chạm một nhịp rồi thả tay. Quan sát bụi lau phía tây nghiêng mình khi gió thức dậy."),
      L("Steer two Coral balls together so the breeze carries a merged orb home.", "Gom hai bóng San hô lại để chính cơn gió đưa quả bóng đã ghép về vòng."),
    ],
  },
  {
    // 13 — Eye of the Gust: Inversion & Windbreak Debut. Gust fronts threaten wrong-color captures & swaps; carve a leeward cove!
    id: "2-2",
    name: L("Eye of the Gust", "Mắt cơn gió"),
    zone: [box(0, 0, 4.05, 4.8, 1.75)],
    balls: [
      B(-2.25, -2.1, 0), B(-0.95, -1.65, 0),
      B(-2.35, 1.85, 1), B(-0.9, 2.2, 1),
    ],
    holes: [
      H(2.75, 2.25, 0, 2), // Coral goal sits across-diagonal from Coral start!
      H(2.75, -2.2, 1, 2), // Sun goal sits straight downwind of Coral: bare gusts push Coral into DANGER!
    ],
    time: 85,
    budget: 7,
    objects: ["vane", "pebble", "duck", "sponge"],
    minScore: 40,
    wind: {
      dir: 0,
      keys: [[0, 0.9], [4, 1.4], [12, 1.0]],
      loop: 18,
      gusts: [
        { at: 5, amp: 4.9, width: 2.3, speed: 2.6 },
        { at: 21, amp: 5.2, width: 2.4, speed: 2.7 },
        { at: 37, amp: 5.4, width: 2.5, speed: 2.8 },
        { at: 54, amp: 5.6, width: 2.5, speed: 2.8 },
      ],
      turb: 0.25,
      forecast: true,
    },
    terrain: [
      { kind: "reeds", x: -5.4, z: -2.0, r: 0.9, seed: 3 },
      { kind: "reeds", x: -5.4, z: 2.0, r: 0.95, seed: 7 },
      { kind: "rock", x: -0.05, z: 0.05, r: 0.78, seed: 12 },
    ],
    stars: [
      [{ k: "score", v: 40 }],
      [{ k: "score", v: 60 }, { k: "lee", v: 1 }],
      [{ k: "score", v: 60 }, { k: "assist", kind: "vane", v: 2 }, { k: "noloss" }, { k: "clear" }],
    ],
    hints: [
      L("Eastbound gusts push straight toward the wrong rings! Drop a Windbreak to carve a glassy shelter.", "Gió giật thổi thẳng về vòng sai màu! Thả Phao chắn gió để tạo vùng khuất phẳng lặng."),
      L("Tap a floating Windbreak to angle its screen and deflect the gust; reorganize during the calm.", "Chạm Phao chắn gió để xoay chéo bẻ hướng luồng khí; tranh thủ xếp lại bóng lúc gió lặng."),
    ],
  },
  {
    // 14 — Curved Throw: Air–Water Ballistic Coupling & Natural Shelter Around a Boulder + Reeds.
    id: "2-3",
    name: L("Curved Throw", "Đường cong của gió"),
    zone: [box(0, 0, 4.25, 4.65, 1.8)],
    balls: [
      B(-2.75, -2.55, 0), B(-1.1, -3.1, 0),
      B(-2.8, 0.2, 1), B(-1.55, 1.6, 1),
    ],
    holes: [
      H(2.75, -1.55, 0, 2),
      H(2.45, 2.75, 1, 2),
    ],
    time: 85,
    budget: 9,
    objects: ["pebble", "vane", "duck", "bomb", "frog"],
    unlocks: "sail",
    minScore: 40,
    wind: {
      dir: 0.52,
      keys: [[0, 3.6], [16, 4.9], [30, 3.3], [46, 5.4], [65, 3.9]],
      auto: { every: [6, 9], amp: [1.3, 2.4], width: 2.3, speed: 3.1, from: 5 },
      turb: 0.34,
    },
    terrain: [
      { kind: "rock", x: 0.55, z: -1.85, r: 0.84, seed: 6 },
      { kind: "reeds", x: -0.1, z: 2.15, r: 0.85, seed: 14 },
    ],
    stars: [
      [{ k: "score", v: 40 }],
      [{ k: "score", v: 60 }, { k: "lee", v: 2 }],
      [{ k: "score", v: 60 }, { k: "assists", v: 2 }, { k: "noloss" }, { k: "clear" }],
    ],
    hints: [
      L("Watch the curved dotted throw arc: bombs curve far downwind while pebbles drop almost straight.", "Nhìn đường cong chấm bi khi giữ đồ: bom bị gió uốn lệch xa còn đá cuội rơi gần như thẳng đứng."),
      L("Use the glassy wind shadow behind the boulder to line up a clean merge before sliding in.", "Mượn vùng khuất gió phẳng lặng sau tảng đá để ghép bóng gọn gàng trước khi đưa vào vòng."),
    ],
  },
  {
    // 15 — Sky Regatta: Upgraded 3D Scalloped Silk Parachute Mini-Game (previews Windbreak & Sailboat from the sky!).
    id: "2-4",
    name: L("Sky Regatta", "Vũ hội cánh dù"),
    zone: [box(0, 0, 4.1, 4.85, 1.85)],
    balls: [
      B(-2.4, -1.65, 0), B(-1.1, 1.4, 0),
      B(2.25, -1.9, 1), B(1.7, 1.55, 1),
      B(0.15, -3.15, 2),
    ],
    holes: [
      H(-2.55, 3.15, 0, 2),
      H(2.55, 3.2, 1, 2),
      H(0.15, 0.35, 2, 1),
    ],
    time: 85,
    budget: 0,
    objects: [],
    minScore: 40,
    wind: {
      dir: 0.08,
      dirKeys: [[0, -0.45], [22, 0.65], [44, -0.35], [66, 0.52]],
      keys: [[0, 2.7], [28, 3.7], [56, 3.0]],
      auto: { every: [5, 8], amp: [1.1, 2.1], width: 2.3, speed: 3.0, from: 4 },
      turb: 0.28,
    },
    terrain: [
      { kind: "rock", x: -5.55, z: -2.5, r: 0.75, seed: 8 },
      { kind: "isle", x: 5.75, z: 1.8, r: 0.92, seed: 15 },
    ],
    gifts: {
      from: 1.8,
      every: [4.8, 6.2],
      kinds: ["sail", "pebble", "vane", "bomb", "frog", "duck", "sail", "sponge", "fish"],
      x: [-3.8, -0.9],
      z: [-3.0, 2.8],
    },
    stars: [
      [{ k: "score", v: 40 }],
      [{ k: "score", v: 70 }],
      [{ k: "score", v: 70 }, { k: "gift", v: 5 }, { k: "assists", v: 3 }],
    ],
    hints: [
      L("Parachutes carry toys — even Sailboats! Tap beside a silk canopy to puff it toward your target ring.", "Những tán dù mang đồ chơi — có cả Thuyền buồm! Chạm bên cạnh dù để thổi lệch về vòng bạn muốn."),
      L("Check each drifting landing ring on the water; puff bombs away before they swap colors.", "Quan sát vòng đáp trượt theo gió trên mặt hồ; nhớ đẩy bom tránh xa khi sợ đảo màu bóng."),
    ],
  },
  {
    // 16 — Tacking Home: Sailboat Debut & Venturi Funnel! Steady headwind opposes goals; tack obliquely across the twin-rock throat!
    id: "2-5",
    name: L("Tacking Home", "Căng buồm ngược gió"),
    zone: [box(0, 0, 4.55, 4.45, 1.85)],
    balls: [
      B(-2.9, -2.05, 0), B(-1.65, -2.75, 0),
      B(-2.85, 2.05, 1), B(-1.6, 2.75, 1),
    ],
    holes: [
      H(3.15, -2.2, 0, 2),
      H(3.15, 2.25, 1, 2),
    ],
    time: 85,
    budget: 8,
    objects: ["sail", "vane", "pebble", "duck", "sponge"],
    unlocks: "drogue",
    minScore: 40,
    wind: {
      dir: PI,
      keys: [[0, 4.1], [25, 4.8], [52, 4.3], [80, 5.1]],
      auto: { every: [7, 10], amp: [1.0, 1.7], width: 2.3, speed: 3.1, from: 8 },
      turb: 0.28,
    },
    terrain: [
      { kind: "rock", x: 0.4, z: -1.42, r: 0.72, seed: 3 },
      { kind: "rock", x: 0.4, z: 1.48, r: 0.72, seed: 11 },
    ],
    stars: [
      [{ k: "score", v: 40 }],
      [{ k: "score", v: 60 }, { k: "object", kind: "sail", v: 1 }],
      [{ k: "score", v: 60 }, { k: "assist", kind: "sail", v: 2 }, { k: "clear" }],
    ],
    hints: [
      L("Headwind pins the balls west! Launch a Sailboat and tack diagonally — crosswind gives peak thrust.", "Gió ngược ghìm bóng về tây! Thả Thuyền buồm rồi đi chéo gió — gió ngang cho lực đẩy cực đại."),
      L("Tap the Sailboat, then tap water to steer its tack. Note the speed-up through the gap between rocks!", "Chạm Thuyền buồm rồi chạm nước để chỉnh lái. Tận dụng khe tăng tốc Venturi giữa hai tảng đá!"),
    ],
  },
  {
    // 17 — Boomerang Loop: The "Aha! Wrong-Way Push" curved-stream carousel around a lush central mossy islet.
    id: "2-6",
    name: L("Boomerang Loop", "Vòng xoáy hồi lưu"),
    zone: [box(0, 0, 4.6, 4.75, 1.9)],
    balls: [
      B(-2.85, -1.1, 0), B(-1.7, -2.95, 0),
      B(0.55, -3.15, 1), B(2.65, -2.15, 1),
    ],
    holes: [
      H(-2.85, 2.75, 0, 2),
      H(-0.35, 3.2, 1, 2),
    ],
    time: 85,
    budget: 7,
    objects: ["sail", "vane", "pebble", "duck", "fish", "frog"],
    minScore: 40,
    wind: {
      dir: 0,
      keys: [[0, 1.5]],
      streams: [
        // Upper eastbound express jet
        { shape: box(-0.3, -2.85, 7.6, 1.85, 0.6), dir: 0.08, gain: 0, add: 5.6, soft: 1.0 },
        // Eastern southbound elbow curve
        { shape: box(3.05, 0.15, 2.0, 4.5, 0.7), dir: PI * 0.5 + 0.06, gain: 0, add: 5.5, soft: 1.0 },
        // Southern westbound boomerang return jet straight into the holes!
        { shape: box(0.2, 2.95, 7.8, 1.85, 0.6), dir: PI - 0.05, gain: 0, add: 5.6, soft: 1.0 },
      ],
      turb: 0.22,
    },
    terrain: [
      { kind: "isle", x: -0.15, z: 0.05, r: 1.12, seed: 19 },
    ],
    stars: [
      [{ k: "score", v: 40 }],
      [{ k: "score", v: 60 }, { k: "merges", v: 1 }],
      [{ k: "score", v: 60 }, { k: "assist", kind: "wind", v: 3 }, { k: "clear" }],
    ],
    hints: [
      L("Push Coral UP — away from its ring! The clockwise breeze carries it right around the mossy islet.", "Đẩy bóng San hô LÊN — ngược khỏi vòng đích! Vành gió thuận chiều kim đồng hồ sẽ vòng nó quanh đảo rêu."),
      L("Follow the ruffled bands and drifting leaves around the island, then sit back and watch the loop.", "Đọc dải nước gợn và lá trôi quanh đảo, rồi thả tay ngắm tự nhiên hoàn tất vòng hồi lưu."),
    ],
  },
  {
    // 18 — Gale Harbor: Drift Anchor Debut & Mass-Resistance Trade-Off in a roaring gale!
    id: "2-7",
    name: L("Gale Harbor", "Vịnh bão tố"),
    zone: [box(0, 0, 4.15, 4.85, 1.8)],
    balls: [
      B(-1.55, -2.55, 0), B(-2.65, -0.5, 0),
      B(-1.55, 2.35, 1), B(-2.65, 0.75, 1),
      B(0.15, 0.0, 2),
    ],
    holes: [
      H(2.7, -2.55, 0, 2),
      H(2.7, 2.45, 1, 2),
      H(2.9, 0.0, 2, 1),
    ],
    time: 85,
    budget: 9,
    objects: ["drogue", "vane", "sail", "pebble", "sponge", "bowling"],
    minScore: 50,
    wind: {
      dir: 0.08,
      keys: [[0, 4.8], [14, 6.4], [28, 5.2], [44, 6.9], [60, 5.4], [78, 6.7]],
      gusts: [
        { at: 11, amp: 2.2, width: 2.5, speed: 3.3 },
        { at: 32, amp: 2.6, width: 2.6, speed: 3.5 },
        { at: 52, amp: 2.4, width: 2.5, speed: 3.4 },
      ],
      turb: 0.36,
      forecast: true,
    },
    terrain: [
      { kind: "rock", x: -0.25, z: -2.55, r: 0.76, seed: 21 },
      { kind: "reeds", x: -5.3, z: 0.2, r: 1.0, seed: 10 },
    ],
    stars: [
      [{ k: "score", v: 50 }],
      [{ k: "score", v: 70 }, { k: "object", kind: "drogue", v: 1 }],
      [{ k: "score", v: 70 }, { k: "assist", kind: "drogue", v: 2 }, { k: "merges", v: 2 }],
    ],
    hints: [
      L("In a gale, small balls skate wildly! Drop a Drift Anchor to pin a ball with its underwater chute.", "Trong bão lớn, bóng nhỏ bị cuốn mất kiểm soát! Thả Neo nước để giữ bóng bằng dù chìm dưới hồ."),
      L("Merge a partner onto the anchored ball, then tap the orange float to snap it loose into the gale!", "Ghép bóng cùng màu vào bóng đang neo, rồi chạm phao cam để tháo chốt cho nó lao theo gió!"),
    ],
  },
  {
    // 19 — Drifting Timber: Dynamic Living Topology — two moored cedar driftwood logs swing and sweep moving wind shadows!
    id: "2-8",
    name: L("Drifting Timber", "Khúc gỗ trôi gió"),
    zone: [circ(-1.0, -1.35, 3.6), circ(1.0, 1.65, 3.6)],
    balls: [
      B(-3.0, -2.5, 0), B(-1.6, -3.55, 0),
      B(-2.75, -0.3, 1), B(-0.95, 2.35, 1),
      B(0.95, -2.65, 2),
    ],
    holes: [
      H(2.95, 0.9, 0, 2),
      H(2.05, 3.65, 1, 2),
      H(-0.85, 3.7, 2, 1),
    ],
    time: 90,
    budget: 9,
    objects: ["drogue", "vane", "sail", "pebble", "duck", "bomb"],
    minScore: 50,
    wind: {
      dir: 0.42,
      dirKeys: [[0, 0.15], [18, 1.05], [38, -0.18], [58, 0.95], [80, 0.3]],
      keys: [[0, 2.4], [14, 4.2], [28, 1.6], [42, 4.8], [60, 2.1], [76, 4.5]],
      gusts: [
        { at: 12, amp: 3.4, width: 2.2, speed: 2.7, lane: [-1.4, 1.5] },
        { at: 32, amp: 3.6, width: 2.2, speed: 2.8, lane: [1.5, 1.5] },
        { at: 52, amp: 3.8, width: 2.4, speed: 2.9, lane: [0.0, 1.6] },
      ],
      turb: 0.3,
      forecast: true,
    },
    terrain: [
      { kind: "driftwood", x: -0.65, z: -1.1, r: 0.25, len: 1.25, angle: 1.32, slack: 0.9, seed: 3 },
      { kind: "driftwood", x: 0.75, z: 1.55, r: 0.25, len: 1.2, angle: -0.95, slack: 0.95, seed: 9 },
      { kind: "reeds", x: -3.25, z: 2.75, r: 0.82, seed: 5 },
    ],
    stars: [
      [{ k: "score", v: 50 }],
      [{ k: "score", v: 70 }, { k: "lee", v: 1 }],
      [{ k: "score", v: 70 }, { k: "merges", v: 2 }, { k: "clear" }],
    ],
    hints: [
      L("The moored cedar logs drift and twist in shifting gusts, dragging their glassy wind shadows with them.", "Hai khúc gỗ tuyết tùng trôi xoay theo từng đợt gió đổi chiều, kéo theo cả bóng gió phẳng lặng."),
      L("Time your launches as the drifting timber opens a corridor, or anchor a ball beside it.", "Canh đúng nhịp khúc gỗ mở hành lang, hoặc thả Neo nước chờ ngay bên sườn gỗ."),
    ],
  },
  {
    // 20 — Tempest & Stillness: 100% Original 3-Lobe Compass Archipelago 4-Movement Systemic Set Piece Finale!
    // Movement I (0–26s): Prelude Gathering | II (26–56s): Turning Tradewinds | III (56–90s): Crescendo Gale + 2 Golden Chutes | IV (90–125s & clear): Exhale.
    id: "2-9",
    name: L("Tempest & Stillness", "Bão nổi rồi lặng"),
    zone: [
      circ(0, -3.05, 3.25),
      box(0, 0.15, 4.75, 2.55, 1.95),
      circ(0, 3.35, 3.25),
    ],
    balls: [
      // Northern cove: Coral pair primed for breeze sweep
      B(-1.55, -4.3, 0), B(1.25, -4.55, 0),
      // Western broad wing: Sun pair + Leaf seed
      B(-3.4, -0.55, 1), B(-2.3, 1.1, 1),
      B(-2.95, -1.95, 2),
      // Eastern broad wing: Leaf tier-2 + Grape pair
      B(2.8, -1.6, 2), B(3.35, 0.2, 3), B(2.65, 1.65, 3),
      // Southern sanctuary cove: Coral & Grape anchor stones
      B(-1.35, 4.45, 3), B(1.5, 4.35, 0),
    ],
    holes: [
      H(0.0, -5.05, 0, 4),   // North compass drain — Coral
      H(3.55, -0.65, 1, 3),  // East compass drain — Sun
      H(-3.45, 0.75, 2, 3),  // West compass drain — Leaf
      H(0.0, 5.15, 3, 4),    // South compass drain — Grape
    ],
    time: 125,
    budget: 14,
    objects: all10,
    minScore: 90,
    finale: true,
    wind: {
      dir: 0.12,
      dirKeys: [
        [0, 0.12],
        [24, 0.2],
        [42, 1.35],
        [60, 2.75],
        [78, -1.85],
        [96, -0.55],
        [125, 0.1],
      ],
      keys: [
        [0, 0.35],   // I. Prelude: delicate hush
        [14, 1.4],
        [26, 2.9],   // II. Turning Tradewinds
        [44, 4.4],
        [58, 6.3],   // III. Crescendo Gale
        [76, 6.8],
        [90, 4.1],   // IV. Exhale
        [108, 1.7],
        [125, 0.35],
      ],
      gusts: [
        { at: 26, amp: 2.4, width: 2.4, speed: 2.9 },
        { at: 42, amp: 3.0, width: 2.5, speed: 3.1 },
        { at: 58, amp: 3.8, width: 2.7, speed: 3.3 },
        { at: 72, amp: 4.1, width: 2.8, speed: 3.4 },
        { at: 86, amp: 2.5, width: 2.5, speed: 3.0 },
      ],
      streams: [
        { shape: circ(0, -3.3, 2.9), dir: -PI * 0.5, gain: 0.32, add: 0.55, soft: 1.3 },
        { shape: circ(0, 3.5, 2.9), dir: PI * 0.5, gain: 0.32, add: 0.55, soft: 1.3 },
      ],
      turb: 0.34,
      forecast: true,
    },
    terrain: [
      // Asymmetric twin granite Venturi pillars framing the heart basin
      { kind: "rock", x: -1.55, z: -0.65, r: 0.66, seed: 7 },
      { kind: "rock", x: 1.55, z: 0.65, r: 0.66, seed: 16 },
      // Central drifting moored cedar timber pivoting as the tradewinds veer!
      { kind: "driftwood", x: 0.0, z: 0.1, r: 0.23, len: 1.05, angle: 0.45, slack: 0.72, seed: 22 },
      // Outer poetic shoreline framing anchors
      { kind: "reeds", x: -5.45, z: -2.4, r: 0.95, seed: 4 },
      { kind: "isle", x: 5.55, z: -3.25, r: 0.92, seed: 13 },
    ],
    // Crescendo reward drops arriving overhead during Movement II & III
    gifts: {
      from: 46,
      every: [16, 18],
      kinds: ["sail", "vane"],
      x: [-2.0, 2.0],
      z: [-1.8, 1.8],
      altitude: 7.2,
      ordered: true,
    },
    stars: [
      [{ k: "score", v: 90 }],
      [{ k: "score", v: 130 }, { k: "merges", v: 2 }],
      [{ k: "score", v: 160 }, { k: "assist", kind: "wind", v: 3 }, { k: "assists", v: 3 }],
    ],
    hints: [
      L("Four movements across the compass basin: Prelude, Tradewinds, Crescendo, and Exhale.", "Bốn chương nhạc giữa quần đảo la bàn: Khúc dạo đầu, Gió mậu dịch, Cao trào bão tố và Lắng dịu."),
      L("Anchor key pairs in the Prelude, sail across the veering Tradewinds, and ride the Exhale home.", "Neo các cặp bóng trong Khúc dạo đầu, căng buồm khi Gió xoay chiều, và đón nhịp Lắng dịu về đích."),
    ],
  },
];

export const CHAPTERS: ChapterDef[] = [
  {
    id: 1,
    name: L("Stillwater", "Mặt nước tĩnh"),
    tagline: L(
      "Calm water. Clever taps.",
      "Nước phẳng lặng. Những cú chạm thông minh.",
    ),
    levels: lv,
  },
  {
    id: 2,
    name: L("Breeze", "Làn gió"),
    tagline: L(
      "Read the surface. Harness the wind.",
      "Đọc mặt nước. Khai thác sức gió.",
    ),
    mood: "breeze",
    levels: lv2,
  },
  {
    id: 3,
    name: L("Undertow", "Dòng ngầm"),
    tagline: L("Currents carry everything.", "Dòng chảy cuốn mọi thứ."),
    levels: [],
    locked: true,
  },
  {
    id: 4,
    name: L("Deep Freeze", "Đóng băng"),
    tagline: L("Ice rewrites the rules.", "Băng viết lại luật chơi."),
    levels: [],
    locked: true,
  },
];
export const ALL_LEVELS = CHAPTERS.flatMap((c) => c.levels);

/** Chapter and local number of a campaign level index. */
export function chapterOf(index: number) {
  let n = index;
  for (const c of CHAPTERS) {
    if (n < c.levels.length) return { chapter: c, local: n + 1 };
    n -= c.levels.length;
  }
  return { chapter: CHAPTERS[0], local: index + 1 };
}
