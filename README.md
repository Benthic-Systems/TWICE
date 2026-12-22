# TWICE

An independent, dependency-free WebGL2 skeletal animation renderer for native
Spine 3.8.99 JSON data, built by Benthic Systems.

Version 0.1.1 - experimental. Not yet published. No complete Spine runtime
parity is claimed. Milestone 2A-R is cleared under the project's internal
acceptance standard (2026-12-21); that clearance is not an independent legal
determination.

## Install

Not on npm. Install from the GitHub repository or from an archive:

```
git clone https://github.com/Benthic-Systems/TWICE.git
cd TWICE
npm install    # zero runtime dependencies; nothing to fetch
```

The package is ESM-only and runs in browsers and in Node. Declared engine:
Node >= 20.11.0. Tested: Node 24.20.0 only - the declared range is a
requirement, not a validated support claim (see docs/distribution.md).

## Quick start

```js
import {
  parseSkeletonJson,
  parseAtlas,
  buildRenderFrame,
  rasterizeFrame,
  createCamera,
} from "@benthic-systems/twice";

// 1. Load: you supply the data - nothing is fetched.
const skeleton = parseSkeletonJson(skeletonJson);  // native 3.8.99 JSON
const atlas = parseAtlas(atlasText);                // .atlas text

// 2. Animate: pick an animation and a time.
const animation = skeleton.animationByName.get("wave");
const camera = createCamera({ width: 512, height: 512 });

// 3. Render: build a frame, then draw it.
const frame = buildRenderFrame({ skeleton, atlas, animation, time: 0.5, camera });

// CPU reference rasterizer (tests, headless):
const image = rasterizeFrame(frame, {
  pages: new Map([["page.png", { width, height, data, pma: false }]]),
});
```

WebGL2:

```js
const renderer = createWebGLRenderer({ gl, atlas, images });
renderer.render(frame, { clearColor: [0, 0, 0, 0] });
renderer.dispose();           // releases all tracked GPU resources
renderer.resourceStats();     // { total: 0 }
```

## Examples

```
node examples/render-synthetic.mjs      # writes PNGs to examples/output/
node viewer/server.mjs                 # then open http://127.0.0.1:8767/examples/webgl.html
```

Both examples use original procedural synthetic data only - no game assets.
The browser example also demonstrates disposal of GPU resources.

## Features

- Native Spine 3.8.99 JSON parsing, atlas/UV mapping.
- Region, mesh, linked mesh, clipping, path, bounding box and point
  attachments; skins, draw order, tint black approximation.
- Transform, path and IK constraints with animated mixes.
- Normal, additive, multiply and screen blend modes.
- WebGL2 backend with tracked resources; CPU reference rasterizer.
- Zero runtime dependencies.

## Documentation

- [docs/api.md](docs/api.md) - public API reference and stability policy.
- [docs/compatibility.md](docs/compatibility.md) - supported input and
  features, and every open compatibility limitation.
- [docs/distribution.md](docs/distribution.md) - package contents, identity
  and distribution channel.
- [PROVENANCE.md](PROVENANCE.md) - sources, evidence classes, 2A-R note.
- [CHANGELOG.md](CHANGELOG.md) - release history.

## Development

```
npm test              # all node:test suites (the WebGL suite skips without Edge)
npm run test:mutation # mutation testing; run alone, it patches sources in place
```

## License

MIT (see [LICENSE](LICENSE)). Game assets are not covered by the license and
are never distributed; users supply their own.