import { parseAtlas } from "../src/atlas/index.js";
import { parseSkeletonJson } from "../src/model/index.js";
import { slotStateAt } from "../src/render/animation.js";
import { screenToWorld } from "../src/render/camera.js";
import { buildRenderFrame } from "../src/render/frame.js";
import { unpremultiplyPixels } from "../src/render/raster.js";
import { createWebGLRenderer } from "../src/render/webgl/index.js";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function boundsOf(frame) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const drawable of frame.scene.drawables) {
    const positions = drawable.positions;
    for (let index = 0; index < positions.length; index += 2) {
      minX = Math.min(minX, positions[index]);
      maxX = Math.max(maxX, positions[index]);
      minY = Math.min(minY, positions[index + 1]);
      maxY = Math.max(maxY, positions[index + 1]);
    }
  }
  if (!Number.isFinite(minX)) return null;
  return { minX, minY, maxX, maxY };
}

/**
 * Engine-side character player: owns one character's parsed data, WebGL
 * renderer, camera and playback clock. It has no DOM dependencies beyond the
 * WebGL context it is given; the viewer interface drives it.
 */
export function createPlayer({ gl }) {
  if (!gl) throw new Error("createPlayer requires a WebGL2 context.");

  let skeleton = null;
  let atlas = null;
  let renderer = null;
  let lastFrame = null;
  let bounds = null;
  let error = null;

  let skinNames = ["default"];
  let animationName = null;
  let time = 0;
  let playing = false;
  let loop = true;
  let speed = 1;
  let visibleSlots = {};

  const camera = { x: 0, y: 0, zoom: 1, width: gl.drawingBufferWidth || 1, height: gl.drawingBufferHeight || 1 };
  // buildMs = buildRenderFrame (sampling, pose, constraints, geometry, batching).
  // submitMs = draw submission. finishMs = gl.finish completion wait (synchronous,
  // not GPU execution time). queryMs = disjoint GPU timer query (GPU execution).
  const timerQueryExt = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const perf = { frames: 0, buildTotal: 0, submitTotal: 0, finishTotal: 0, finishSamples: 0, queryTotal: 0, querySamples: 0, lastBuildMs: 0, lastFinishMs: null, lastQueryMs: null, submittedMs: 0, pendingQueries: [] };

  function duration() {
    if (!skeleton || !animationName) return 0;
    return skeleton.animationByName.get(animationName)?.duration ?? 0;
  }

  function currentAnimation() {
    return animationName ? skeleton?.animationByName.get(animationName) ?? null : null;
  }

  /** Replace the displayed character. The previous renderer is disposed only after the new one is ready. */
  function load({ skeletonJson, atlasText, images }) {
    const nextSkeleton = parseSkeletonJson(skeletonJson);
    const nextAtlas = parseAtlas(atlasText);
    const nextRenderer = createWebGLRenderer({ gl, atlas: nextAtlas, images });
    if (renderer) renderer.dispose();
    skeleton = nextSkeleton;
    atlas = nextAtlas;
    renderer = nextRenderer;
    lastFrame = null;
    bounds = null;
    error = null;
    skinNames = skeleton.skins.some((skin) => skin.name === "default") ? ["default"] : skeleton.skins.slice(0, 1).map((skin) => skin.name);
    animationName = skeleton.animations.find((animation) => animation.duration > 0)?.name ?? skeleton.animations[0]?.name ?? null;
    time = 0;
    playing = false;
    visibleSlots = {};
    for (const query of perf.pendingQueries) gl.deleteQuery(query);
    Object.assign(perf, { frames: 0, buildTotal: 0, submitTotal: 0, finishTotal: 0, finishSamples: 0, queryTotal: 0, querySamples: 0, lastBuildMs: 0, lastFinishMs: null, lastQueryMs: null, submittedMs: 0, pendingQueries: [] });
    render();
    fit();
    render();
    return describe();
  }

  function describe() {
    return {
      name: skeleton ? skeleton.name ?? null : null,
      animations: skeleton ? skeleton.animations.map((animation) => ({ name: animation.name, duration: animation.duration })) : [],
      skins: skeleton ? skeleton.skins.map((skin) => skin.name) : [],
      slots: skeleton ? skeleton.slots.map((slot) => slot.name) : [],
      pages: atlas ? atlas.pages.map((page) => page.name) : [],
      bones: skeleton ? skeleton.bones.length : 0,
      slotsCount: skeleton ? skeleton.slots.length : 0,
    };
  }

  function pollQueries() {
    if (!timerQueryExt) return;
    const disjoint = gl.getParameter(timerQueryExt.GPU_DISJOINT_EXT);
    if (disjoint) {
      for (const query of perf.pendingQueries) gl.deleteQuery(query);
      perf.pendingQueries.length = 0;
      return;
    }
    while (perf.pendingQueries.length) {
      const query = perf.pendingQueries[0];
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) break;
      perf.pendingQueries.shift();
      const nanoseconds = gl.getQueryParameter(query, gl.QUERY_RESULT);
      gl.deleteQuery(query);
      perf.queryTotal += nanoseconds / 1e6;
      perf.querySamples += 1;
      perf.lastQueryMs = nanoseconds / 1e6;
    }
  }

  function render({ background = "transparent", measureGpu = false } = {}) {
    if (!skeleton || !renderer) return null;
    pollQueries();
    const started = performance.now();
    const frame = buildRenderFrame({
      skeleton,
      atlas,
      animation: currentAnimation(),
      time,
      skinNames,
      visibleSlots,
      camera,
      width: camera.width,
      height: camera.height,
    });
    const built = performance.now();
    const useQuery = measureGpu && timerQueryExt && perf.pendingQueries.length < 8;
    let query = null;
    if (useQuery) {
      query = gl.createQuery();
      gl.beginQuery(timerQueryExt.TIME_ELAPSED_EXT, query);
    }
    const draw = renderer.render(frame, {
      clearColor: background === "transparent" ? [0, 0, 0, 0] : [0.07, 0.07, 0.09, 1],
      width: camera.width,
      height: camera.height,
    });
    if (useQuery) {
      gl.endQuery(timerQueryExt.TIME_ELAPSED_EXT);
      perf.pendingQueries.push(query);
    }
    const submitted = performance.now();
    let finishMs = null;
    if (measureGpu && !timerQueryExt) {
      gl.finish();
      finishMs = performance.now() - submitted;
      perf.finishTotal += finishMs;
      perf.finishSamples += 1;
    }
    const buildMs = built - started;
    perf.frames += 1;
    perf.buildTotal += buildMs;
    perf.submitTotal += submitted - built;
    perf.lastBuildMs = buildMs;
    perf.lastFinishMs = finishMs;
    perf.submittedMs = submitted - built;
    lastFrame = frame;
    bounds = boundsOf(frame) ?? bounds;
    return { draw, buildMs, finishMs, submittedMs: perf.submittedMs };
  }

  function fit(padding = 0.92) {
    const box = bounds;
    if (!box) return camera;
    const spanX = Math.max(1e-6, box.maxX - box.minX);
    const spanY = Math.max(1e-6, box.maxY - box.minY);
    camera.zoom = Math.min(camera.width / spanX, camera.height / spanY) * padding;
    camera.x = (box.minX + box.maxX) / 2;
    camera.y = (box.minY + box.maxY) / 2;
    return camera;
  }

  function zoomAt(screenX, screenY, factor) {
    const world = screenToWorld(camera, screenX, screenY);
    camera.zoom = clamp(camera.zoom * factor, 1e-4, 1e4);
    camera.x = world.x - (screenX - camera.width / 2) / camera.zoom;
    camera.y = world.y + (screenY - camera.height / 2) / camera.zoom;
    return camera;
  }

  function panBy(dx, dy) {
    camera.x -= dx / camera.zoom;
    camera.y += dy / camera.zoom;
    return camera;
  }

  function resize(width, height) {
    camera.width = Math.max(1, Math.round(width));
    camera.height = Math.max(1, Math.round(height));
  }

  function setSkins(names) {
    skinNames = Array.isArray(names) && names.length > 0 ? [...names] : ["default"];
    return skinNames;
  }

  function setAnimation(name) {
    if (name !== null && name !== undefined && !skeleton?.animationByName.has(name)) return false;
    animationName = name ?? null;
    time = 0;
    return true;
  }

  function setTime(seconds) {
    time = clamp(Number(seconds) || 0, 0, duration());
    return time;
  }

  function advance(deltaMs) {
    if (!playing || !animationName) return time;
    const total = duration();
    if (total <= 0) return time;
    time += (deltaMs / 1000) * speed;
    if (time >= total) {
      if (loop) time %= total;
      else { time = total; playing = false; }
    }
    return time;
  }

  function setSlotVisible(slotName, visible) {
    if (visible) delete visibleSlots[slotName];
    else visibleSlots[slotName] = false;
  }

  function slotRows() {
    if (!skeleton) return [];
    const animation = currentAnimation();
    const skin = lastFrame?.scene?.skin ?? null;
    return skeleton.slots.map((slot) => {
      const current = slotStateAt(slot, animation, time).attachmentName;
      return {
        name: slot.name,
        setup: slot.attachment,
        current,
        resolved: Boolean(current && skin?.attachments[slot.name]?.[current]),
        visible: visibleSlots[slot.name] !== false,
      };
    });
  }

  function drawables() {
    if (!lastFrame) return [];
    return lastFrame.scene.drawables.map((drawable) => {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (let index = 0; index < drawable.positions.length; index += 2) {
        minX = Math.min(minX, drawable.positions[index]); maxX = Math.max(maxX, drawable.positions[index]);
        minY = Math.min(minY, drawable.positions[index + 1]); maxY = Math.max(maxY, drawable.positions[index + 1]);
      }
      return { slot: drawable.slotName, attachment: drawable.attachment?.name ?? null, type: drawable.attachmentType, page: drawable.pageName, position: drawable.position, clipDepth: drawable.clipStack.length, tinted: Boolean(drawable.dark), bbox: [Number(minX.toFixed(1)), Number(minY.toFixed(1)), Number(maxX.toFixed(1)), Number(maxY.toFixed(1))] };
    });
  }

  function drawOrder() {
    if (!lastFrame || !skeleton) return [];
    return lastFrame.scene.order.map((index) => skeleton.slots[index].name);
  }

  function drawableVertices(slotName, limit = 40) {
    const drawable = lastFrame?.scene.drawables.find((candidate) => candidate.slotName === slotName);
    if (!drawable) return null;
    return Array.from(drawable.positions.slice(0, limit)).map((value) => Math.round(value * 1000) / 1000);
  }

  function clips() {
    if (!lastFrame) return [];
    return lastFrame.scene.clips.map((clip) => ({
      slotName: clip.slotName,
      attachmentName: clip.attachmentName,
      endSlotName: clip.endSlotName,
      startPosition: clip.startPosition,
      endPosition: clip.endPosition,
      area: clip.area,
    }));
  }

  function diagnostics() {
    let skeletonReport = null;
    if (skeleton) {
      const counts = skeleton.summary ?? {};
      const byCode = {};
      for (const entry of skeleton.diagnostics) byCode[entry.code] = (byCode[entry.code] ?? 0) + 1;
      skeletonReport = {
        ok: skeleton.ok,
        summary: { total: (counts.error ?? 0) + (counts.warning ?? 0), byCode, severity: { ...counts } },
        entries: skeleton.diagnostics.slice(0, 200),
      };
    }
    return {
      skeleton: skeletonReport,
      render: lastFrame ? { summary: lastFrame.diagnostics.summary(), entries: lastFrame.diagnostics.entries.slice(0, 200) } : null,
    };
  }

  function stats() {
    return {
      ...(lastFrame ? lastFrame.stats : {}),
      renderer: renderer ? renderer.stats() : null,
      resources: renderer ? renderer.resourceStats() : null,
      gpuDiagnostics: renderer ? renderer.diagnostics.slice(0, 50) : [],
      performance: {
        frames: perf.frames,
        averageBuildMs: perf.frames ? perf.buildTotal / perf.frames : 0,
        averageSubmitMs: perf.frames ? perf.submitTotal / perf.frames : 0,
        averageFinishMs: perf.finishSamples ? perf.finishTotal / perf.finishSamples : null,
        averageQueryMs: perf.querySamples ? perf.queryTotal / perf.querySamples : null,
        lastBuildMs: perf.lastBuildMs,
        lastFinishMs: perf.lastFinishMs,
        lastQueryMs: perf.lastQueryMs,
        timerQuerySupported: Boolean(timerQueryExt),
        submittedMs: perf.submittedMs,
      },
      camera: { ...camera },
      bounds: bounds ? { ...bounds } : null,
      time,
      duration: duration(),
      playing,
      loop,
      speed,
      animation: animationName,
      skins: [...skinNames],
    };
  }

  function poseBones(indices) {
    const pose = lastFrame?.scene?.pose;
    if (!pose) return null;
    return indices.map((index) => {
      const world = pose.world[index];
      return { index, name: pose.bones[index].name, a: world.a, b: world.b, c: world.c, d: world.d, x: world.tx, y: world.ty };
    });
  }

  function boneIndex(name) {
    const index = skeleton?.boneIndexByName.get(name);
    return index === undefined ? null : index;
  }

  function boneParents() {
    return skeleton ? skeleton.bones.map((bone) => bone.parentIndex) : [];
  }

  /** Compact world translations for every bone: [x0, y0, x1, y1, ...]. */
  function poseWorldXY() {
    const pose = lastFrame?.scene?.pose;
    if (!pose) return null;
    const values = new Array(pose.world.length * 2);
    pose.world.forEach((world, index) => {
      values[index * 2] = Math.round(world.tx * 100) / 100;
      values[index * 2 + 1] = Math.round(world.ty * 100) / 100;
    });
    return values;
  }

  function capture() {
    if (!renderer) return null;
    const pixels = renderer.readPixels({ width: camera.width, height: camera.height, flipY: true });
    const straight = unpremultiplyPixels(pixels.data);
    return { width: pixels.width, height: pixels.height, data: new Uint8ClampedArray(straight) };
  }

  function dispose() {
    if (renderer) renderer.dispose();
    renderer = null;
    skeleton = null;
    atlas = null;
    lastFrame = null;
    bounds = null;
  }

  return {
    load,
    render,
    fit,
    zoomAt,
    panBy,
    resize,
    setSkins,
    setAnimation,
    setTime,
    advance,
    play() { playing = true; },
    pause() { playing = false; },
    setLoop(value) { loop = Boolean(value); },
    setSpeed(value) { speed = clamp(Number(value) || 1, 0.05, 4); },
    setSlotVisible,
    slotRows,
    drawables,
    drawableVertices,
    drawOrder,
    clips,
    poseBones,
    poseWorldXY,
    boneParents,
    boneIndex,
    describe,
    diagnostics,
    stats,
    capture,
    dispose,
    get camera() { return camera; },
    get bounds() { return bounds; },
    get animationName() { return animationName; },
    get skinNames() { return [...skinNames]; },
    get time() { return time; },
    get duration() { return duration(); },
    get playing() { return playing; },
    get loop() { return loop; },
    get visibleSlots() { return { ...visibleSlots }; },
    get ready() { return Boolean(skeleton && renderer); },
    get error() { return error; },
  };
}