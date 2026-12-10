// Assemble the two renderers and their shared object presentation adapters.
const { Renderer } = require("webgl");
const { CanvasRenderer } = require("canvas");
require("toy-view").install(Renderer, CanvasRenderer);
require("buoys").install(Renderer, CanvasRenderer);
require("duck-motion").install(Renderer, CanvasRenderer);
module.exports = { Renderer, CanvasRenderer };
