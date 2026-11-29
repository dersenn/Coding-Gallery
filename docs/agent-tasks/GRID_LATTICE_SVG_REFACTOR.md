# Grid & Lattice (SVG) — refactor to current sketch standards

Status: `candidate` — deferred, not started.

`projects/on-lines/sketches/grid-lattice-svg.js` predates the CLAUDE.md
cleanup and doesn't follow the patterns in `patchwork-lines-svg.js` /
`lattice-moire-svg.js`. Bring it in line **without changing output**
(same lattice, same line modes, same noise gate behaviour).

Use `lattice-moire-svg.js` as the template: it is essentially this sketch
restructured, for two lattices and H/V lines only.

## Deviations to fix

1. **No `MyGrid` / `MyCell`.** Lattice build/warp are module-level functions
   (`buildLattice`, `warpLattice`, `pinWeight`). Move build/warp/geometry
   into `MyGrid` methods (as in `grid-lattice-1.js` / `lattice-moire-svg.js`);
   `pinWeight` can stay a module-level pure helper.
2. **Own path serialiser.** `toD()` duplicates `new Path(pts).buildPolygon(false)`.
3. **Inline group creation.** Pen group built with `createElementNS` in
   `draw()`; use the local `group()` helper (or `svg.group` once
   `svg-group-helper` lands — see UTILITY_GAP_BACKLOG).
4. **Defensive coercion / fallbacks** (CLAUDE.md "What to avoid"):
   `{...}[c.lineMode]?.() ?? []`, `Math.max(1, Math.floor(c.octaves))`,
   `if (!svg?.print)` → `if (!svg)`.
5. **No `draw()` sections.** Add uppercase section comments
   (GRID / WARPING LATTICE / LINES / DRAWING); drop the module-level
   `// --- lattice ---` style headers.
6. **Noise gate at draw time.** Currently sampled per segment inside
   `gateStrand()`. Sample into cells first (`cell.noise = cell.noiseSample(...)`),
   then filter cell segments and join with `joinSegments()`.

## Line modes to preserve

- `mid` — vertical lines through cell midpoints (ct → cb)
- `rows` / `cols` — lattice edge lines (horizontal / vertical)
- `grid` — rows + cols

Edge modes (`rows`, `cols`, `grid`) need rows+1 / cols+1 lines, so cells
alone don't cover the last edge: either emit top/left edges per cell plus
bottom/right edges for the last row/col, or keep strands from the lattice
directly — pick whichever reads simpler.

## Validation

- Compare SVG output before/after with the same seed + controls (path count
  and visual diff) for each line mode, with and without noise gate and pinning.
- `npx vue-tsc --noEmit`
