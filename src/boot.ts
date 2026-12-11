/** Retain the original inlined artwork after the loader's DOM is removed.
 * One URL per asset also serves late imports without embedding a second copy. */
declare global {
  interface Window {
    RIPPLE_ART?: { logo: string; water: string };
    RIPPLE_BOOT?: {
      step(value: number, text: string): void;
      start(run: () => void): void;
      finish(): void;
      fail(): void;
    };
  }
}
const art = window.RIPPLE_ART ??= {
  logo: (document.getElementById("boot-logo") as HTMLImageElement | null)?.src ?? "",
  water: (document.getElementById("boot-water") as HTMLImageElement | null)?.src ?? "",
};
export const bootLogoUrl = art.logo;
export const bootWaterUrl = art.water;
