# Utility Gap Backlog

Central list of reusable utility candidates discovered during sketch migrations.

## How to use

- Add candidates here whenever a migration audit includes a utility-gap note.
- Keep sketch-specific custom logic in-project until at least 2 sketches share the same need.
- Track status as one of: `candidate`, `in-design`, `implemented`, `deferred`.

## Candidates

### Cell and grid architecture

- ID: `grid-cell-factory`
  - Status: `implemented`
  - Priority: **essential**
  - Need: `Grid` hardcoded `new GridCell()` in a `private` method with no extension hook, making `GridCell` subclassing a dead end — the subclass was never used by `Grid` even when explicitly defined.
  - Seen in: design discussion — `_svg-example` showcase, general intent to use `class MyCell extends GridCell` per sketch.
  - Notes: fixed by adding a single `protected createCell(config: GridCellConfig): GridCell` factory hook that powers both `initializeCells()` and recursive `subdivideRecursive()` construction. `subdivide()` now returns recursive `GridCell[]` nodes with `parent`/`level` and local sibling indexing. Root-explicit APIs (`getRootNeighbor`, `getRootNeighbors4`, `getRootNeighbors`, `isRootEdge`, `isRootCorner`) were added to avoid ambiguity. See `docs/GRID_CELL_EXTENSION.md`.

- ID: `gridcell-cell-split`
  - Status: `implemented`
  - Priority: **high**
  - Need: Split `Cell` into a pure positioned agent (`Cell`) and a grid-aware subclass (`GridCell extends Cell`). Grid-specific methods (`isEdge`, `isCorner`, `getNeighbor`, `getNeighbors4/8`) move to `GridCell`. `Grid` creates `GridCell` instances internally; standalone sketch use stays with `Cell` or sketch-local subclasses.
  - Seen in: design discussion — vera standalone tile cells carry unused grid methods; Grid cells lack proper typing for neighbor returns.
  - Notes: `GridCell` co-located in `utils/grid.ts`, exported from `types/project.ts`. `Grid.cells`, `at()`, `forEach()`, `map()`, `filter()`, `randomCell()` all return `GridCell`. `subdivide()` now also returns recursive `GridCell[]` nodes (with parent chain and local sibling context), while explicit root-scoped neighbor/edge methods are available when needed.

### Path building and bezier

- ID: `svg-path-command-builder`
  - Status: `implemented`
  - Need: typed helper/DSL to compose mixed `M/L/Q/C/S/A/Z` commands without manual string assembly.
  - Seen in: `docs/audits/BALLOONEY_MIGRATION_AUDIT.md`, `docs/audits/BEZIER_LAB_MIGRATION_AUDIT.md`
  - Notes: implemented as `PathBuilder` class in `utils/svg.ts`, re-exported from `types/project.ts`. Chainable API with `Vec` overloads for all SVG path commands.

- ID: `bezier-math-toolkit`
  - Status: `implemented`
  - Need: bezier utilities for point/tangent at `t`, arc-length estimation, segment split/subdivide.
  - Seen in: `docs/audits/BEZIER_LAB_MIGRATION_AUDIT.md`
  - Notes: implemented as `quadBezControlPoint` and `splineControlPoints` pure functions in `utils/generative.ts`, re-exported from `types/project.ts`. Also added `Vec.perp()` as the generic geometric primitive they expose. `Path` private methods now delegate to these. See `docs/audits/BEZIER_MATH_REFACTOR_AUDIT.md`.

- ID: `path-debug-geometry`
  - Status: `implemented`
  - Need: reusable extraction of path debug geometry (quadratic/cubic handle points + guide segments) from the same internals used by path builders.
  - Seen in: `docs/audits/BEZIER_LAB_MIGRATION_AUDIT.md`
  - Notes: implemented as `quadBezHandles` and `splineHandles` array helpers in `utils/generative.ts`, re-exported from `types/project.ts`. `bezier-lab` overlay drawing now uses these; local duplicates removed.

