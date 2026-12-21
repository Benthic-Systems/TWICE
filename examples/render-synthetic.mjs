/**
 * TWICE synthetic demonstration.
 *
 * Builds an original Spine 3.8.99 skeleton, atlas and texture page in memory
 * (no game assets), animates it with a transform constraint, renders four
 * frames through the CPU reference rasterizer and writes PNG files.
 *
 *   node examples/render-synthetic.mjs [--out <dir>]
 *
 * The WebGL backend follows the same frame API; examples/webgl.html is a
 * browser example that also demonstrates GPU resource disposal.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import {
  buildRenderFrame,
  cameraForSkeleton,
  parseAtlas,
  parseSkeletonJson,
  rasterizeFrame,
  unpremultiplyPixels,
} from "../src/index.js";
import { atlasText, buildPage, PAGE_NAME, skeletonJson, VIEW_HEIGHT, VIEW_WIDTH } from "./synthetic-data.mjs";

// ---------- minimal PNG encoder (zlib is a Node built-in) ----------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, "ascii"), Buffer.from(data)]);
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), 8 + data.length);
  return out;
}

export function encodePng({ width, height, data }) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter: none
    Buffer.from(data.buffer, data.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- render ----------

const outIndex = process.argv.indexOf("--out");
const outDir = outIndex >= 0 ? process.argv[outIndex + 1] : join(import.meta.dirname, "output");
mkdirSync(outDir, { recursive: true });

const skeleton = parseSkeletonJson(skeletonJson);
const atlas = parseAtlas(atlasText);
const pages = new Map([[PAGE_NAME, buildPage()]]);
const animation = skeleton.animationByName.get("wave");
const camera = cameraForSkeleton(skeleton.meta, { width: VIEW_WIDTH, height: VIEW_HEIGHT });

for (const time of [0, 0.25, 0.5, 0.75]) {
  const frame = buildRenderFrame({ skeleton, atlas, animation, time, camera, width: VIEW_WIDTH, height: VIEW_HEIGHT });
  const image = rasterizeFrame(frame, { pages });
  const png = encodePng({ width: image.width, height: image.height, data: unpremultiplyPixels(image.pixels) });
  const file = join(outDir, `synthetic-${time.toFixed(2)}.png`);
  writeFileSync(file, png);
  const diagnostics = frame.diagnostics.entries.map((entry) => entry.code);
  console.log(
    `${time.toFixed(2)}s -> ${file} | drawables ${frame.stats.drawables} | draw calls ${frame.stats.drawCalls} | ` +
    `triangles ${image.stats.triangles} | drawn pixels ${image.stats.drawn} | diagnostics ${diagnostics.length ? diagnostics.join(",") : "none"}`,
  );
}

console.log("done. The CPU path owns no GPU resources; a WebGL renderer owns its GPU objects and releases them with dispose().");