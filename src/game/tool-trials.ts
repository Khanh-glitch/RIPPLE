import { World } from "./world";
import {
  L,
  OBJ_ORDER,
  TOOL_RULES,
  type LevelDef,
  type ObjKind,
  type LText,
} from "./defs";
export interface ToolTrial {
  kind: ObjKind;
  title: LText;
  task: (w: World) => LText;
  create: () => World;
  done: (w: World) => boolean;
  marks: { x: number; z: number; r: number; label: string }[];
}
const base: LevelDef = {
  id: "trial",
  name: L("Toy experiments", "Thử đồ chơi"),
  zone: [{ t: "c", x: 0, z: 0, a: 4.7, b: 4.7, r: 0 }],
  balls: [],
  holes: [],
  time: 999,
  budget: 99,
  objects: OBJ_ORDER,
  minScore: 0,
  stars: [[], [], []],
  hints: [],
};
const world = (balls: LevelDef["balls"] = [], holes: LevelDef["holes"] = []) =>
  new World({ ...base, balls, holes }, true);
function place(w: World, kind: ObjKind, x: number, z: number) {
  w.drop(kind, x, z);
  while (w.falling.length) w.step();
  return w.bodies.filter((b) => b.kind === kind).at(-1)!;
}
function ready(w: World) {
  for (const key of ["h", "v", "gx", "gz", "foam"] as const)
    w.water[key].fill(0);
  w.events = [];
  w.actions = [];
  w.started = false;
  w.tick = 0;
  w.coins = 99;
  for (const b of w.bodies) {
    b.age = 0;
    b.vx = 0;
    b.vz = 0;
    if (b.kind === "sponge") {
      b.stored = 0;
      b.life = TOOL_RULES.sponge.life;
    }
    if (b.kind === "fish") b.life = TOOL_RULES.fish.life;
  }
  return w;
}
const did = (w: World, k: "aim" | "use") => w.actions.some((a) => a.k === k);
export const TOOL_TRIALS: ToolTrial[] = [
  {
    kind: "pebble",
    title: L("One ball only", "Chỉnh một bóng"),
    task: () =>
      L("Nudge coral; leave green still", "Búng bóng đỏ, giữ yên bóng xanh"),
    marks: [{ x: 0, z: 0.6, r: 0.7, label: "·" }],
    create: () =>
      ready(
        world(
          [
            { x: 0, z: -0.6, c: 0, t: 1 },
            { x: 0, z: 0.6, c: 2, t: 1 },
          ],
          [{ x: 2, z: -0.6, c: 0, t: 1 }],
        ),
      ),
    done: (w) =>
      w.stats.captured >= 1 &&
      !!w.stats.used.pebble &&
      w.bodies.some(
        (b) =>
          b.kind === "ball" &&
          b.color === 2 &&
          Math.hypot(b.x, b.z - 0.6) < 0.25,
      ),
  },
  {
    kind: "duck",
    title: L("Move the bumper", "Dời vật cản"),
    task: (w) => {
      const b = w.bodies.find((b) => b.kind === "duck")!;
      return b.anchored
        ? L("Tap duck to release its anchor", "Chạm vịt để nhả neo")
        : Math.hypot(b.x - 1.6, b.z) < 0.45
          ? L("Tap duck to anchor here", "Chạm vịt để neo tại đây")
          : L(
              "Use waves to move it into the ring",
              "Dùng sóng đẩy vịt vào vòng",
            );
    },
    marks: [{ x: 1.6, z: 0, r: 0.45, label: "⚓" }],
    create: () => {
      const w = world();
      place(w, "duck", 0, 0);
      return ready(w);
    },
    done: (w) => {
      const b = w.bodies.find((b) => b.kind === "duck");
      return (
        !!b &&
        b.anchored &&
        Math.hypot(b.x - 1.6, b.z) < 0.45 &&
        w.actions.filter((a) => a.k === "use").length >= 2
      );
    },
  },
  {
    kind: "sponge",
    title: L("Catch and return a wave", "Giữ rồi trả sóng"),
    task: (w) => {
      const b = w.bodies.find((b) => b.kind === "sponge");
      return (b?.stored || 0) >= TOOL_RULES.sponge.minimum
        ? L("Tap sponge to squeeze", "Chạm bọt biển để vắt")
        : L("Make a wave beside the sponge", "Tạo sóng cạnh bọt biển");
    },
    marks: [{ x: -1.2, z: 0, r: 0.22, label: "·" }],
    create: () => {
      const w = world();
      place(w, "sponge", 0, 0);
      return ready(w);
    },
    done: (w) =>
      did(w, "use") &&
      w.bodies.some((b) => b.kind === "sponge" && b.release > 0),
  },
  {
    kind: "bomb",
    title: L("Choose the moment", "Chọn nhịp nổ"),
    task: (w) =>
      w.bodies.some((b) => b.kind === "bomb")
        ? L("Tap bomb before the balls pass", "Chạm bom trước khi bóng đi qua")
        : L("Drop the bomb in the middle", "Thả bom vào giữa"),
    marks: [{ x: 0, z: 0, r: 0.35, label: "·" }],
    create: () => {
      const w = ready(
        world(
          [
            { x: -2.2, z: 0, c: 0, t: 1 },
            { x: 2.2, z: 0, c: 1, t: 1 },
          ],
          [
            { x: -3.3, z: 0, c: 0, t: 1 },
            { x: 3.3, z: 0, c: 1, t: 1 },
            { x: -0.75, z: 0, c: 1, t: 1 },
            { x: 0.75, z: 0, c: 0, t: 1 },
          ],
        ),
      );
      w.bodies[0].vx = 2.8;
      w.bodies[1].vx = -2.8;
      return w;
    },
    done: (w) => did(w, "use") && w.stats.captured >= 2 && w.stats.lost === 0,
  },
  {
    kind: "fish",
    title: L("Steer the motor", "Lái động cơ"),
    task: (w) =>
      did(w, "aim")
        ? L("Push the heavy ball home", "Đẩy bóng lớn về lỗ")
        : L(
            "Tap fish, then choose its direction",
            "Chạm cá, rồi chọn hướng bơi",
          ),
    marks: [{ x: 2.8, z: 1, r: 0.35, label: "→" }],
    create: () => {
      const w = world(
          [{ x: 0, z: 1, c: 0, t: 2 }],
          [{ x: 2.8, z: 1, c: 0, t: 2 }],
        ),
        b = place(w, "fish", -2, 1);
      ready(w);
      b.hx = 0;
      b.hz = 1;
      b.targetId = 0;
      return w;
    },
    done: (w) =>
      did(w, "aim") && (w.stats.assists.fish || 0) > 0 && w.stats.captured >= 1,
  },
  {
    kind: "frog",
    title: L("Route three pulses", "Vạch đường ba nhịp"),
    task: (w) =>
      did(w, "aim")
        ? L("Merge, then guide it home", "Ghép bóng rồi đưa về lỗ")
        : L(
            "Tap frog, then choose the route end",
            "Chạm ếch, rồi chỉ đích nhảy",
          ),
    marks: [{ x: 1.8, z: 0, r: 0.25, label: "③" }],
    create: () => {
      const w = world(
          [
            { x: -0.6, z: 0, c: 0, t: 1 },
            { x: 0.8, z: 0, c: 0, t: 1 },
          ],
          [{ x: 2.7, z: 0, c: 0, t: 2 }],
        ),
        b = place(w, "frog", -2.5, 0);
      ready(w);
      b.goalX = -2.5;
      b.goalZ = -3;
      return w;
    },
    done: (w) => did(w, "aim") && w.stats.merges >= 1 && w.stats.captured >= 1,
  },
  {
    kind: "bowling",
    title: L("Bring them together", "Gom thành một cụm"),
    task: () => L("Sink bowling between the pair", "Thả bowling giữa hai bóng"),
    marks: [{ x: 0, z: 0, r: 0.3, label: "·" }],
    create: () =>
      ready(
        world([
          { x: -1.2, z: 0, c: 0, t: 1 },
          { x: 1.2, z: 0, c: 0, t: 1 },
        ]),
      ),
    done: (w) =>
      !!w.stats.used.bowling &&
      w.stats.merges >= 1 &&
      w.clock > 2 &&
      w.aliveBalls().some((b) => Math.hypot(b.x, b.z) < 0.9),
  },
];