- ID: `path-resampling`
  - Status: `candidate`
  - Need: uniform point spacing along quadratic/cubic path segments.
  - Seen in: `docs/audits/BEZIER_LAB_MIGRATION_AUDIT.md`
  - Notes:
    - Primary use: stable, arc-length-ish sampling for animation, stroke effects, and point-scatter overlays.
    - Collision tie-in: resampled points can act as a polygonal proxy for irregular blobs (point-in-polygon + segment intersection) after cheap bounds checks.
    - Proposed API (Vec-first): `sampleQuadBezEven(a, cp, b, spacing|count, options?)`, `sampleCubicBezEven(a, cp1, cp2, b, spacing|count, options?)`, and a path-level helper for mixed `M/L/Q/C/Z` command streams.
    - Output contract: ordered `Vec[]` along path direction, optional endpoint inclusion, optional closed-loop handling, no duplicate seam point unless requested.
    - Algorithm sketch: adaptive subdivision by flatness/length estimate, then cumulative-length remap to target spacing (avoid naive fixed-`t` stepping).
    - Validation checks: max spacing error tolerance, deterministic ordering, and stable sample count across redraws for fixed inputs.

- ID: `path-hit-testing`
  - Status: `candidate`
  - Need: reusable Vec/Vec collision predicates for irregular vector shapes represented as polyline/polygon point sets.
  - Seen in: follow-up design discussion from `path-resampling` scope and blob collision use-cases. Local implementations now in `projects/on-lines/sketches/grid-lattice-svg.js` (`insidePolygon` with edge epsilon, `crossing`, `distToSegment`, `clipOutside` = segment minus polygon, for hidden-line occlusion).
  - Notes:
    - Position in stack: consume `Vec[]` from `path-resampling` (or any polyline source), then run generic narrow-phase geometry checks.
    - Proposed API: `pointInPolygon(pt, poly, options?)`, `segmentsIntersect(a1, a2, b1, b2, options?)`, `polylineIntersectsPolyline(a, b, options?)`, `polygonIntersectsPolygon(a, b, options?)`.
    - Optional helpers: `distancePointToSegment`, `distancePointToPolyline`, and epsilon-aware comparisons for near-collinear/endpoint-touch cases.
    - Broad-phase guidance: pair with cheap AABB/bounding-circle rejection before narrow-phase tests to keep sketch loops fast.
    - Determinism/behavior: define inclusive-vs-exclusive boundary semantics once (touching edge counts as hit or not) and keep it consistent across helpers.

- ID: `progressive-edge-subdivision`
  - Status: `candidate`
  - Need: helper for progressive random edge subdivision (iterative lerp from previous split to end).
  - Seen in: `docs/audits/BALLOONEY_MIGRATION_AUDIT.md`
  - Notes: keep deterministic by always using framework seeded random source.

- ID: `polyline-spline-smoothing`
  - Status: `candidate`
  - Priority: **medium**
  - Need: smooth straight-segment polylines into cubic splines while keeping deliberate corners sharp, e.g. `smoothPathData(lines, { tension, cornerDeg })` → path `d`. First use: the Hershey/EMS fonts, which are straight segments only (no curve commands in any file, EMS included).
  - Seen in: design discussion for `projects/on-lines/sketches/hershey-card-svg.js` / `hershey-specimen-svg.js` (output of `lib/hershey` `text()`). Not implemented yet.
  - Notes:
    - Build on `Path(pts).buildSpline(t, close)` from `utils/svg.ts` (same as `fabric-01`).
    - Corners: split each polyline where the turn angle exceeds `cornerDeg` (~60°), spline each run on its own; runs share the corner point, so it stays sharp (foot of L, arms of E, spur of G).
    - `buildSpline` needs ≥ 3 points — 2-point runs (bars, crossbars) stay `M … L`. Worth hardening `buildSpline` itself for short input.
    - Closed strokes (first point = last, e.g. O / o / 0) with no corners: drop the duplicate end point and pass `close: true`, otherwise the seam kinks.
    - Hershey 1 faces are coarse (~4–8 points per bowl): high tension overshoots and wobbles, so tension stays a control.
    - Generic, not font-specific → `utils/`, not `lib/hershey` (which stays polylines-out). Specimen and card sketches would be the first users.

