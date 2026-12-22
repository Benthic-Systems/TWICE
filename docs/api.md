# TWICE Public API

Version: 0.1.1 (experimental)
Status: pre-release. Not published.

## Stability statement

- The **public API** is exactly the set of named exports of the package root
  (`import { ... } from "@benthic-systems/twice"`). Everything listed in this
  document is in that set.
- **Deep imports** (`@benthic-systems/twice/src/...`) are internal. The module
  layout may change without notice; only the root entry point is supported.
- **Semantic versioning:** pre-1.0, the minor number may contain breaking
  changes, which are always listed in `CHANGELOG.md`; patch releases are fixes
  only. 1.0.0 will freeze the documented surface.
- Exported **constants** are part of the API by name; their values may change
  when the underlying data format or diagnostics evolve.
- v0.1.1 is experimental: it is feature-complete for the documented feature
  set but has no long-term support promise.

## Quick start

```js
import {
  parseSkeletonJson,
  parseAtlas,
  buildRenderFrame,
  rasterizeFrame,
  createCamera,
} from "@benthic-systems/twice";

const skeleton = parseSkeletonJson(skeletonJson);   // native 3.8.99 JSON object
const atlas = parseAtlas(atlasText);                 // .atlas text
const camera = createCamera({ width: 512, height: 512 });
const frame = buildRenderFrame({ skeleton, atlas, animation, time: 0.5, camera });
const image = rasterizeFrame(frame, { pages: new Map([["page.png", page]]) });
// image: { width, height, pixels, stats }
```

## Entry points

### Parsing and loading

| Export | Description |
|---|---|
| `parseSkeletonJson(json)` | Parse a native Spine 3.8.99 JSON skeleton (object or JSON string) into the model: bones, slots, skins, attachments, constraints, animations, events. Throws on invalid input; unsupported attachment types are reported through the model diagnostics. |
| `parseAtlas(text)` | Parse a Spine atlas text file into pages and regions (name, bounds, offsets, rotation, index, filter, pma). |

Asset loading is intentionally yours: pass the JSON object, the atlas text
and the page images (browser image sources or `{ width, height, data }` RGBA
bytes). Nothing is fetched from disk or network by the engine.

### Pose, animation and constraints

| Export | Description |
|---|---|
| `createPose(skeleton, options?)` | Create the local/world pose for a skeleton. `options.degenerateDiagnostics` collects WP3 degenerate-transform records. |
| `applyAnimationToPose(pose, animation, time, options?)` | Sample an animation and write bone, slot and constraint parameters into the pose. |
| `applyConstraints(pose, constraints, params?)` | Solve transform, path and IK constraints in global order. `params` can override animated mixes per constraint. |
| `computeWorldTransforms(pose)` | Recompute every bone world matrix from local values. |
| `clonePose(pose)` | Deep-copy a pose. |

### Building a frame

`buildRenderFrame(options)` returns one deterministic frame:

```js
{
  camera, width, height,
  scene,        // drawables, clips, colors, draw order
  batches,      // packed GPU-ready vertices, indices, commands, clip geometry
  diagnostics,  // render diagnostics collector
  stats,        // drawables, drawCalls, vertices, triangles, clips, ...
}
```

Options: `skeleton`, `atlas`, `animation`, `time`, `skinName`, `skinNames`,
`pose` (pre-solved pose skips sampling and constraints), `camera`, `width`,
`height`, `applyPoseConstraints`, `pathTolerance`, `textureVOrigin`,
`visibleSlots`, `diagnostics`, `degenerateDiagnostics`.

### Rendering

