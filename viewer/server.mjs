import { createServer } from "node:http";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const VIEWER_ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
/** Assets live outside the package; nothing is copied or written. */
export const DEFAULT_ASSET_ROOT = process.env.TWICE_ASSET_ROOT ?? join(VIEWER_ROOT, "assets");
export const DEFAULT_PORT = 8767;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".atlas": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
};

/**
 * A character directory has metadata plus the native 3.8.99 skeleton JSON
 * and atlas. Directories without both files (or without metadata) are
 * skipped.
 */
export async function scanCharacters(root) {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const characters = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const files = await readdir(join(root, entry.name)).catch(() => []);
    const json = files.find((file) => /_38\.json$/.test(file));
    const atlas = files.find((file) => /_38\.atlas$/.test(file));
    if (!json || !atlas || !files.includes("meta.json")) continue;
    characters.push({ name: entry.name, json, atlas });
  }
  return characters.sort((a, b) => a.name.localeCompare(b.name));
}

/** Resolve a request path under a root, rejecting traversal outside it. */
export function resolveWithin(root, relative) {
  const base = resolve(root);
  const target = resolve(base, relative);
  if (target !== base && !target.startsWith(base + sep)) return null;
  return target;
}

async function sendFile(response, file, { cache = "no-store" } = {}) {
  const info = await stat(file).catch(() => null);
  if (!info || !info.isFile()) {
    response.writeHead(404, { "content-type": "text/plain" });
    response.end("not found");
    return false;
  }
  const body = await readFile(file);
  response.writeHead(200, {
    "content-type": MIME_TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
    "content-length": body.length,
    "cache-control": cache,
  });
  response.end(body);
  return true;
}

function sendJson(response, status, value) {
  const body = Buffer.from(JSON.stringify(value));
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": body.length, "cache-control": "no-store" });
  response.end(body);
}

/**
 * Standalone local viewer server: serves the viewer UI and engine sources from
 * the renderer workspace, and native RECORD assets read-only from the asset
 * root. No game content is ever written or copied.
 */
export function createViewerServer({ root = DEFAULT_ASSET_ROOT, staticRoot = VIEWER_ROOT, port = DEFAULT_PORT, host = "127.0.0.1", captureDir = null } = {}) {
  let characters = null;
  let captureCount = 0;
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", "http://localhost");
      const pathname = decodeURIComponent(url.pathname);
      if (pathname.startsWith("/api/")) {
        response.setHeader("access-control-allow-origin", "*");
        response.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
        response.setHeader("access-control-allow-headers", "content-type");
      }
      if (request.method === "OPTIONS") {
        response.writeHead(204);
        response.end();
        return;
      }
      if (pathname === "/api/capture" && request.method === "POST" && captureDir) {
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        const body = Buffer.concat(chunks).toString("utf8");
        const match = body.match(/^data:image\/png;base64,([\s\S]+)$/);
        const requested = (url.searchParams.get("name") ?? "capture").replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 80);
        const file = join(captureDir, `${String(++captureCount).padStart(3, "0")}-${requested}.png`);
        await mkdir(captureDir, { recursive: true });
        await writeFile(file, Buffer.from(match ? match[1] : body, "base64"));
        sendJson(response, 200, { ok: true, file });
        return;
      }
      if (pathname === "/api/health") {
        sendJson(response, 200, { ok: true, assetRoot: root, characterCount: (await (characters ??= scanCharacters(root))).length });
        return;
      }
      if (pathname === "/api/characters") {
        characters = await scanCharacters(root);
        sendJson(response, 200, { assetRoot: root, characters });
        return;
      }
      if (pathname.startsWith("/api/character/")) {
        const name = pathname.slice("/api/character/".length);
        const entry = (await scanCharacters(root)).find((character) => character.name === name);
        if (!entry) { sendJson(response, 404, { error: `unknown character ${name}` }); return; }
        sendJson(response, 200, entry);
        return;
      }
      if (pathname.startsWith("/assets/")) {
        const relative = pathname.slice("/assets/".length);
        const file = resolveWithin(root, relative);
        if (!file) { response.writeHead(403, { "content-type": "text/plain" }); response.end("forbidden"); return; }
        await sendFile(response, file);
        return;
      }
      const stripped = pathname.replace(/^\/+/, "");
      const relative = pathname === "/" ? "viewer/index.html" : pathname.endsWith("/") ? stripped + "index.html" : stripped;
      const file = resolveWithin(staticRoot, relative);
      if (!file) { response.writeHead(403, { "content-type": "text/plain" }); response.end("forbidden"); return; }
      await sendFile(response, file);
    } catch (error) {
      response.writeHead(500, { "content-type": "text/plain" });
      response.end(String(error?.stack ?? error));
    }
  });

  const handle = {
    server,
    root,
    captureDir,
    get port() { return server.address()?.port ?? port; },
    get url() { return `http://${host}:${handle.port}/viewer/`; },
    async start() {
      if (!server.listening) await new Promise((resolveStart, reject) => { server.once("error", reject); server.listen(port, host, resolveStart); });
      return handle;
    },
    async stop() {
      if (server.listening) await new Promise((resolveStop) => server.close(resolveStop));
    },
  };
  return handle;
}

function parseArgs(argv) {
  const args = { root: DEFAULT_ASSET_ROOT, port: DEFAULT_PORT, host: "127.0.0.1", captureDir: null };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--root") args.root = argv[++index];
    else if (arg === "--port") args.port = Number(argv[++index]);
    else if (arg === "--host") args.host = argv[++index];
    else if (arg === "--capture-dir") args.captureDir = argv[++index];
    else if (arg === "--help" || arg === "-h") args.help = true;
  }
  return args;
}

const invokedDirectly = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (invokedDirectly) {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log("usage: node viewer/server.mjs [--root <asset root>] [--port 8767] [--host 127.0.0.1] [--capture-dir <dir>]");
  } else {
    const handle = await createViewerServer(args).start();
    const count = (await scanCharacters(args.root)).length;
    console.log(`TWICE viewer: ${handle.url}`);
    console.log(`asset root: ${args.root} (${count} characters)`);
    console.log("Ctrl+C to stop.");
  }
}