### Cell and grid

- ID: `cell-standalone-methods`
  - Status: `implemented`
  - Need: `Cell.center()`, `Cell.distance()`, and corner methods (`tl/tr/bl/br`) should work without a grid reference. Original port erroneously required `this.grid` to construct Vec objects.
  - Seen in: `projects/c4ta/svg/vera/index.ts` (standalone tile cells without a grid)
  - Notes: Fixed by changing `import type { Vec }` to `import { Vec }` in `utils/cell.ts` and using `new Vec(x, y)` directly. Added `tl()`, `tr()`, `bl()`, `br()` corner methods. All existing grid-attached usage unaffected.

- ID: `grid-indexing-ergonomics`
  - Status: `candidate`
  - Need: Optional 1-based row/col helpers for sketch ergonomics (human-friendly `1..n` checks) while keeping core `row`/`col` 0-based for array compatibility.
  - Seen in: `projects/svg/anni/index.ts` (rule checks like `row === 3` can be mentally off-by-one from visual counting)
  - Notes: Consider non-breaking helpers (for example getters like `row1` / `col1`) rather than changing base indexing semantics.

- ID: `grid-traversal-order`
  - Status: `candidate`
  - Need: Optional traversal mode for `Grid.forEach`/`map` (row-major default, optional column-major) to support direction-dependent progressive pattern logic without changing `row`/`col`, `index`, or `at(row,col)` semantics.
  - Seen in: `projects/svg/anni/sketches/anni1.js` (neighbor-influenced cell modes), anticipated for future left-to-right progressive pattern sketches.
  - Notes: Keep this iteration-only and backward-compatible; avoid mode-dependent indexing conversions to prevent breaking existing cell/index logic.

- ID: `grid-irregular-track-sizing`
  - Status: `candidate`
  - Need: Optional irregular row/column track sizing (`rowHeights` / `colWidths` by weights or explicit sizes) for non-uniform grids.
  - Seen in: design discussion after square-fit extension (`squareByCount` / `squareByShortSide` + `contain|cover|stretch`).
  - Notes:
    - Deferred intentionally; current `Grid` remains uniform-cell focused, with opt-in square-fit behavior and non-breaking default `stretch`.
    - Irregular tracks impact layout normalization, cumulative offsets, validation, and expected geometry in sketches that currently assume uniform cell dimensions.
    - Recommend revisiting as a separate utility/class once at least 2 sketches need it, rather than broadening base `Grid` prematurely.

### Seed and noise

- ID: `coordinate-cell-hash`
  - Status: `implemented`
  - Need: deterministic float in `[0, 1)` keyed by an arbitrary tuple of discrete values (sketch ID, channel ID, col, row, etc.), independent of draw order and PRNG stream position.
  - Seen in: `projects/c4ta/svg/vera/index.ts` (as `stableUnit`/`stableIndex`), `projects/svg/lattice-drift/index.ts` (inline `simplex2` mixing in `rowColor`)
  - Notes: implemented as `utils.noise.cell(...keys)` in `utils/generative.ts`. Uses seeded `noise2D` with non-axis-aligned irrational scale factors to map key tuples to uncorrelated values. Prefer over manual `simplex2` mixing whenever per-cell stable randomness is needed. Active user: `projects/svg/lattice-drift/index.ts` (row colors). Vera originally used this but was later refactored to per-sketch PRNG instances — a clearer pattern for the multi-sketch toggle case.

### Geometry and grid composition