| Export | Description |
|---|---|
| `createWebGLRenderer({ gl, atlas?, images? })` | WebGL2 backend. Returns `{ gl, pages, diagnostics, render(frame, options?), readPixels(options?), uploadPage(name, image, overrides?), stats(), resourceStats(), dispose() }`. Every GPU object is tracked and released by `dispose()`. |
| `rasterizeFrame(frame, { pages, filter?, background? })` | CPU reference rasterizer producing `{ width, height, pixels, stats }`. `pages` is a `Map` of page name to `{ width, height, data, pma }`. Test oracle, not a performance path. |
| `unpremultiplyPixels(pixels)` | Convert a premultiplied RGBA byte buffer to straight alpha (for PNG output). |
| `createCamera({ x?, y?, zoom?, width, height })` | World-to-screen/clip camera. |
| `cameraForSkeleton(meta, { width, height })` | Fit the skeleton metadata rectangle into a viewport (preview convention). |
| `worldToScreen(camera, x, y)` / `screenToWorld(camera, x, y)` | Convert between world and screen space. |
| `worldToClip(camera, x, y)` / `projectionUniform(camera)` | Clip-space conversion and the vec4 vertex-shader uniform. |

### WebGL example

```js
const renderer = createWebGLRenderer({ gl, atlas, images });
const frame = buildRenderFrame({ skeleton, atlas, animation, time, camera, width, height });
renderer.render(frame, { clearColor: [0, 0, 0, 0] });
// ... draw more frames ...
renderer.dispose();          // releases every tracked texture, buffer, program, VAO
renderer.resourceStats();    // { total: 0 } afterwards
```

## Full export index

### Constants and defaults

| Export | Description |
|---|---|
| `ATTACHMENT_COLOR_DEFAULTS` | Default slot/attachment light and dark colors. |
| `BLEND_MODES` | Supported blend mode names: `normal`, `additive`, `multiply`, `screen`. |
| `BLEND_STATES` | WebGL blend factors per blend mode. |
| `CURVE_DEFAULTS` | Default cubic control points for interpolation curves. |
| `DEGENERATE_X_AXIS_THRESHOLD` | Threshold below which a bone X axis is treated as degenerate. |
| `DEG_TO_RAD` / `RAD_TO_DEG` | Angle conversion constants. |
| `EPSILON` | Shared numeric epsilon. |
| `INHERIT_MODES` | Bone inheritance modes: `normal`, `onlyTranslation`, `noRotationOrReflection`, `noScale`, `noScaleOrReflection`. |
| `NO_ROTATION_DEGENERATE_FALLBACK` | Diagnostic code for the documented degenerate fallback (L-1). |
| `RENDER_CODES` | Render diagnostic codes (see the model diagnostics in `buildRenderFrame`). |
| `TEXTURE_V_ORIGIN` | Texture V origin values: `top-left`, `bottom-left`. |
| `TWO_PI` | 2*pi. |
| `VERTEX_FLOATS` | Floats per packed vertex (position, UV, light color, dark color). |
| `WHITE` | Neutral white color object. |

### Math

| Export | Description |
|---|---|
| `identity()`, `multiply(left, right)`, `invert(m)`, `determinant(m)` | 2D affine matrix operations. |
| `apply(m, x, y)` | Transform a point by an affine matrix. |
| `decompose(m)` | Rotation, shear, scale and reflection of an affine matrix. |
| `rotation(radians)`, `scaling(x, y)`, `translation(x, y)` | Build simple affine matrices. |
| `lerp(from, to, t)`, `lerpAngle(from, to, t)`, `shortestAngleDelta(from, to)`, `normalizeAngle(radians)` | Interpolation and angle utilities. |
| `clamp(value, min, max)`, `clamp01(value)` | Range clamping. |
| `cubicPoint(p0, p1, p2, p3, t)`, `cubicDerivative(p0, p1, p2, p3, t)`, `cubicBezier1D(...)`, `easeBezier(curve, t)`, `solveBezierParameter(...)` | Cubic Bezier evaluation and curve easing. |

### Model and parsing helpers

| Export | Description |
|---|---|
| `parseAttachment(...)`, `parseConstraints(...)`, `parseCurve(...)`, `parseColor(...)`, `parseVertexData(...)` | Individual native-format parsers used by `parseSkeletonJson`. |
| `finiteNumber(...)`, `integerNumber(...)`, `numberArray(...)` | Validating value readers. |

### Diagnostics

