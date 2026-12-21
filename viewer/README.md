# TWICE character viewer

Standalone local viewer for the TWICE WebGL2 renderer. It reads native Spine
3.8.99 assets in place from a configured asset root (default: `assets/` in the
package, or `--root` / `TWICE_ASSET_ROOT`), never copies or writes them, and
serves nothing outside the configured asset root.

## Run

```
cd tools/spine-independent-renderer
node viewer/server.mjs                 # http://127.0.0.1:8767/viewer/
node viewer/server.mjs --root <dir> --port 8767 --capture-dir <dir>
```

Open `http://127.0.0.1:8767/viewer/` in a WebGL2 browser. The character list is
scanned from the asset root: a character is a directory with `meta.json`, a
native `*_38.json` skeleton and a `*_38.atlas`.

By default the viewer enables the `default` skin plus the first `Body*` and
first `Hair*` skin when they exist. A character whose attachments live only in
named skins may draw nothing with `default` alone.

`--capture-dir` enables `POST /api/capture` (a PNG data URL body), used by the
local comparison scripts to save screenshots without downloads.

## Controls

| Area | Control |
|---|---|
| Character | dropdown, filter field |
| Skins | checkboxes (combined in skeleton order; `all` / `default only`) |
| Attachments | per-slot visibility; hiding a clipping slot disables its clip |
| Animation | animation picker, play/pause, loop, speed, timeline scrub |
| Stage | drag to pan, wheel to zoom, `Fit`, `1:1`, transparent toggle, capture |
| Statistics | draw calls, vertices, triangles, pages, clips, hidden slots, GPU resources, CPU/GPU frame time |
| Diagnostics | skeleton and render diagnostics with stable codes |

Keyboard: `Space` play/pause, arrow keys step 1/30 s, `F` fit.

## URL parameters

`?char=NAME&skins=default,Body00,Hair00&animation=NAME&time=SECONDS`
selects the initial state. `&capture=1` writes a JSON result into `#result`;
`&census=1` loads every character in sequence, records per-character stats and
diagnostics, and writes the JSON census into `#result` (used with headless Edge
`--dump-dom`).

## Automation API

`window.viewer` exposes `load`, `characters`, `character`, `ready`,
`setSkins`, `setAnimation`, `setTime`, `play`, `pause`, `setSlotVisible`, `fit`,
`zoom`, `pan`, `renderOnce`, `stats`, `diagnostics`, `slots`, `drawables`,
`drawableVertices`, `drawOrder`, `clips`, `poseBones`, `poseWorldXY`,
`boneParents`, `boneIndex`, `capture`, `census` and `result`.

## Separation

The rendering engine lives in `../src/` and knows nothing about this viewer.
`player.js` is the engine-side controller (assets, renderer lifetime, camera,
playback clock) and has no DOM dependencies beyond the WebGL context it is
given; `viewer.js` is the DOM interface; `server.mjs` is the local file
transport.