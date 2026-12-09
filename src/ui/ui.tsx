import type { ReactNode } from "react";
import { COLORS, OBJECTS, type Cond, type LText } from "../game/defs";
import { audio } from "../game/audio";

// ---------- i18n ----------
export let lang: "vi" | "en" = "en";
export const setLang = (l: "vi" | "en") => { lang = l; };
export const tr = (en: string, vi: string) => (lang === "vi" ? vi : en);
export const lt = (t: LText) => t[lang];

export function condText(c: Cond): string {
  switch (c.k) {
    case "score": return tr(`Score ${c.v}`, `Đạt ${c.v} điểm`);
    case "tier": return tr(`Bank a Tier-${c.v} ball`, `Thu một bóng cấp ${c.v}`);
    case "combo": return tr(`Combo ×${c.v}`, `Combo ×${c.v}`);
    case "noloss": return tr("Lose no ball", "Không mất bóng");
    case "budget": return tr(`Keep ${c.v}🪙`, `Còn lại ${c.v}🪙`);
    case "merges": return tr(`Merge ${c.v}×`, `Hợp nhất ${c.v} lần`);
    case "swaps": return tr("Swap colours", "Đổi màu bóng");
    case "time": return tr(`${c.v}s to spare`, `Dư ${c.v} giây`);
    case "clear": return tr("Resolve all balls", "Xử lý hết bóng");
    case "object": return tr(`Use ${OBJECTS[c.kind].name.en} ×${c.v}`, `Dùng ${OBJECTS[c.kind].name.vi} ×${c.v}`);
    case "assist": return tr(`${OBJECTS[c.kind].name.en} assist ×${c.v}`, `${OBJECTS[c.kind].name.vi} hỗ trợ ×${c.v}`);
  }
}

// ---------- primitives ----------
export function Btn({ children, onClick, v = "primary", className = "", disabled, sm }: { children: ReactNode; onClick?: () => void; v?: "primary" | "coral" | "ghost" | "teal"; className?: string; disabled?: boolean; sm?: boolean }) {
  const col = {
    primary: "from-[#ffe066] to-[#ffb100] text-[#4a2c00] shadow-[0_6px_0_#b86f00,0_12px_24px_rgba(0,0,0,.35)]",
    coral: "from-[#ff7b86] to-[#ff3d52] text-white shadow-[0_6px_0_#b01f33,0_12px_24px_rgba(0,0,0,.35)]",
    teal: "from-[#5ee6d0] to-[#14b8a6] text-[#032b2a] shadow-[0_6px_0_#0b7a6f,0_12px_24px_rgba(0,0,0,.35)]",
    ghost: "from-white/25 to-white/10 text-white shadow-[0_4px_0_rgba(0,0,0,.25),0_10px_20px_rgba(0,0,0,.25)] border border-white/25 backdrop-blur-md",
  }[v];
  return (
    <button
      disabled={disabled}
      onClick={() => { audio.init(); audio.play("ui"); onClick?.(); }}
      className={`rubber pointer-events-auto select-none rounded-full bg-gradient-to-b font-semibold tracking-wide transition-transform active:translate-y-[3px] active:scale-[0.98] disabled:opacity-40 ${sm ? "px-4 py-2 text-base" : "px-8 py-3.5 text-xl"} ${col} ${className}`}
    >
      {children}
    </button>
  );
}

export function Glass({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`pointer-events-auto rounded-3xl border border-white/20 bg-[#06303c]/55 shadow-[0_20px_50px_rgba(0,0,0,.4)] backdrop-blur-xl ${className}`}>{children}</div>;
}

const SYM: Record<string, string> = {
  tri: "M12 4 L20 19 L4 19 Z",
  star: "M12 3 L14.6 9 L21 9.6 L16.2 13.8 L17.6 20.2 L12 17 L6.4 20.2 L7.8 13.8 L3 9.6 L9.4 9 Z",
  sq: "M6 6 H18 V18 H6 Z",
  dia: "M12 3 L19 12 L12 21 L5 12 Z",
};
export function Dot({ c, tier, size = 28, ring = false }: { c: number; tier?: number; size?: number; ring?: boolean }) {
  const col = COLORS[c];
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size, background: `radial-gradient(circle at 32% 28%, #fff9 0, ${col.hex} 42%, ${col.hex} 100%)`, boxShadow: ring ? `0 0 0 4px #ffffff55, inset 0 -3px 5px #0003` : "inset 0 -3px 5px #0003, 0 2px 4px #0004" }}>
      <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6}><path d={SYM[col.sym]} fill="#fff" fillOpacity=".95" strokeLinejoin="round" stroke="#fff" strokeWidth="1.5" /></svg>
      {tier !== undefined && <span className="absolute -bottom-1 -right-1 rounded-full bg-[#0b2b36] px-1 text-[10px] font-bold leading-4 text-white">{tier}</span>}
    </span>
  );
}

export function Star({ on, size = 28, delay = 0, anim = false }: { on: boolean; size?: number; delay?: number; anim?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={on && anim ? "star-pop" : ""} style={{ animationDelay: `${delay}ms`, opacity: anim && on ? 0 : 1, filter: on ? "drop-shadow(0 3px 4px rgba(0,0,0,.35))" : "none" }}>
      <path d={SYM.star} fill={on ? "#ffcf24" : "#ffffff30"} stroke={on ? "#fff3b0" : "#ffffff40"} strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}
export const Stars = ({ n, size = 18 }: { n: number; size?: number }) => (
  <span className="inline-flex gap-0.5">{[0, 1, 2].map((i) => <Star key={i} on={i < n} size={size} />)}</span>
);

export function IconBtn({ children, onClick, label }: { children: ReactNode; onClick?: () => void; label: string }) {
  return (
    <button aria-label={label} onClick={() => { audio.init(); audio.play("ui"); onClick?.(); }} className="rubber pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-gradient-to-b from-white/30 to-white/10 text-xl text-white shadow-[0_4px_0_rgba(0,0,0,.25),0_8px_16px_rgba(0,0,0,.25)] backdrop-blur-md active:translate-y-[2px]">
      {children}
    </button>
  );
}