| Export | Description |
|---|---|
| `createDiagnostics()`, `createRenderDiagnostics()`, `createDiagnosticCollector()` | Diagnostic collectors (model, render, degenerate-transform). |
| `pushError(...)`, `pushWarning(...)`, `report(...)`, `diagnostic(...)` | Low-level diagnostic helpers. |

### Bones, pose and constraints

| Export | Description |
|---|---|
| `localBoneMatrix(bone)`, `localMatrixForInheritance(bone, parentWorld)`, `inheritanceMatrix(...)` | Local matrix construction and parent inheritance. |
| `removeReflection(m)` | Strip reflection from a matrix. |
| `setBoneWorld(pose, index, matrix)`, `refreshBoneAndSubtree(pose, index)`, `refreshSubtree(pose, index)` | Write and refresh world transforms. |
| `resolveConstraintParameters(constraint, animation, time)` | Sample animated constraint mixes. |
| `applyTransformConstraint(...)`, `applyPathConstraint(...)`, `applyIkConstraint(...)` | Individual solvers. |

### Animation sampling

| Export | Description |
|---|---|
| `slotStateAt(...)`, `drawOrderAt(...)` | Slot state and draw order at a time. |
| `sampleTimeline(...)`, `sampleKeyframedValue(...)`, `sampleDiscrete(...)` | Timeline sampling. |
| `findDeformTimeline(...)`, `sampleDeformOffsets(...)`, `sampleAttachmentDeform(...)` | Deform timeline lookup and offsets. |

### Atlas and UV

| Export | Description |
|---|---|
| `findRegion(atlas, name, index?)`, `findAtlasRegion(atlas, name, index?)`, `regionCandidateCount(atlas, name)` | Deterministic region lookup. |
| `regionCornersToPageUv(region, options?)`, `regionUvToPageUv(region, u, v, options?)` | Original-image UV to atlas page UV (rotation-aware). |

### Geometry

| Export | Description |
|---|---|
| `computeVertexPositions(...)`, `buildAttachmentGeometry(...)` | Skinned/deformed vertex positions and attachment geometry. |
| `validateTriangles(...)` | Triangle index validation. |
| `resolveLinkedMeshGeometry(...)` | Linked-mesh resolution. |
| `createPathGeometry(...)`, `buildPathSegments(...)`, `evaluatePath(...)`, `flattenSegment(...)`, `measurePath(...)`, `tangentAt(...)`, `compareNativeLengths(...)` | Bezier path geometry, arc length and measurement. |

### Render core

| Export | Description |
|---|---|
| `buildScene(options)` | Drawables, clips, colors and draw order for a frame. |
| `buildBatches({ drawables, clips })` | Pack vertices/indices into GPU-ready batches and clip geometry. |
| `attachmentColor(...)`, `colorToRgba(...)`, `rgbaToArray(...)`, `multiplyRgba(...)`, `premultiplyRgba(...)`, `unpremultiplyRgba(...)`, `toByte(...)` | Color conversion and blending helpers. |
| `blendStateFor(mode)`, `blendPremultiplied(mode, src, dst)`, `isBlendModeSupported(mode)` | Blend mode behavior. |
| `resolveSkin(...)`, `resolveSlotAttachment(...)`, `findAttachmentInSkin(...)` | Skin and attachment resolution. |
| `windingNumber(x, y, polygon)` | Nonzero winding test used by clipping. |

### WebGL backend

| Export | Description |
|---|---|
| `createWebGLRenderer(...)` | The WebGL2 renderer (see above). |
| `ResourceTracker` | Tracks and releases every GPU object; `stats()` reports live counts. |
| `createPageTexture(gl, tracker, { image, pma?, filterMin?, filterMag? })` | Upload one atlas page texture. Returns `{ texture, resourceId, pma, filterMin, filterMag }`; `resourceId` is the tracker handle for releasing it. |
| `MESH_VERTEX_SHADER`, `MESH_FRAGMENT_SHADER`, `CLIP_VERTEX_SHADER`, `CLIP_FRAGMENT_SHADER` | Shader sources used by the backend. |