- ID: `overlap-grid-tiling`
  - Status: `candidate`
  - Need: helper for overlap-tile dimensions/offset stepping (`tileW`, `tileH`, overlap, stepped origins).
  - Seen in: `docs/audits/VERA_MIGRATION_AUDIT.md`
  - Notes: candidate extraction target if more overlap-tile sketches are migrated.

- ID: `delaunay-circumcircle-helpers`
  - Status: `candidate`
  - Need: shared circumcircle + Delaunay filtering helpers for Voronoi/Delaunay studies.
  - Seen in: `docs/audits/VORONOI_MIGRATION_AUDIT.md`
  - Notes: keep brute-force and optimized versions separate if both appear.

- ID: `line-division-sampling-modes`
  - Status: `implemented`
  - Need: extend line-division helper to support interior-point sampling modes beyond uniform spacing (for example deterministic random sorted samples along the segment).
  - Seen in: `../svg-stuff/assets/js/engine.js` (legacy `divLength(..., t='RND')`), `../svg-stuff/mesh-01/sketch.js`
  - Notes: implemented as options-object extension on `utils.math.divLength` with modes: `uniform`, `randomGaps`, `randomSorted`, `gapAscending`, `gapDescending`, `curve`, `fibonacci`; output remains ordered along the source segment.

- ID: `contours`
  - Status: `candidate`
  - Priority: **low**
  - Need: iso-lines of a scalar field: `sampleField(f, rect + step)` and `contour(field, level)` → oriented polylines (marching squares, saddles by cell mean, crossings keyed by lattice edge so chaining is exact).
  - Seen in: `projects/on-lines/lib/contours.js`, used by `contours-svg.js`
  - Notes: already pure and framework-free, lives in the On Lines lib for now. Promote to `utils/` once a sketch outside On Lines needs it (water / foam in `this-is-water`, the Voronoi blobs). Lines run with the inside on their right, which is what a later "hatch between two levels" would build on.

### Canvas and layout

- ID: `dense-grid-raster-runtime`
  - Status: `candidate`
  - Need: Canvas-first rendering path for dense grid/cellular sketches where SVG node counts become a bottleneck (for example 60+ row CA/noise fields), while keeping deterministic seed behavior and an optional SVG export workflow.
  - Seen in: `projects/svg/growing-things/index.ts`, `projects/svg/growing-things/sketches/grid-noise-animated-canvas.js`
  - Notes:
    - Keep existing control/runtime contracts where possible (`ProjectContext`, seeded utils, redraw lifecycle).
    - Prefer a shared pattern/helper over sketch-local rewrites once at least 2 sketches need this.
    - Consider hybrid mode: interactive Canvas preview + explicit SVG export pass.

- ID: `multi-sketch-svg-stacking`
  - Status: `deferred`
  - Need: Multi-sketch sketches (one SVG per sketch, toggleable) may need overlay positioning (`el.style.position = 'relative'` + absolute sketch stages) when true stacked visibility is required.
  - Seen in: `projects/svg/anni/index.ts`
  - Notes: `anni` now uses a single-active sketch runtime helper (`runtime/sketchRuntime.ts`) instead of stacked DOM overlays. Keep this deferred until a sketch needs simultaneously mounted/toggleable sketch stacks.

- ID: `sketch-runtime-manager`
  - Status: `implemented`
  - Need: Small framework helper for sketch lifecycle wiring (`mount/switch/draw/export`) so per-sketch SVG composition is less sketch-specific boilerplate.
  - Seen in: `projects/svg/anni/index.ts` (single-active-sketch flow), expectation from layered sketches like Vera-style composition.
  - Notes: Implemented in `runtime/sketchRuntime.ts` and re-exported from `types/project.ts` as: `singleActiveSketchManager(...)` and `singleActiveSketchSetup(...)`. Sketches keep a concise `{ label, canvas, draw }` registry while setup generates runtime definitions from injected runtime context (`createContext`, `resolveRuntimeName`). Naming guidance used by this flow: `canvas` = sizing config, `container` = DOM host, `svg` = render surface, `frame` = drawable geometry.

