// Assemble the shipped runtime into one HTML file. No model/audio authoring runs here.
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const dataURL = (file, mime) =>
  `data:${mime};base64,${fs.readFileSync(path.join(root, file)).toString("base64")}`;

// Stable module IDs keep simulation, presentation and input independent of source paths.
const sources = {
  defs: "src/game/defs.ts",
  levels: "src/game/levels.ts",
  "tool-trials": "src/game/tool-trials.ts",
  water: "src/game/water.ts",
  world: "src/game/world.ts",
  save: "src/game/save.ts",
  "asmr-bank": "src/audio/asmr-bank.ts",
  audio: "src/audio/audio.ts",
  renderer: "src/render/renderer.js",
  webgl: "src/render/webgl.js",
  camera: "src/render/camera.js",
  canvas: "src/render/canvas.js",
  shaders: "src/render/shaders.js",
  player: "src/client/app.js",
  "toy-view": "src/render/toy-view.js",
  "toy-drag": "src/client/input.js",
  buoys: "src/render/buoys.js",
  "duck-motion": "src/render/duck-motion.js",
  "bomb-motion": "src/render/bomb-motion.js",
  "creature-motion": "src/render/creature-motion.js",
  "water-motion": "src/render/water-motion.js",
  "tool-signals": "src/render/tool-signals.js",
  "tool-effects": "src/render/tool-effects.js",
  guide: "src/client/guide.js",
};

function font(subset, range) {
  const url = dataURL(
    `node_modules/@fontsource-variable/fredoka/files/fredoka-${subset}-wght-normal.woff2`,
    "font/woff2",
  );
  return `@font-face{font-family:"Fredoka Variable";font-weight:300 700;font-display:swap;src:url("${url}") format("woff2");unicode-range:${range}}`;
}

function build() {
  const models = JSON.parse(read("src/assets/toys.json"));
  const water = dataURL("src/assets/stillwater.webp", "image/webp");
  const art = {};
  const packed = {};
  for (const kind of [
    "pebble",
    "duck",
    "sponge",
    "bomb",
    "fish",
    "frog",
    "bowling",
  ]) {
    const { thumb, ...model } = models[kind] || {};
    if (!model.count || !model.top || !thumb || !model.data || !model.indices) {
      throw new Error(`Missing runtime model: ${kind}`);
    }
    art[kind === "pebble" ? "stone" : kind] = thumb;
    packed[kind] = model;
  }

  const latin = font(
    "latin",
    "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  );
  const extended = font(
    "latin-ext",
    "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
  );
  const css =
    latin +
    extended +
    read("src/client/styles/base.css") +
    read("src/client/styles/portrait.css");
  const modules = {};
  for (const [id, file] of Object.entries(sources)) {
    const source = read(file);
    modules[id] = file.endsWith(".ts")
      ? ts.transpileModule(source, {
          fileName: file,
          compilerOptions: {
            module: ts.ModuleKind.CommonJS,
            target: ts.ScriptTarget.ES2022,
          },
        }).outputText
      : source;
  }
  modules["toy-pack"] = `module.exports=${JSON.stringify(packed)};`;
  modules.fflate = fs.readFileSync(
    path.resolve(path.dirname(require.resolve("fflate")), "../umd/index.js"),
    "utf8",
  );

  const factories = Object.entries(modules)
    .map(
      ([id, source]) =>
        `${JSON.stringify(id)}:(module,exports,require)=>{\n${source}\n}`,
    )
    .join(",\n");
  const code = `window.RIPPLE_ASSETS=${JSON.stringify(art)};
window.RIPPLE_ASSETS.stillwater=document.getElementById('boot-water').src;
const __mods={${factories}};
const __cache={};
function __require(id){
  id=id.startsWith('./')?id.slice(2):id;
  if(__cache[id])return __cache[id].exports;
  const module={exports:{}};
  __cache[id]=module;
  if(!__mods[id])throw Error('Missing module: '+id);
  __mods[id](module,module.exports,__require);
  return module.exports;
}
window.RIPPLE_BOOT.step(1,'Waking the water');
window.RIPPLE_BOOT.start(()=>__require('player'));`;
  const html = read("index.html")
    .replace("/*__BOOT_STYLES__*/", () => read("src/client/styles/loading.css"))
    .replace("/*__BOOT_SCRIPT__*/", () => read("src/client/loading.js"))
    .replace("__BOOT_LOGO__", () => dataURL("src/assets/ripple-logo.webp", "image/webp"))
    .replace("__BOOT_WATER__", () => water)
    .replace("/*__STYLES__*/", () => css)
    .replace("/*__RUNTIME__*/", () => code.replace(/<\/script/gi, "<\\/script"))
    .replace(/\r\n/g, "\n");
  fs.mkdirSync(path.join(root, "dist"), { recursive: true });
  const output = path.join(root, "dist/index.html");
  fs.writeFileSync(output + ".tmp", html);
  fs.renameSync(output + ".tmp", output);
  console.log(`Built dist/index.html (${Buffer.byteLength(html)} bytes)`);
}

if (require.main === module) build();
module.exports = { build };
