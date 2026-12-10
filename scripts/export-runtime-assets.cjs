// Export already-baked runtime assets; run after this branch's offline build.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const input = process.argv[2] || 'dist/index.html';
const output = path.resolve(process.argv[3] || 'runtime-assets');
const html = fs.readFileSync(input, 'utf8');
const code = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'))
  .replace("__require('player');", 'globalThis.runtimeModules = __require;');
const context = vm.createContext({ window: {} });
vm.runInContext(code, context);
const toys = context.runtimeModules('toy-pack');
for (const [kind, model] of Object.entries(toys)) {
  model.thumb = context.window.RIPPLE_ASSETS[kind === 'pebble' ? 'stone' : kind];
}
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'toys.json'), JSON.stringify(toys) + '\n');
fs.writeFileSync(path.join(output, 'stillwater.webp'), Buffer.from(context.window.RIPPLE_ASSETS.stillwater.split(',')[1], 'base64'));
console.log('Exported runtime assets to ' + output);