- ID: `sketch-runtime-type-naming-polish`
  - Status: `candidate`
  - Need: Optionally shorten verbose sketch-runtime type names for local readability (for example `SingleActiveSvgLayerCreateArgs` -> `LayerCreateArgs`) while keeping runtime object vocabulary stable (`canvas`, `container`, `svg`, `frame`).
  - Seen in: `runtime/sketchRuntime.ts`, `types/project.ts`, `projects/svg/anni/index.ts`
  - Notes: prioritize zero-behavior-change aliasing/renames only; avoid API churn if utility is expected to expand beyond `anni`.

- ID: `frame-padding-css-units`
  - Status: `candidate`
  - Need: Single-SVG inner-frame layout currently supports a lightweight subset of padding units (`number`, `px`, `%`, `vmin`, plain numeric string). Add a shared resolver for broader CSS length support (`rem`, `em`, `vw`, `vh`, and potentially `calc(...)`) when simulating per-sketch artboards.
  - Seen in: `projects/svg/anni/index.ts` (`resolveInsetPx(...)` in single-SVG frame mode)
  - Notes: Keep deterministic frame math and avoid layout thrash; prefer centralizing this in a utility rather than sketch-local parsing once reused.

- ID: `svg-runtime-bounds-query`
  - Status: `candidate`
  - Need: Lightweight runtime API on `SVG` to query live DOM bounds/position (for example `getBounds()`), instead of exposing ambiguous/stale static `x/y` fields.
  - Seen in: design discussion during layered runtime/frame cleanup (`projects/svg/anni/*`, `projects/c4ta/svg/vera/*`).
  - Notes: Prefer `stage.getBoundingClientRect()`-backed semantics in a method so values stay accurate under responsive/flex layout changes; keep coordinate-space naming explicit (viewport vs document).

- ID: `control-group-conditional-visibility`
  - Status: `implemented`
  - Need: allow control groups (`type: 'group'`) to use the same conditional visibility gates as leaf controls (`visibleWhenSelectKey`, `visibleWhenSelectValue`, `visibleWhenSelectValues`) so sketch-specific groups can hide entirely when inactive.
  - Seen in: `types/project.ts`, `components/ControlPanel.vue`, `projects/svg/anni/index.ts`
  - Notes: Implemented by extending `ControlGroupDefinition` with optional `visibleWhenSelect*` fields and reusing shared select-gate visibility semantics for both groups and leaf controls; behavior remains unchanged when no visibility condition is defined.

### Controls and panel UX

- ID: `control-panel-derived-value-display`
  - Status: `candidate`
  - Need: show effective/resolved values in the control panel when a control is in an automatic mode (for example selected auto rule preset -> actual preset/rules used this draw).
  - Seen in: `projects/svg/growing-things/index.ts`, `projects/svg/growing-things/sketches/noisy-automata.js`
  - Notes: Generic panel concern, not sketch-specific. Could support optional read-only "derived value" rows or inline annotations for controls that map to runtime-selected values.

- ID: `control-randomisation-explore`
  - Status: `candidate`
  - Priority: **medium**
  - Need: a way to **randomise control parameters** (within schema min/max and option sets) so authors can explore the space and find strong presets faster than manual twiddling. Exact product shape **TBD**: project-wide vs per-sketch; single action ("shuffle"); optional constraints (lock subset, respect visibility); seed linkage; whether results write to URL/query or a disposable preset slot.
  - Seen in: exploration workflow while building `projects/sandbox/grid-almighty` grid-2 (many correlated sliders).
  - Notes: Goals TBD — balance surprise vs usability (avoid impossible combos); respect control `type` coercion and conditional visibility; consider debounce with redraw cost on heavy sketches.

