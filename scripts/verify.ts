// Replays every recorded solution deterministically against the shipped level data and reports stars.
import fs from "fs";
import { ALL_LEVELS } from "../src/game/levels";
import { World } from "../src/game/world";
const files = fs.readdirSync("scripts/solutions").filter((f) => f.endsWith(".json"));
const report: any[] = []; let allOk = true;
for (const lv of ALL_LEVELS) {
  let best: any = null;
  for (const f of files.filter((f) => f.startsWith(lv.id + "."))) {
    const d = JSON.parse(fs.readFileSync("scripts/solutions/" + f, "utf8"));
    const w = new World(lv); const acts = [...d.actions]; let i = 0;
    while (w.phase !== "end" && w.tick < 60 * 600) {
      while (i < acts.length && acts[i].tick === w.tick) { const a = acts[i++]; if (a.k === "tap") w.tap(a.x, a.z); else w.drop(a.k, a.x, a.z); }
      w.step();
    }
    const r = w.result!;
    const rec = { file: f, score: r.score, stars: r.stars, count: r.count, replayMatchesRecorded: r.score === d.score, actions: d.actions.length, lost: r.stats.lost, merges: r.stats.merges, swaps: r.stats.swaps, combo: r.stats.maxCombo };
    if (!best || rec.count > best.count || (rec.count === best.count && rec.score > best.score)) best = rec;
  }
  const ok = !!best && best.count === 3 && best.replayMatchesRecorded;
  if (!ok) allOk = false;
  report.push({ level: lv.id, name: lv.name.en, minScore: lv.minScore, ...best, threeStarVerified: ok });
  console.log(lv.id, ok ? "3★ OK " : "3★ MISSING", JSON.stringify(best));
}
fs.writeFileSync("docs/solution-verification.json", JSON.stringify(report, null, 1));
console.log(allOk ? "ALL LEVELS VERIFIED 3 STARS" : "SOME LEVELS NOT VERIFIED");
