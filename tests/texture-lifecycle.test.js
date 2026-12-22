import test from "node:test";
import assert from "node:assert/strict";
import {
  RENDER_CODES,
  ResourceTracker,
  createCamera,
  createPageTexture,
  createWebGLRenderer,
} from "../src/index.js";
import { createFakeWebGL2 } from "./helpers/fake-webgl2.js";

function rawImage(width = 2, height = 2) {
  const data = new Uint8Array(width * height * 4);
  data.fill(255);
  return { width, height, data };
}

function frameFor(pageName, width = 8, height = 8) {
  return {
    width,
    height,
    camera: createCamera({ width, height }),
    batches: {
      vertices: new Float32Array(0),
      indices: new Uint32Array(0),
      clipVertices: new Float32Array(0),
      clipGeometry: [],
      commands: [
        { kind: "draw", pageName, blend: "normal", clipDepth: 0, start: 0, count: 3 },
      ],
    },
  };
}

test("createPageTexture returns the tracked resource id", () => {
  const gl = createFakeWebGL2();
  const tracker = new ResourceTracker(gl);
  const page = createPageTexture(gl, tracker, { image: rawImage() });

  assert.equal(typeof page.resourceId, "number");
  assert.equal(tracker.stats().texture, 1);
  assert.equal(tracker.release(page.resourceId), true);
  assert.deepEqual(tracker.stats(), { total: 0 });
  assert.deepEqual(gl.__state.deletedTextures, [page.texture]);
});

test("re-uploading a page releases the previous texture instead of leaking it", () => {
  const gl = createFakeWebGL2();
  const renderer = createWebGLRenderer({ gl });

  const first = renderer.uploadPage("page.png", rawImage(), { pma: false });
  const baseline = renderer.resourceStats().texture;
  assert.equal(baseline, 1);

  const second = renderer.uploadPage("page.png", rawImage(), { pma: true });

  assert.equal(renderer.resourceStats().texture, baseline, "texture count must not grow");
  assert.notEqual(second.resourceId, first.resourceId);
  assert.deepEqual(gl.__state.deletedTextures, [first.texture]);
  assert.equal(renderer.pages.get("page.png"), second);
  assert.equal(renderer.pages.get("page.png").pma, true);

  renderer.dispose();
});

test("toggling PMA ten times keeps one live texture and honours the last override", () => {
  const gl = createFakeWebGL2();
  const renderer = createWebGLRenderer({ gl });

  let page = null;
  for (let i = 0; i < 10; i += 1) {
    page = renderer.uploadPage("page.png", rawImage(), { pma: i % 2 === 0 });
    assert.equal(renderer.resourceStats().texture, 1, `upload ${i + 1} leaked`);
  }

  assert.equal(page.pma, false, "the last override (i = 9) wins");
  renderer.render(frameFor("page.png"));
  const pmaUniform = gl.__state.uniformCalls.filter((call) => call.name === "u_pma").at(-1);
  assert.equal(pmaUniform.value, 0);
  assert.equal(gl.__state.textures.size, 1);

  renderer.dispose();
});

test("dispose releases every texture after a leak-triggering upload sequence", () => {
  const gl = createFakeWebGL2();
  const renderer = createWebGLRenderer({ gl });

  const uploaded = [];
  for (let i = 0; i < 5; i += 1) {
    uploaded.push(renderer.uploadPage("page.png", rawImage(), { pma: i % 2 === 1 }));
  }
  assert.ok(renderer.resourceStats().total > 0);

  renderer.dispose();

  assert.deepEqual(renderer.resourceStats(), { total: 0 });
  assert.equal(renderer.pages.size, 0);
  assert.equal(gl.__state.textures.size, 0);
  for (const page of uploaded) assert.ok(gl.__state.deletedTextures.includes(page.texture));
});

test("the duplicate-upload warning is emitted once per re-upload", () => {
  const gl = createFakeWebGL2();
  const renderer = createWebGLRenderer({ gl });

  renderer.uploadPage("page.png", rawImage());
  assert.equal(renderer.diagnostics.length, 0);

  renderer.uploadPage("page.png", rawImage());
  renderer.uploadPage("page.png", rawImage());

  assert.equal(renderer.diagnostics.length, 2);
  for (const entry of renderer.diagnostics) {
    assert.equal(entry.severity, "warning");
    assert.equal(entry.code, RENDER_CODES.TEXTURE_PAGE_DUPLICATE);
    assert.equal(entry.page, "page.png");
  }

  renderer.dispose();
});

test("re-uploading one page does not release another page", () => {
  const gl = createFakeWebGL2();
  const renderer = createWebGLRenderer({ gl });

  const firstA = renderer.uploadPage("a.png", rawImage());
  const b = renderer.uploadPage("b.png", rawImage());
  const secondA = renderer.uploadPage("a.png", rawImage());

  assert.equal(renderer.resourceStats().texture, 2);
  assert.deepEqual(gl.__state.deletedTextures, [firstA.texture]);
  assert.equal(renderer.pages.get("b.png"), b);
  assert.equal(renderer.pages.get("a.png"), secondA);

  renderer.dispose();
});
