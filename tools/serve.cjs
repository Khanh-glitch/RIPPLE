// Serve only the built game. Development mode rebuilds on source changes.
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const build = () => require("./build.cjs").build();
const root = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.lastIndexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};
const port = Number(option("--port", process.env.PORT || "4173"));
const host = option("--host", "127.0.0.1");
const output = path.join(root, "dist/index.html");

if (args.includes("--build")) build();
if (!fs.existsSync(output)) {
  console.error("Run npm run build before starting the preview.");
  process.exit(1);
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  if (
    !["GET", "HEAD"].includes(request.method) ||
    !["/", "/index.html"].includes(url.pathname)
  ) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  if (request.method === "HEAD") {
    response.end();
    return;
  }
  const stream = fs.createReadStream(output);
  stream.on("error", () => {
    response.statusCode = 500;
    response.end("Could not read the built game.");
  });
  stream.pipe(response);
});
server.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log(`RIPPLE: http://${host}:${server.address().port}/`);
});

if (args.includes("--watch")) {
  let timer;
  const rebuild = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        build();
      } catch (error) {
        console.error(error.message);
      }
    }, 100);
  };
  const watchers = [
    fs.watch(path.join(root, "src"), { recursive: true }, rebuild),
    fs.watch(path.join(root, "index.html"), rebuild),
  ];
  server.on("close", () => {
    clearTimeout(timer);
    watchers.forEach((watcher) => watcher.close());
  });
  console.log(
    "Watching src/ and index.html; refresh the browser after a rebuild.",
  );
}
