# Grid & Lattice (SVG) — refactor to current sketch standards

Status: `done` (2026-12-01)

Outcome:
- Points 1–6 done; structure now mirrors `lattice-moire-svg.js`. Edge modes emit
  per-cell top/left edges plus bottom/right for the last row/col
  (`cell.edgeFlags()`), tagged `h` / `v` and joined per direction.
- Verified against the old version (same seed, A4, all four modes, gate 0 / 0.5,
  pin on/off): identical geometry everywhere except **edge modes with gate > 0**,
  where the gate now uses cell-centre noise instead of per-segment midpoint
  noise (a consequence of point 6; a cell's top + left edge now drop together).
  `mid` is identical in all cases (its segment midpoint *is* the cell centre).
- Added: `occlude` toggle (default off) — hidden-line pass in `MyGrid.occlude()`,
  painter's order like the canvas fills. Local `joinSegments()` hardened for
  shared start points / loops that occlusion produces in dense folds.
- Added: `depth` select (visible with occlusion): `auto` (default), `rows`,
  `cols`. With occlusion every cell draws its full outline and lines carry an
  edge id, so a shared edge keeps only the upper copy (no open cells when a
  third cell covers the owner's edge).
- Stacking findings: order must run *along* the folds. Stacked across them, the
  two layers of a fold sit ~1 row apart and their order flips row by row →
  dashed crease lines (user export seed e81b58f4, 139×309, warpScaleY 0.2:
  1441 pieces < 1 mm with rows, 52 with cols). Warp stretched in y folds
  columns, stretched in x folds rows → `auto` = cols if warpScaleX ≥
  warpScaleY. Isotropic: about even. Tried and dropped: cell-noise depth,
  warped-y sort, diagonal (row + col) — all shard more.
- Open: residual dashes on the crease line itself (the line runs along the
  fold, layer order there is genuinely ambiguous); short bits at pinned edges.
