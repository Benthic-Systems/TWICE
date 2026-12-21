import { parseAtlas } from "../src/atlas/index.js";
import { createPlayer } from "./player.js";

const $ = (id) => document.getElementById(id);
const canvas = $("canvas");
const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, preserveDrawingBuffer: true, stencil: true });

function setStatus(message, kind = "") {
  const element = $("loadStatus");
  element.textContent = message;
  element.className = `status ${kind}`.trim();
}

if (!gl) {
  setStatus("WebGL2 is not available in this browser.", "error");
  throw new Error("WebGL2 is not available.");
}

const player = createPlayer({ gl });
const params = new URLSearchParams(location.search);

let characters = [];
let currentCharacter = null;
let loadToken = 0;
let dirty = true;
let lastTimestamp = null;
let frameCount = 0;
let fpsSamples = [];
let uiAccumulator = 0;
let diagnosticsAccumulator = 0;
let scrubbing = false;
const slotRows = new Map();
const skinRows = new Map();

// ---------- canvas ----------
function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.max(1, Math.round(rect.width * dpr));
  const height = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    player.resize(width, height);
    dirty = true;
  }
}
new ResizeObserver(resizeCanvas).observe(canvas.parentElement);

// ---------- asset loading ----------
async function getJson(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`${url} -> HTTP ${response.status}`);
  return response.json();
}

