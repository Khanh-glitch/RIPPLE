import path from "path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Inline the original loading artwork and controller before Vite processes the app.
 // The same logo/water URLs are read by the React runtime, so the standalone build
 // does not duplicate the artwork or depend on any external request.
const bootShell = () => ({
  name: "ripple-boot-shell",
  transformIndexHtml: {
    order: "pre" as const,
    handler(html: string) {
      const read = (p: string) => readFileSync(path.resolve(__dirname, p), "utf8");
      const image = (p: string) => "data:image/webp;base64," + readFileSync(path.resolve(__dirname, p)).toString("base64");
      return html
        .replace("/*__BOOT_STYLES__*/", () => read("src/boot/loading.css"))
        .replace("/*__BOOT_SCRIPT__*/", () => read("src/boot/loading.js"))
        .replace("__BOOT_LOGO__", () => image("src/assets/ripple-logo.webp"))
        .replace("__BOOT_WATER__", () => image("src/assets/stillwater.webp"));
    },
  },
});
// https://vite.dev/config/
export default defineConfig({
  plugins: [bootShell(), react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
