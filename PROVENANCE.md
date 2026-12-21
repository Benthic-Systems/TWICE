# Provenance

TWICE is an independent engine and renderer for native Spine 3.8.99 JSON
data, authored by Benthic Systems.

## Implementation

This package is original work:

- `math/` - affine transforms, bone inheritance, interpolation;
- `atlas/` - atlas parsing and original-image to page UV mapping;
- `model/` - the native 3.8.99 JSON parser and data model;
- `geometry/` - mesh skinning, deform sampling, linked meshes, path geometry;
- `constraints/` - independently derived transform, path and IK solvers;
- `render/` - scene assembly, batching, clipping, blend modes, the CPU
  reference rasterizer and the WebGL2 backend;
- `viewer/` - an optional local viewer harness for integration testing.

## Sources

Only public documentation and standard mathematics were used:

- the public Spine User Guide (bone transform inheritance, constraints);
- the public Spine JSON data format documentation;
- standard mathematics: affine matrices, polar decomposition, cubic Bezier
  evaluation and arc length.

No official Spine runtime source was consulted, and no official runtime code
is included or required. TWICE does not depend on the official runtime.

## Methodology

The implementation was produced by AI coding agents under human direction,
with independent review of the results. This record does not claim a formally
certified human clean-room process; the attestation below concerns the sources
consulted, not the identity of the authors.

## Transform constraint derivation

The transform constraint solver (`src/constraints/transform.js`) was derived
from the public constraint semantics and affine algebra, not from any runtime
implementation:

1. Express the target in the source bone's parent space:
   `goal = inverse(parentWorld) * targetWorld`.
2. Decompose the goal affine into translation, rotation and signed scale.
3. Mix each channel into the bone's local values: absolute mixing
   interpolates toward the goal; relative mixing adds rotation and
   translation and multiplies scale.
4. Apply the constraint offsets in the goal frame (rotated by the goal
   rotation).
5. Recompose the local transform and refresh descendants.

The solver supports world and local sources with absolute and relative
mixing, the modes authorized for this replacement. Its acceptance criteria are
covered by the project's development test suite, which is not part of the
packaged distribution. Milestone 2A-R is cleared under the project's internal
acceptance standard (2026-12-21); the clearance is not an independent legal
determination. See `docs/compatibility.md`.

## Evidence classes

- Verifiable facts: the examples, API documentation and source in this
  package can be run and inspected directly.
- Attestations: the statement that no official runtime source was consulted
  is an attestation by the implementer. Repository history alone cannot prove
  it, so it is labeled as an attestation rather than a fact.

## Assets and licensing

- No game assets are included or redistributed. Examples use original
  procedural synthetic data only.
- The package is MIT licensed (see `LICENSE`). Game assets are not covered by
  that license and are never distributed; users supply their own.