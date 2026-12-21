# TWICE Compatibility

Version: 0.1.0 (experimental)

**No complete Spine runtime parity is claimed.** TWICE is an independent
implementation derived from public format documentation and standard
mathematics; it has been compared behaviorally against a reference viewer
within the limits below, without using the official runtime.

## Input

| Input | Supported |
|---|---|
| Native Spine 3.8.99 skeleton JSON | Yes (the supported MVP architecture) |
| Spine atlas text (`.atlas`) | Yes |
| Page images | Yes - browser image sources or raw RGBA `{ width, height, data }` |
| Binary `.skel` | No - export JSON instead |
| Spine 4.x JSON | Not targeted; behavior is unverified |
| Spine 3.x JSON other than 3.8.99 | Not targeted; behavior is unverified |

Asset loading is caller-supplied: TWICE does not read files or fetch URLs.

## Supported features

- Bones with all five inheritance modes (`normal`, `onlyTranslation`,
  `noRotationOrReflection`, `noScale`, `noScaleOrReflection`); the degenerate
  `noRotationOrReflection` fallback is a documented convention (L-1).
- Slots, skins, draw order, slot/attachment colors and tint-black approximation.
- Attachments: region, mesh, linked mesh, clipping, path, bounding box, point
  (the last two carry no renderable geometry).
- Mesh skinning, deform timelines, path geometry and Bezier arc length.
- Transform, path and IK constraints, globally ordered, with animated mixes.
  Physics constraints are not implemented (deferred).
- Blend modes: `normal`, `additive`, `multiply`, `screen`.
- WebGL2 rendering through a tracked resource backend, and a CPU reference
  rasterizer for tests and headless output.
- Atlas rotation (0/90/180/270), offset and original-size handling, PMA pages.

## Known limitations (open)

| ID | Limitation |
|---|---|
| L-1 | The degenerate `noRotationOrReflection` fallback is a documented convention, not verified parity. |
| L-2 | Native path lengths are cumulative; path-constrained positions can differ slightly (18.723% max cumulative residual measured, 2.826% final). |
| L-3 | 103 later omitted deform timestamps exist; deform interpolation is ambiguous for them and deform A/B comparison is impossible. |
| L-5 | IK accuracy cannot be measured cleanly on non-standard chains (structural measurement limitation). |
| TB-1 | Tint black is an approximation: `rgb = mix(dark, light, texel)`, `alpha = texel.a * light.a`. |
| CE-1 | 6 clip-end-missing instances in the local corpus; the end slot cannot be resolved. |
| DA-1 | Deform A/B comparison against the reference is impossible (the reference conversion drops deform timelines). |

Additional documented conventions: clip end slot inclusion is inclusive (validated
against the reference); draw-order offsets apply sequentially (validated with 0
mismatches); mesh attachment UVs are stored top-down natively and converted to
the bottom-up atlas model.

Diagnostics are reported per code (`RENDER_CODES`, `NO_ROTATION_DEGENERATE_FALLBACK`,
and model diagnostic codes) instead of failing silently. Unsupported data is
reported, never silently dropped.

## Performance

No performance claim is made. The CPU rasterizer is a test oracle, not a
performance path. Measure WebGL performance in your target browser.

## Milestone 2A-R

Milestone 2A-R is cleared under the project's internal acceptance standard
(2026-12-21), based on the independent technical review (**CLEAR WITH
CONDITIONS**, with the conditions satisfied by the recorded licensing-owner
acceptance and MASTER decision). The clearance is internal and is not an
independent legal determination. The open limitations above remain disclosed
and are not closed by the clearance.