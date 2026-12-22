# Distribution

Version 0.1.1 (experimental)

## Package identity

| Field | Value |
|---|---|
| Project name | TWICE |
| Package name | `@benthic-systems/twice` (provisional) |
| Publisher | Benthic Systems |
| Version | 0.1.1 |
| License | MIT |
| Description | An independent, dependency-free WebGL2 skeletal animation renderer. |
| Module format | ESM only (`"type": "module"`) |
| Runtime dependencies | None (`dependencies: {}`) |
| Node engine (declared) | `>=20.11.0` |
| Node version tested | 24.20.0 only |

The unscoped npm name `twice` belongs to an unrelated package. The scoped name
is provisional: npm scope ownership and the final publish name are
unconfirmed. npm publication is deferred.

## Distribution channel

GitHub-first: the primary distribution is the source repository
`https://github.com/Benthic-Systems/TWICE`. npm publication is deferred until
a later decision. No release has been published yet.

## What the package contains

`package.json` `files`: `src`, `viewer`, `examples/render-synthetic.mjs`,
`examples/synthetic-data.mjs`, `examples/webgl.html`, `docs`, `README.md`,
`PROVENANCE.md`, `LICENSE`, `CHANGELOG.md` (plus `package.json` itself, always
included).

- `src/` - the engine and renderer (44 modules).
- `viewer/` - an optional local viewer harness (server, player, UI).
- `examples/` - the synthetic demonstration (no game assets); generated
  output is not included.
- `docs/` - API reference, compatibility statement, this inventory.
- `README.md`, `PROVENANCE.md`, `LICENSE`, `CHANGELOG.md`.

## What is not included

- Game assets or third-party Spine project data. Input skeleton, atlas and
  page images are supplied by the user.
- Generated example output (`examples/output/`).
- The development test suites and tooling, which run in the development
  workspace.

## Node versions

`engines.node` declares `>=20.11.0`. The shipped example uses
`import.meta.dirname`, which requires Node 20.11 (or 21.2) or later; the
library `src/` itself uses no Node APIs.

Only Node 24.20.0 has actually been run against this package. Node 20 and
Node 22 are **not validated**: the declared range is a requirement, not a
claim that those versions were tested.

## Verification

- `npm pack` contents were inspected: library, viewer, examples and docs
  only.
- The tarball was installed into a clean project: 124 root exports, zero
  runtime dependencies, and the synthetic example renders successfully.
- The renderer suite (201 tests), the mutation suite (108 mutants, all
  killed) and the supporting suites pass in the development workspace.

## Licensing

MIT covers the package source (see `LICENSE`). Game assets are not covered by
that license and are never distributed.