- ID: `control-change-diff`
  - Status: `candidate`
  - Need: `onControlChange` passes only the full values object, so `init` projects that treat continuous controls (slider/color: debounce) differently from discrete ones (select/toggle: apply immediately) must keep a snapshot and diff it themselves.
  - Seen in: `projects/pixelate/project.config.ts`, `docs/audits/PIXELATE_MIGRATION_AUDIT.md`
  - Notes: option: pass the changed keys as a second callback argument (`(controls, changedKeys) => …`), which stays backwards compatible. Extract only when a second `init` project needs it.

- ID: `control-visibility-naming`
  - Status: `candidate`
  - Need: `visibleWhenSelectKey` / `visibleWhenSelectValue` already work with **toggle** keys (`isSelectGatedVisible` compares `String(value)`; `this-is-water` gates groups on `shadow_linked: true`), but the `Select` in the name suggests select-only. That misled the pixelate migration spec into initially leaving the posterize/threshold sliders ungated (since fixed).
  - Seen in: `components/ControlPanel.vue`, `projects/this-is-water/project.config.ts`, `docs/audits/PIXELATE_MIGRATION_AUDIT.md`
  - Notes: either document toggle gating in `README.md`/`CLAUDE.md`, or add neutral aliases (`visibleWhenKey` / `visibleWhenValue`) while keeping the old names working.

### Runtime and sketch container

- ID: `sketch-container-dynamic-aspect`
  - Status: `candidate`
  - Priority: **high**
  - Need: change the **sketch layer container** (`resolveContainer` output: canvas pixel size, wrapper centering) in response to control changes, not only at mount or sketch switch. Today container mode lives on `ProjectSketchDefinition.container`; `singleActiveSketchManager` calls `resolveContainer` inside `mountActiveIfNeeded` (resize remounts, control change does not).
  - Seen in: `projects/sandbox/grid-almighty` grid-2 — inner artboard uses `resolveInnerFrame` per draw as a workaround; true 16:9 **canvas** + export would still follow the fixed sketch container.
  - Notes:
    - Separate from `resolveInnerFrame`-style letterboxing inside a fixed canvas (already cheap per frame).
    - Options to explore: remount active layer when a declared “container control” changes; or optional `getContainerConfig(controls) => ContainerConfig` hook on sketch defs; watch for double layout thrash with `ResizeObserver`.
    - PNG/SVG export dimensions should stay coherent if outer size changes.

- ID: `dom-image-technique`
  - Status: `deferred`
  - Need: a first-class technique for DOM/image-based projects (image elements, worker-rendered bitmaps, hover interaction) that need neither the canvas2d nor the SVG runtime, so they can use `draw()`/sketch definitions instead of the `init` escape hatch.
  - Seen in: `projects/pixelate/project.config.ts`, `docs/audits/PIXELATE_MIGRATION_AUDIT.md`
  - Notes: deferred on purpose; the pixelate spec ruled out a new technique and `init` covers it. Revisit if more DOM-type projects arrive (e.g. the planned text dither/blur effect built on `lib/pixelate/stepper.js`).

### SVG / plotter output

- ID: `svg-group-helper`
  - Status: `candidate`
  - Priority: **medium**
  - Need: helper on the SVG utility to create a `<g id>` under a parent (default: stage), e.g. `svg.group(id, parent?)`, so pen layers and sub-groups don't need `createElementNS` boilerplate.
  - Seen in: `projects/on-lines/sketches/patchwork-lines-svg.js`, `texture-sheet-svg.js`, `lattice-moire-svg.js`, `grid-lattice-svg.js`, `water-lines-svg.js` (identical local `group()`)
  - Notes: optionally accept shared pen attrs (stroke, stroke-width, fill none, round caps/joins) since every pen group sets the same five attributes.

