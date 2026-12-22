# Changelog

## 0.1.1 - unreleased (experimental)

Corrective release for the texture lifecycle defect (UP-1) found during the
MOON ANCHOR Character Studio integration.

- `createPageTexture` now returns the tracked `resourceId` alongside the
  texture, so `uploadPage` can release the previous page texture before
  replacing it. Re-uploading a page no longer leaks one texture per upload.
- The page record returned by `uploadPage` includes `resourceId`; no API was
  removed and no runtime dependency was added.
- Added synthetic regression tests for repeated uploads, PMA toggling,
  per-page tracking, disposal and duplicate-upload diagnostics.

## 0.1.0 - unreleased (experimental)

Initial standalone release preparation of TWICE.

- Independent WebGL2 renderer for native Spine 3.8.99 JSON, with zero runtime
  dependencies.
- Public API: parsing, pose and animation, transform/path/IK constraints,
  frame building and batching, WebGL2 backend with tracked GPU resources, CPU
  reference rasterizer, camera and UV utilities.
- Package metadata: MIT license, `exports`, `files`, `engines`, repository;
  `private` removed.
- Examples: a Node synthetic renderer (`examples/render-synthetic.mjs`) and a
  browser WebGL example (`examples/webgl.html`) with disposal.
- Documentation: API reference, compatibility statement and distribution
  inventory.
- WebGL backend added to the root export surface.
- Declared Node engine is `>=20.11.0` (the example uses `import.meta.dirname`);
  only Node 24.20.0 has been tested.
- GitHub-first source distribution; npm publication is deferred.
- Documentation refresh: 2A-R internal clearance and release authorization
  recorded; provenance methodology clarified.