async function getText(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`${url} -> HTTP ${response.status}`);
  return response.text();
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Failed to load image ${url}`));
    image.src = url;
  });
}

function characterUrl(name, file) {
  return `/assets/${encodeURIComponent(name)}/${encodeURIComponent(file)}`;
}

// ---------- character ----------
/**
 * The private viewer's default skin set: the default skin plus the first body
 * and first hair skin. Alternative hair/glass skins stay off until chosen.
 */
function defaultSkins(info) {
  const chosen = [];
  if (info.skins.includes("default")) chosen.push("default");
  const body = info.skins.find((name) => /^body/i.test(name));
  if (body) chosen.push(body);
  const hair = info.skins.find((name) => /^hair/i.test(name));
  if (hair) chosen.push(hair);
  return chosen.length > 0 ? chosen : [...info.skins];
}

async function loadCharacter(name, options = {}) {
  const token = ++loadToken;
  setStatus(`Loading ${name}...`, "loading");
  const startedAt = performance.now();
  try {
    const entry = await getJson(`/api/character/${encodeURIComponent(name)}`);
    const manifestAt = performance.now();
    const [skeletonJson, atlasText] = await Promise.all([
      getJson(characterUrl(name, entry.json)),
      getText(characterUrl(name, entry.atlas)),
    ]);
    const dataAt = performance.now();
    const pageNames = parseAtlas(atlasText).pages.map((page) => page.name);
    const images = new Map();
    await Promise.all(pageNames.map(async (page) => {
      images.set(page, await loadImage(characterUrl(name, page)));
    }));
    if (token !== loadToken) return null;
    const imagesAt = performance.now();
    const info = player.load({ skeletonJson, atlasText, images });
    info.timings = {
      manifestMs: manifestAt - startedAt,
      dataMs: dataAt - manifestAt,
      imageMs: imagesAt - dataAt,
      playerLoadMs: performance.now() - imagesAt,
      totalMs: performance.now() - startedAt,
    };
    currentCharacter = name;
    player.setSkins(options.skins ?? defaultSkins(info));
    if (options.animation !== undefined) player.setAnimation(options.animation || null);
    if (options.time !== undefined) player.setTime(options.time);
    buildSkinList();
    buildSlotList();
    buildAnimationList();
    syncControls();
    player.render({ background: backgroundMode() });
    player.fit();
    player.render({ background: backgroundMode() });
    dirty = false;
    $("characterSelect").value = name;
    setStatus(`${name} ready - ${info.animations.length} animations, ${info.skins.length} skins, ${info.pages.length} pages`, "ready");
    updateStats();
    updateDiagnostics();
    return info;
  } catch (error) {
    console.error(error);
    if (token === loadToken) setStatus(`Failed to load ${name}: ${error.message}`, "error");
    return null;
  }
}

// ---------- UI builders ----------
function buildCharacterSelect() {
  const select = $("characterSelect");
  const filter = $("characterFilter").value.trim().toLowerCase();
  select.textContent = "";
  for (const entry of characters.filter((candidate) => candidate.name.toLowerCase().includes(filter))) {
    const option = document.createElement("option");
    option.value = entry.name;
    option.textContent = entry.name;
    select.append(option);
  }
  if (currentCharacter && [...select.options].some((option) => option.value === currentCharacter)) select.value = currentCharacter;
}

function buildSkinList() {
  const list = $("skinList");
  list.textContent = "";
  skinRows.clear();
  if (!player.ready) return;
  const selected = new Set(player.skinNames);
  for (const name of player.describe().skins) {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = selected.has(name);
    checkbox.dataset.skin = name;
    checkbox.addEventListener("change", applySkins);
    const text = document.createElement("span");
    text.className = "name";
    text.textContent = name;
    label.append(checkbox, text);
    list.append(label);
    skinRows.set(name, { checkbox, label });
  }
}

function applySkins() {
  if (!player.ready) return;
  const order = player.describe().skins;
  const names = order.filter((name) => skinRows.get(name)?.checkbox.checked);
  player.setSkins(names);
  player.render({ background: backgroundMode() });
  dirty = false;
  updateStats();
  updateDiagnostics();
}

function checkSkins(predicate) {
  for (const [name, row] of skinRows) row.checkbox.checked = predicate(name);
  applySkins();
}

function buildSlotList() {
  const list = $("slotList");
  list.textContent = "";
  slotRows.clear();
  if (!player.ready) return;
  for (const row of player.slotRows()) {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = true;
    checkbox.addEventListener("change", () => { player.setSlotVisible(row.name, checkbox.checked); dirty = true; });
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = row.name;
    name.title = row.name;
    const meta = document.createElement("span");
    meta.className = "meta";
    meta.textContent = row.current ?? row.setup ?? "empty";
    if (!row.current && !row.setup) label.classList.add("empty");
    label.append(checkbox, name, meta);
    list.append(label);
    slotRows.set(row.name, { label, checkbox, meta });
  }
  $("slotFilter").value = "";
}

function refreshSlotLabels() {
  if (!player.ready) return;
  for (const row of player.slotRows()) {
    const ui = slotRows.get(row.name);
    if (!ui) continue;
    const text = row.current ?? row.setup ?? "empty";
    if (ui.meta.textContent !== text) ui.meta.textContent = text;
    ui.label.classList.toggle("empty", !row.current && !row.setup);
  }
}

function buildAnimationList() {
  const select = $("animationSelect");
  select.textContent = "";
  if (!player.ready) return;
  const setup = document.createElement("option");
  setup.value = "";
  setup.textContent = "(setup pose)";
  select.append(setup);
  for (const animation of player.describe().animations) {
    const option = document.createElement("option");
    option.value = animation.name;
    option.textContent = `${animation.name}  (${animation.duration.toFixed(2)}s)`;
    select.append(option);
  }
  select.value = player.animationName ?? "";
}

function syncControls() {
  $("animationSelect").value = player.animationName ?? "";
  const timeline = $("timeline");
  timeline.max = String(player.duration);
  timeline.value = String(player.time);
  $("playPause").textContent = player.playing ? "Pause" : "Play";
  $("loop").checked = player.loop;
  updateTimeLabel();
}

function updateTimeLabel() {
  $("timeLabel").textContent = `${player.time.toFixed(2)} / ${player.duration.toFixed(2)} s`;
}

// ---------- stats and diagnostics ----------
function row(dl, term, value) {
  const dt = document.createElement("dt");
  dt.textContent = term;
  const dd = document.createElement("dd");
  dd.textContent = value;
  dl.append(dt, dd);
}

function updateStats() {
  const dl = $("statsList");
  dl.textContent = "";
  if (!player.ready) return;
  const stats = player.stats();
  const perf = stats.performance;
  row(dl, "Draw calls", String(stats.drawCalls ?? 0));
  row(dl, "Vertices", String(stats.vertices ?? 0));
  row(dl, "Triangles", String(stats.triangles ?? 0));
  row(dl, "Atlas pages", String(Array.isArray(stats.pages) ? stats.pages.length : stats.pages ?? 0));
  row(dl, "Clips", String(stats.clips ?? 0));
  row(dl, "Hidden slots", String(stats.hidden ?? 0));
  row(dl, "GPU resources", String(stats.resources?.total ?? 0));
  row(dl, "Blend modes", Array.isArray(stats.blends) ? stats.blends.join(", ") : String(stats.blends ?? "-"));
  row(dl, "Build frame", `${perf.lastBuildMs.toFixed(2)} ms`);
  row(dl, "Draw submit", `${perf.submittedMs.toFixed(3)} ms`);
  row(dl, "GPU frame", perf.timerQuerySupported
    ? (perf.lastQueryMs === null ? "query pending" : `${perf.lastQueryMs.toFixed(3)} ms (timer query)`)
    : (perf.lastFinishMs === null ? "not sampled" : `${perf.lastFinishMs.toFixed(3)} ms (finish)`));
  row(dl, "Avg build", `${perf.averageBuildMs.toFixed(2)} ms`);
  row(dl, "Avg GPU", perf.timerQuerySupported
    ? (perf.averageQueryMs === null ? "not sampled" : `${perf.averageQueryMs.toFixed(3)} ms`)
    : (perf.averageFinishMs === null ? "not sampled" : `${perf.averageFinishMs.toFixed(3)} ms`));
  if (fpsSamples.length > 1) {
    const average = fpsSamples.reduce((sum, value) => sum + value, 0) / fpsSamples.length;
    $("fpsLabel").textContent = `${(1000 / average).toFixed(0)} fps`;
  }
}

function diagnosticGroup(title, summary, entries) {
  const group = document.createElement("div");
  group.className = "diagGroup";
  const heading = document.createElement("div");
  heading.className = "title";
  heading.textContent = title;
  group.append(heading);
  if (!summary || summary.total === 0) {
    const empty = document.createElement("div");
    empty.className = "diagEmpty";
    empty.textContent = "No diagnostics.";
    group.append(empty);
    return group;
  }
  const codes = document.createElement("div");
  codes.className = "hint";
  codes.textContent = Object.entries(summary.byCode).map(([code, count]) => `${code} x${count}`).join("  ");
  group.append(codes);
  for (const entry of entries.slice(0, 12)) {
    const line = document.createElement("div");
    line.className = "diagEntry";
    const severity = document.createElement("span");
    severity.className = `sev ${entry.severity}`;
    severity.textContent = entry.severity;
    const body = document.createElement("div");
    body.className = "body";
    const code = document.createElement("div");
    code.className = "code";
    code.textContent = entry.code;
    const message = document.createElement("div");
    message.className = "msg";
    message.textContent = entry.message;
    body.append(code, message);
    line.append(severity, body);
    group.append(line);
  }
  const shown = Math.min(12, entries.length);
  if (summary.total > shown) {
    const more = document.createElement("div");
    more.className = "hint";
    more.textContent = `... ${summary.total - shown} more (deduplicated; see the census output for totals)`;
    group.append(more);
  }
  return group;
}

function updateDiagnostics() {
  const container = $("diagnostics");
  container.textContent = "";
  if (!player.ready) {
    container.textContent = "No character loaded.";
    return;
  }
  const diagnostics = player.diagnostics();
  if (diagnostics.skeleton) {
    container.append(diagnosticGroup(
      `Skeleton (${diagnostics.skeleton.summary.total} entries${diagnostics.skeleton.ok ? "" : ", has errors"})`,
      diagnostics.skeleton.summary,
      diagnostics.skeleton.entries,
    ));
  }
  if (diagnostics.render) {
    container.append(diagnosticGroup(`Render (${diagnostics.render.summary.total} entries)`, diagnostics.render.summary, diagnostics.render.entries));
  }
}

// ---------- render loop ----------
function backgroundMode() {
  return $("transparentBackground").checked ? "transparent" : "solid";
}

function tick(timestamp) {
  const delta = lastTimestamp === null ? 0 : timestamp - lastTimestamp;
  lastTimestamp = timestamp;
  if (player.ready) {
    if (player.playing) {
      player.advance(delta);
      dirty = true;
      if (delta > 0) {
        fpsSamples.push(delta);
        if (fpsSamples.length > 40) fpsSamples.shift();
      }
    }
    if (dirty) {
      frameCount += 1;
      player.render({ background: backgroundMode(), measureGpu: player.playing && frameCount % 30 === 0 });
      dirty = false;
      if (!scrubbing && player.playing) {
        $("timeline").value = String(player.time);
        updateTimeLabel();
      }
    }
    uiAccumulator += delta;
    diagnosticsAccumulator += delta;
    if (uiAccumulator > 120) {
      uiAccumulator = 0;
      updateStats();
      refreshSlotLabels();
      if (!player.playing) updateTimeLabel();
    }
    if (diagnosticsAccumulator > 700 && player.playing) {
      diagnosticsAccumulator = 0;
      updateDiagnostics();
    }
  }
  requestAnimationFrame(tick);
}

// ---------- controls ----------
$("characterSelect").addEventListener("change", (event) => { loadCharacter(event.target.value); });
$("characterFilter").addEventListener("input", buildCharacterSelect);
$("skinsAll").addEventListener("click", () => checkSkins(() => true));
$("skinsDefault").addEventListener("click", () => checkSkins((name) => name === "default"));
$("slotFilter").addEventListener("input", (event) => {
  const filter = event.target.value.trim().toLowerCase();
  for (const [name, row] of slotRows) row.label.hidden = filter !== "" && !name.toLowerCase().includes(filter);
});
$("animationSelect").addEventListener("change", (event) => {
  player.setAnimation(event.target.value || null);
  $("timeline").max = String(player.duration);
  $("timeline").value = "0";
  syncControls();
  dirty = true;
});
$("playPause").addEventListener("click", () => {
  if (!player.ready) return;
  if (player.playing) player.pause();
  else {
    if (!player.loop && player.duration > 0 && player.time >= player.duration) player.setTime(0);
    player.play();
  }
  $("playPause").textContent = player.playing ? "Pause" : "Play";
  dirty = true;
});
$("loop").addEventListener("change", (event) => player.setLoop(event.target.checked));
$("speed").addEventListener("change", (event) => player.setSpeed(Number(event.target.value)));
const timeline = $("timeline");
timeline.addEventListener("pointerdown", () => { scrubbing = true; });
timeline.addEventListener("pointerup", () => { scrubbing = false; });
timeline.addEventListener("input", (event) => {
  player.setTime(Number(event.target.value));
  updateTimeLabel();
  dirty = true;
});
$("transparentBackground").addEventListener("change", () => { dirty = true; });
$("zoomIn").addEventListener("click", () => { player.zoomAt(canvas.width / 2, canvas.height / 2, 1.25); dirty = true; });
$("zoomOut").addEventListener("click", () => { player.zoomAt(canvas.width / 2, canvas.height / 2, 0.8); dirty = true; });
$("fit").addEventListener("click", () => { player.fit(); dirty = true; });
$("actualSize").addEventListener("click", () => {
  player.fit();
  player.camera.zoom = 1;
  dirty = true;
});
$("capture").addEventListener("click", () => downloadCapture());
$("copyDiagnostics").addEventListener("click", async () => {
  const text = JSON.stringify({ character: currentCharacter, diagnostics: player.diagnostics(), stats: player.stats() }, null, 2);
  try { await navigator.clipboard.writeText(text); setStatus("Diagnostics copied to clipboard", "ready"); }
  catch { setStatus("Clipboard unavailable", "error"); }
});

canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const scale = canvas.width / rect.width;
  player.zoomAt((event.clientX - rect.left) * scale, (event.clientY - rect.top) * scale, event.deltaY < 0 ? 1.15 : 1 / 1.15);
  dirty = true;
}, { passive: false });

let drag = null;
canvas.addEventListener("pointerdown", (event) => {
  drag = { x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
  canvas.classList.add("dragging");
});
canvas.addEventListener("pointermove", (event) => {
  if (!drag) return;
  const rect = canvas.getBoundingClientRect();
  const scale = canvas.width / rect.width;
  player.panBy((event.clientX - drag.x) * scale, (event.clientY - drag.y) * scale);
  drag = { x: event.clientX, y: event.clientY };
  dirty = true;
});
const endDrag = (event) => { drag = null; canvas.classList.remove("dragging"); if (event.pointerId !== undefined) canvas.releasePointerCapture?.(event.pointerId); };
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

window.addEventListener("keydown", (event) => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
  if (event.code === "Space") { event.preventDefault(); $("playPause").click(); }
  else if (event.code === "ArrowRight") { player.setTime(player.time + 1 / 30); syncControls(); dirty = true; }
  else if (event.code === "ArrowLeft") { player.setTime(player.time - 1 / 30); syncControls(); dirty = true; }
  else if (event.key === "f" || event.key === "F") { player.fit(); dirty = true; }
});

// ---------- capture ----------
function captureCanvas() {
  player.render({ background: backgroundMode() });
  const shot = player.capture();
  const output = document.createElement("canvas");
  output.width = shot.width;
  output.height = shot.height;
  output.getContext("2d").putImageData(new ImageData(shot.data, shot.width, shot.height), 0, 0);
  return output;
}

function downloadCapture() {
  if (!player.ready) return;
  const output = captureCanvas();
  output.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${currentCharacter ?? "character"}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, "image/png");
}

function captureDataUrl() {
  return player.ready ? captureCanvas().toDataURL("image/png") : null;
}

// ---------- automation ----------
function writeResult(value) {
  const result = $("result");
  result.hidden = false;
  result.textContent = JSON.stringify(value);
}

async function runCensus(start = 0, end = characters.length) {
  const results = [];
  for (const entry of characters.slice(start, end)) {
    const before = player.ready ? player.stats().resources?.total ?? 0 : 0;
    const info = await loadCharacter(entry.name);
    const stats = player.stats();
    const diagnostics = player.diagnostics();
    results.push({
      name: entry.name,
      ok: Boolean(info),
      status: $("loadStatus").textContent,
      animations: info?.animations.length ?? 0,
      skins: info?.skins.length ?? 0,
      pages: info?.pages.length ?? 0,
      bones: info?.bones ?? 0,
      slots: info?.slotsCount ?? 0,
      drawables: stats.drawables ?? 0,
      drawCalls: stats.drawCalls ?? 0,
      vertices: stats.vertices ?? 0,
      triangles: stats.triangles ?? 0,
      clips: stats.clips ?? 0,
      hidden: stats.hidden ?? 0,
      skipped: stats.skipped ?? 0,
      errors: stats.errors ?? 0,
      resourcesBefore: before,
      resourcesAfter: stats.resources?.total ?? 0,
      skeletonDiagnostics: diagnostics.skeleton?.summary ?? null,
      renderDiagnostics: diagnostics.render?.summary ?? null,
    });
  }
  const result = { ok: true, mode: "census", start, end, count: results.length, characters: results };
  writeResult(result);
  setStatus(`Census ${start}-${end} complete: ${results.length} characters`, "ready");
  if (end >= characters.length) player.dispose();
  return result;
}

window.viewer = {
  load: loadCharacter,
  characters: () => characters,
  character: () => currentCharacter,
  ready: () => player.ready,
  setSkins: (names) => { player.setSkins(names); buildSkinList(); dirty = true; },
  setAnimation: (name) => { player.setAnimation(name); buildAnimationList(); syncControls(); dirty = true; },
  setTime: (time) => { player.setTime(time); syncControls(); dirty = true; },
  play: () => { player.play(); $("playPause").textContent = "Pause"; },
  pause: () => { player.pause(); $("playPause").textContent = "Play"; },
  setSlotVisible: (name, visible) => { player.setSlotVisible(name, visible); const row = slotRows.get(name); if (row) row.checkbox.checked = visible; dirty = true; },
  fit: () => { player.fit(); dirty = true; },
  zoom: (factor) => { player.zoomAt(canvas.width / 2, canvas.height / 2, factor); dirty = true; },
  pan: (dx, dy) => { player.panBy(dx, dy); dirty = true; },
  renderOnce: () => { player.render({ background: backgroundMode() }); dirty = false; },
  stats: () => player.stats(),
  diagnostics: () => player.diagnostics(),
  slots: () => player.slotRows(),
  poseBones: (indices) => player.poseBones(indices),
  poseWorldXY: () => player.poseWorldXY(),
  boneParents: () => player.boneParents(),
  boneIndex: (name) => player.boneIndex(name),
  clips: () => player.clips(),
  drawables: () => player.drawables(),
  drawableVertices: (slotName, limit) => player.drawableVertices(slotName, limit),
  drawOrder: () => player.drawOrder(),
  capture: captureDataUrl,
  census: (start, end) => runCensus(start, end),
  result: () => { try { return JSON.parse($("result").textContent); } catch { return null; } },
};

// ---------- init ----------
(async function init() {
  resizeCanvas();
  try {
    const list = await getJson("/api/characters");
    characters = list.characters;
  } catch (error) {
    setStatus(`Failed to list characters: ${error.message}`, "error");
    return;
  }
  buildCharacterSelect();
  requestAnimationFrame(tick);
  if (params.get("census")) {
    await runCensus();
    return;
  }
  const wanted = params.get("char") ?? characters.find((entry) => entry.name === "SeNer00")?.name ?? characters[0]?.name;
  if (!wanted) { setStatus("No characters found under the asset root.", "error"); return; }
  const skins = params.get("skins") ? params.get("skins").split(",").map((name) => name.trim()).filter(Boolean) : undefined;
  const animation = params.has("animation") ? params.get("animation") : undefined;
  const time = params.has("time") ? Number(params.get("time")) : undefined;
  await loadCharacter(wanted, { skins, animation, time });
  if (params.get("capture") && player.ready) {
    writeResult({ ok: true, mode: "capture", character: currentCharacter, stats: player.stats(), diagnostics: player.diagnostics(), capture: params.get("image") ? captureDataUrl() : null });
  }
})();