- ID: `join-segments`
  - Status: `candidate`
  - Priority: **medium**
  - Need: join same-direction segments `[a, b]` whose end meets another's start into continuous polylines (one path per line → no pen lift per cell).
  - Seen in: `projects/on-lines/sketches/patchwork-lines-svg.js`, `lattice-moire-svg.js` (identical local `joinSegments()`), `grid-lattice-svg.js`, `water-lines-svg.js` (hardened variant)
  - Notes: current version keys points by `toFixed(3)` and assumes all segments of a direction run the same way. A general version might also join reversed segments, but keep the simple contract unless a sketch needs more.
    - Known edge case in the patchwork/moiré copies: `byStart` is a plain Map, so two segments starting at the same key overwrite each other — one gets silently dropped if its start is also some segment's end — and a closed loop never terminates. The `grid-lattice-svg` copy fixes both (list per start key + `used` set + leftover pass); use that one if this gets extracted.

- ID: `relax-constraints`
  - Status: `candidate`
  - Priority: **medium**
  - Need: small position-based dynamics toolkit for relaxing point nets / strands: distance constraints (max = rope, min, exact), axis order with min gap, bending / Laplacian smoothing, bounds; plus a fixed-step solver loop. Deterministic as long as forces come from seeded utils and iteration order is fixed.
  - Seen in: `projects/on-lines/sketches/fabric-02.js` (local `keepWithin`, `keepOrder`, `smooth`, `downhill`; solver in `MyGrid.relax()`)
  - Notes: operates on mutable `{ x, y }` — `Vec` caches its length in the constructor, so it can't be mutated in place. A Verlet integrator (velocity from previous position) would be the natural addition once something animates; the static relaxation doesn't need it. `downhill(field, x, y, h)` (noise gradient) could go with the noise utils instead.

### SVG export

- ID: `async-svg-text-export`
  - Status: `candidate`
  - Priority: **medium**
  - Need: framework hook to `await` async post-draw steps (e.g. `svg-text-to-path` `replaceAll()`) before `download-svg` serializes the stage.
  - Seen in: `docs/audits/LLAL_PATTERN_MIGRATION_AUDIT.md` (`projects/llal-pattern`)
  - Notes: current workaround uses custom `init()` + separate `download-svg-outlined` action that awaits a sketch-module promise.

### p5 migration helpers

- ID: `asset-path-preload-helper`
  - Status: `candidate`
  - Need: convention/helper for custom static asset preload paths (fonts/textures/media) with clear errors.
  - Seen in: `docs/audits/TYPE_IN_SPACE_MIGRATION_AUDIT.md`
  - Notes: applies to p5 sketches with `preload()` dependencies.

- ID: `signed-velocity-init`
  - Status: `candidate`
  - Need: helper for signed random velocity vectors with min/max magnitude bounds.
  - Seen in: `docs/audits/CLICKY_POLYGON_MIGRATION_AUDIT.md`
  - Notes: only extract when reused beyond node-network sketches.

### Typing and iteration ergonomics

- ID: `js-sketch-minimal-jsdoc`
  - Status: `candidate`
  - Need: tiny shared JSDoc pattern/snippet for sketch modules authored as `.js` so sketch iteration stays low-friction while preserving editor autocomplete on draw context.
  - Seen in: `projects/svg/anni/sketches/anni1.js`, `projects/svg/anni/sketches/anni2.js`
  - Notes: keep this intentionally lightweight (for example one `@param` on exported draw functions) and avoid full TypeScript-style annotations inside JS files.

- ID: `sketch-module-export-convention`
  - Status: `candidate`
  - Need: establish a templating convention for sketch modules to export generic function names (for example `draw`) and alias them at import sites (`draw as drawLayerX`) so per-file naming carries identity while APIs stay uniform.
  - Seen in: `projects/svg/anni/index.ts`, `projects/svg/anni/sketches/anni1.js`, `projects/svg/anni/sketches/anni2.js`
  - Notes: keep compatibility with current sketch registry pattern and apply first in templates/new sketches before retrofitting older files.
