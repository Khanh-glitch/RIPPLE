// Local save (localStorage) + progression rules (unlocks, loadout slots).
import { OBJ_ORDER, type ObjKind } from "./defs";
import { ALL_LEVELS } from "./levels";

export interface Settings {
  sfx: number;
  music: number;
  haptics: boolean;
  quality: "auto" | "high" | "low";
  lang: "vi" | "en";
}
export interface Save {
  v: 1;
  tutorial?: number;
  levels: Record<string, { stars: number; best: number }>;
  loadout: ObjKind[];
  settings: Settings;
  seen: ObjKind[];
}

const KEY = "ripple.revision3.save.v1";
const defaults = (): Save => ({
  v: 1,
  levels: {},
  loadout: [],
  seen: [],
  settings: {
    sfx: 0.8,
    music: 0.5,
    haptics: true,
    quality: "auto",
    lang: navigator.language?.toLowerCase().startsWith("vi") ? "vi" : "en",
  },
});

export function loadSave(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (s && s.v === 1)
      return {
        ...defaults(),
        ...s,
        settings: { ...defaults().settings, ...s.settings },
      };
  } catch {
    /* ignore */
  }
  return defaults();
}
export function writeSave(s: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export const isCleared = (s: Save, id: string) =>
  (s.levels[id]?.stars ?? 0) > 0;
export function levelUnlocked(s: Save, idx: number) {
  return idx === 0 || isCleared(s, ALL_LEVELS[idx - 1].id);
}
export function unlockedObjects(s: Save): ObjKind[] {
  const set = new Set<ObjKind>();
  for (const l of ALL_LEVELS)
    if (l.unlocks && isCleared(s, l.id)) set.add(l.unlocks);
  return OBJ_ORDER.filter((k) => set.has(k));
}
/** Plants-vs-Zombies style: the seed tray grows with progress (3 -> 4 -> 5 slots). */
export function loadoutSlots(s: Save) {
  return 3 + (isCleared(s, "1-4") ? 1 : 0) + (isCleared(s, "1-8") ? 1 : 0);
}
export const totalStars = (s: Save) =>
  Object.values(s.levels).reduce((a, b) => a + b.stars, 0);
export function nextLevelIdx(s: Save) {
  const i = ALL_LEVELS.findIndex((l) => !isCleared(s, l.id));
  return i < 0 ? ALL_LEVELS.length - 1 : i;
}
