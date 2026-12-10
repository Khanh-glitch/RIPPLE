// Chapter 01 — Stillwater. Pure data: add chapters/levels/modifiers without touching gameplay code.
import { L, type ChapterDef, type LevelDef, type ZonePrim } from "./defs";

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
    tagline: L("Wind bends every wave.", "Gió uốn cong mọi con sóng."),
    levels: [],
    locked: true,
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
