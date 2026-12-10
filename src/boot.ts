/** Capture the exact boot assets before the loader removes its DOM. */
declare global {
  interface Window {
    RIPPLE_BOOT?: {
      step(value: number, text: string): void;
      start(run: () => void): void;
      finish(): void;
      fail(): void;
    };
  }
}
export const bootLogoUrl = (document.getElementById("boot-logo") as HTMLImageElement | null)?.src ?? "";
export const bootWaterUrl = (document.getElementById("boot-water") as HTMLImageElement | null)?.src ?? "";
