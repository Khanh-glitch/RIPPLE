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
const all7: ObjKind[] = ["pebble", "duck", "sponge", "bomb", "fish", "frog", "bowling"];

const lv2: LevelDef[] = [
  {
    // 12 — First Breath: the wind is born from your first ripple and carries the balls home.
    id: "2-1",
    name: L("First Breath", "Hơi thở đầu tiên"),
    zone: [circ(0, 0, 4.2)],
    balls: [B(-2.7, -0.9, 0), B(-2.3, 1.2, 0), B(-1.0, 0.2, 0)],
    holes: [H(3.0, 0.1, 0, 2)],
    time: 70,
    budget: 0,
    objects: [],
    minScore: 30,
    wind: {
      dir: 0.1,
      keys: [[0, 0], [2.4, 0], [7, 1.6], [18, 2.7], [44, 2.2], [70, 3.0]],
      gusts: [{ at: 13, amp: 1.7, width: 2.4, speed: 2.6 }, { at: 31, amp: 2.1, width: 2.6, speed: 2.8 }],
      turb: 0.3,
    },
    terrain: [{ kind: "reeds", x: -5.4, z: -2.2, r: 1.1 }, { kind: "reeds", x: -5.6, z: 0.4, r: 1.2 }, { kind: "reeds", x: -5.3, z: 2.9, r: 1.0 }],
    stars: [
      [{ k: "score", v: 30 }],
      [{ k: "score", v: 40 }],
      [{ k: "score", v: 40 }, { k: "assist", kind: "wind", v: 2 }, { k: "clear" }],
    ],
    hints: [
      L("Make one ripple, then watch the water. Something is waking up.", "Tạo một gợn sóng rồi quan sát mặt nước. Có thứ gì đó đang thức dậy."),
      L("The breeze carries the balls. Your ripples still steer them.", "Gió đưa bóng đi. Sóng của bạn vẫn là người cầm lái."),
    ],
  },
  {
    // 13 — Against the Wind: the gift becomes a cost. Heavier balls resist; lulls are your friend.
    id: "2-2",
    name: L("Against the Wind", "Ngược gió"),
    zone: [box(0, 0, 3.8, 4.7, 1.7)],
    balls: [B(-2.2, -2.0, 0), B(-0.5, -2.0, 0), B(-2.3, 2.0, 1), B(-0.5, 2.0, 1)],
    holes: [H(2.7, -2.7, 0, 2), H(2.7, 2.7, 1, 2)],
    time: 80,
    budget: 5,
    objects: ["pebble", "duck", "sponge"],
    minScore: 40,
    wind: {
      dir: PI,
      keys: [[0, 1.3], [3, 3.7], [7, 4.5], [10, 1.0], [13, 2.3], [16, 1.3]],
      loop: 16,
      turb: 0.3,
      forecast: true,
    },
    stars: [
      [{ k: "score", v: 40 }],
      [{ k: "score", v: 60 }],
      [{ k: "score", v: 60 }, { k: "object", kind: "duck", v: 1 }, { k: "noloss" }, { k: "clear" }],
    ],
    hints: [
      L("The wind now pushes away from the rings. Read the ribbon: push in the lulls.", "Gió giờ đẩy bóng ra xa vòng. Đọc dải dự báo: đẩy bóng lúc gió lặng."),
      L("A merged ball catches less wind. A duck makes a calm pocket behind it.", "Bóng đã ghép hứng gió ít hơn. Vịt tạo vùng lặng phía sau nó."),
    ],
  },
  {
    // 14 — Gone with the Wind: the same gust bends every toy differently.
    id: "2-3",
    name: L("Gone with the Wind", "Cuốn theo chiều gió"),
    zone: [box(0, 0, 4.2, 4.6, 1.8)],
    balls: [B(-2.6, -2.8, 0, 2), B(-1.0, -3.4, 1), B(-2.8, -0.8, 1), B(0.6, -2.0, 0)],
    holes: [H(3.0, 2.8, 0, 2), H(1.0, 3.6, 1, 2)],
    time: 85,
    budget: 9,
    objects: ["pebble", "duck", "bomb", "fish", "frog"],
    minScore: 40,
    wind: {
      dir: 1.3,
      keys: [[0, 3.4], [14, 4.8], [26, 3.0], [40, 5.4], [60, 3.6]],
      auto: { every: [5, 8], amp: [1.2, 2.4], width: 2.2, speed: 3.2, from: 3 },
      turb: 0.35,
    },
    stars: [
      [{ k: "score", v: 40 }],
      [{ k: "score", v: 60 }],
      [{ k: "score", v: 80 }, { k: "assists", v: 2 }, { k: "clear" }],
    ],
    hints: [
      L("Hold a toy over the water: the dotted ring already knows the wind. Light toys drift, heavy ones fly true.", "Giữ đồ chơi trên mặt nước: vòng chấm đã tính cả gió. Đồ nhẹ bị thổi lệch, đồ nặng bay thẳng."),
      L("Pebbles shrug off the breeze; bombs and ducks don't. Aim upwind.", "Đá cuội ít bị gió; bom và vịt thì lệch nhiều. Hãy ngắm về phía đầu gió."),
    ],
  },
  {
    // 15 — Catch the Breeze: a parachute mini-game. The sky delivers the toys; you steer them with puffs.
    id: "2-4",
    name: L("Catch the Breeze", "Đón làn gió"),
    zone: [box(0, 0, 3.9, 4.8, 1.8)],
    balls: [B(-2.4, -1.2, 0), B(2.2, -1.8, 1), B(-1.0, 1.6, 0), B(1.8, 1.9, 1), B(0.2, -3.0, 2)],
    holes: [H(-2.6, 3.2, 0, 2), H(2.6, 3.4, 1, 2), H(0.2, 0.4, 2, 1)],
    time: 80,
    budget: 0,
    objects: [],
    minScore: 40,
    wind: {
      dir: 0.1,
      dirKeys: [[0, -0.5], [20, 0.7], [40, -0.3], [60, 0.5]],
      keys: [[0, 2.6], [25, 3.5], [50, 2.8]],
      auto: { every: [4, 7], amp: [1, 2], width: 2.2, speed: 3, from: 4 },
      turb: 0.3,
    },
    gifts: {
      from: 2.2,
      every: [4.6, 6.2],
      kinds: ["pebble", "fish", "frog", "bomb", "duck", "sponge", "bowling", "pebble", "fish"],
      x: [-4.0, -1.2],
      z: [-3.2, 3.2],
    },
    stars: [
      [{ k: "score", v: 40 }],
      [{ k: "score", v: 70 }],
      [{ k: "score", v: 80 }, { k: "gift", v: 5 }, { k: "assists", v: 3 }],
    ],
    hints: [
      L("Toys are parachuting in. Tap a canopy to puff it away from your finger.", "Đồ chơi đang nhảy dù xuống. Chạm vào tán dù để thổi nó tránh xa ngón tay."),
      L("Watch the shadow on the water: that is where it will land.", "Nhìn bóng trên mặt nước: đó là nơi nó sẽ hạ cánh."),
    ],
  },
  {
    // 16 — Wind Shadow: terrain as strategy. The holes sit in the lee; the balls have to get around the rock.
    id: "2-5",
    name: L("Wind Shadow", "Bóng gió"),
    zone: [circ(0, 0, 4.6)],
    balls: [B(-3.2, -2.2, 0), B(-2.6, -0.6, 0), B(-3.1, 1.4, 1), B(-2.3, 2.6, 1)],
    holes: [H(1.9, -1.8, 0, 2), H(2.4, 2.1, 1, 2)],
    time: 80,
    budget: 5,
    objects: ["pebble", "duck", "sponge"],
    minScore: 40,
    wind: {
      dir: 0,
      keys: [[0, 4.4], [30, 5.2], [60, 4.6]],
      auto: { every: [6, 9], amp: [1, 1.8], width: 2.2, speed: 3.2, from: 8 },
      turb: 0.3,
    },
    terrain: [
      { kind: "rock", x: 0.2, z: -1.8, r: 0.85, seed: 3 },
      { kind: "reeds", x: 0.7, z: 2.1, r: 1.0, seed: 8 },
    ],
    stars: [
      [{ k: "score", v: 40 }],
      [{ k: "score", v: 60 }],
      [{ k: "score", v: 60 }, { k: "lee", v: 2 }, { k: "clear" }],
    ],
    hints: [
      L("Behind the rock the air is still. Slide a ball around its flank and let it settle.", "Sau tảng đá không khí đứng yên. Đẩy bóng vòng qua sườn đá để nó yên vị."),
      L("The reed bed soaks up waves and shelters what lies behind it.", "Bãi lau hút sóng và che gió cho vùng phía sau."),
    ],
  },
  {
    // 17 — Crosswind: three lanes of air. Ride them, change lanes, find the loop.
    id: "2-6",
    name: L("Crosswind", "Gió ngang"),
    zone: [box(0, 0, 4.5, 4.7, 1.8)],
    balls: [B(-2.6, -3.0, 0), B(0.2, -3.3, 1), B(2.6, -2.7, 0), B(-2.9, 0.0, 1)],
    holes: [H(-3.0, 3.1, 0, 2), H(-0.4, 3.5, 1, 2)],
    time: 80,
    budget: 6,
    objects: ["pebble", "duck", "fish", "frog"],
    minScore: 30,
    wind: {
      dir: 0,
      keys: [[0, 2.0]],
      streams: [
        { shape: box(0, -3.2, 8, 1.9, 0.4), dir: 0, gain: 0, add: 3.4, soft: 1.1 },
        { shape: box(0, 3.2, 8, 1.9, 0.4), dir: PI, gain: 0, add: 3.4, soft: 1.1 },
        { shape: box(0, 0, 8, 1.1, 0.3), dir: 0, gain: 0, add: 0.0, soft: 0.9 },
      ],
      turb: 0.25,
    },
    stars: [
      [{ k: "score", v: 30 }],
      [{ k: "score", v: 50 }],
      [{ k: "score", v: 60 }, { k: "assist", kind: "wind", v: 3 }, { k: "clear" }],
    ],
    hints: [
      L("Three lanes of air: east above, still in the middle, west below.", "Ba làn gió: phía trên thổi sang đông, giữa lặng, phía dưới thổi sang tây."),
      L("Nudge a ball across the still lane to change direction.", "Đẩy bóng qua làn lặng ở giữa để đổi chiều."),
    ],
  },
  {
    // 18 — A Gentle Push: a light breeze and a winding pond; every toy only has to do a little.
    id: "2-7",
    name: L("A Gentle Push", "Cú đẩy nhẹ"),
    zone: [circ(-0.9, -0.4, 3.2), circ(1.2, 2.8, 3.0)],
    balls: [B(-2.0, -1.8, 0), B(-0.2, -2.4, 0), B(-2.2, 0.4, 1)],
    holes: [H(2.6, 4.0, 0, 2), H(0.3, 3.7, 1, 1)],
    time: 75,
    budget: 7,
    objects: ["pebble", "duck", "sponge", "fish", "frog"],
    minScore: 30,
    wind: {
      dir: 1.0,
      keys: [[0, 1.7], [20, 2.2], [45, 1.6]],
      auto: { every: [7, 10], amp: [0.8, 1.4], width: 2, speed: 2.4, from: 10 },
      turb: 0.3,
    },
    terrain: [{ kind: "reeds", x: -1.9, z: 2.0, r: 0.8, seed: 5 }],
    stars: [
      [{ k: "score", v: 30 }],
      [{ k: "score", v: 40 }],
      [{ k: "score", v: 50 }, { k: "assists", v: 3 }, { k: "assist", kind: "wind", v: 2 }, { k: "clear" }],
    ],
    hints: [
      L("The breeze is on your side. Small pushes, in the right order.", "Gió đứng về phía bạn. Những cú đẩy nhỏ, đúng thứ tự."),
    ],
  },
  {
    // 19 — Waiting for Wind: gusts arrive on a schedule, in lanes. Patience beats speed.
    id: "2-8",
    name: L("Waiting for Wind", "Chờ gió"),
    zone: [box(0, 0, 3.9, 4.7, 1.7)],
    balls: [B(-2.8, -0.2, 0), B(-2.8, 2.6, 1), B(-1.4, 0.9, 2)],
    holes: [H(3.2, -2.0, 0, 2), H(3.2, 2.0, 1, 2), H(3.0, 0.0, 2, 1)],
    time: 80,
    budget: 4,
    objects: ["pebble", "duck"],
    minScore: 30,
    wind: {
      dir: 0,
      keys: [[0, 0]],
      gusts: [
        { at: 6, amp: 6.0, width: 2.0, speed: 2.4, lane: [-2.0, 1.4] },
        { at: 22, amp: 6.2, width: 2.0, speed: 2.4, lane: [2.1, 1.4] },
        { at: 38, amp: 6.0, width: 2.0, speed: 2.4, lane: [0.0, 1.3] },
        { at: 54, amp: 5.2, width: 2.6, speed: 2.4 },
      ],
      turb: 0.15,
      forecast: true,
    },
    stars: [
      [{ k: "score", v: 30 }],
      [{ k: "score", v: 50 }],
      [{ k: "score", v: 50 }, { k: "assist", kind: "wind", v: 3 }, { k: "clear" }],
    ],
    hints: [
      L("The lake is dead calm. Gusts arrive on the ribbon, each in its own lane.", "Mặt hồ phẳng lặng. Gió giật đến theo dải dự báo, mỗi cơn một làn."),
      L("Park a ball in the lane, then wait. A rushed ripple is a wasted gust.", "Đặt bóng vào làn gió rồi chờ. Gợn sóng vội vàng là phí một cơn gió."),
    ],
  },
  {
    // 20 — Wind Symphony: four movements. Calm, breeze, gale, release.
    id: "2-9",
    name: L("Wind Symphony", "Bản giao hưởng gió"),
    zone: [box(0, -1.2, 4.3, 4.8, 2), circ(0, 3.6, 3.2)],
    balls: [
      B(-2.6, -4.0, 0), B(-1.0, -3.2, 0), B(2.4, -3.6, 1), B(1.2, -1.6, 1),
      B(-3.0, 0.0, 2), B(-1.0, 1.0, 2, 2), B(3.0, 0.4, 3), B(1.0, 2.2, 3),
      B(-1.8, 3.6, 3, 2), B(2.2, 4.2, 0),
    ],
    holes: [H(-2.5, -4.8, 0, 4), H(2.8, -4.5, 1, 3), H(-2.1, 4.0, 2, 3), H(1.9, 3.4, 3, 4)],
    time: 110,
    budget: 12,
    objects: all7,
    minScore: 80,
    finale: true,
    wind: {
      dir: 0.25,
      dirKeys: [[0, 0.25], [30, 0.25], [46, -0.55], [62, 0.55], [84, 0.3]],
      keys: [[0, 0.4], [12, 1.6], [26, 2.8], [40, 4.8], [54, 6.2], [66, 4.0], [78, 1.8], [92, 0.4], [110, 0.2]],
      gusts: [
        { at: 20, amp: 2.0, width: 2.4, speed: 2.8 },
        { at: 36, amp: 2.8, width: 2.4, speed: 3.0 },
        { at: 47, amp: 3.6, width: 2.6, speed: 3.2 },
        { at: 56, amp: 4.0, width: 2.8, speed: 3.4 },
        { at: 67, amp: 2.4, width: 2.4, speed: 3.0 },
      ],
      streams: [{ shape: circ(0, 4.2, 3.4), dir: PI - 0.2, gain: 0.55, add: 0, soft: 1.4 }],
      turb: 0.35,
      forecast: true,
    },
    terrain: [
      { kind: "reeds", x: -5.3, z: -1.5, r: 1.0, seed: 4 },
      { kind: "rock", x: 0.2, z: -0.1, r: 0.8, seed: 11 },
    ],
    stars: [
      [{ k: "score", v: 80 }],
      [{ k: "score", v: 110 }],
      [{ k: "score", v: 130 }, { k: "assist", kind: "wind", v: 4 }, { k: "merges", v: 2 }],
    ],
    hints: [
      L("Four movements: stillness, breeze, gale, release. Let the lake lead the tempo.", "Bốn chương nhạc: tĩnh, gió nhẹ, bão gió, lắng xuống. Để mặt hồ dẫn nhịp."),
      L("Use the gale to carry merged balls home before the wind lets go.", "Dùng cơn gió mạnh đưa bóng đã ghép về đích trước khi gió ngừng."),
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
