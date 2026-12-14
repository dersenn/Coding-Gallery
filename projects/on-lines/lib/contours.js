// ─── Contours ────────────────────────────────────────────────────────────────
// Iso-lines of a scalar field: sample f(x, y) on a lattice, then marching
// squares per level. Pure geometry, no DOM, no framework imports (same deal
// as textures.js).
//
// Conventions
// - Units are whatever the caller uses (mm on our print sheets).
// - Points are plain { x, y }. Output is polylines: Array<Array<{x,y}>>.
//   Closed loops repeat their first point.
// - "Inside" means value > level. Every line runs with the inside on its
//   right (screen coords, y down), i.e. loops around a peak run clockwise.
//   Handy later for hatching between levels.
// - Lines that hit the sampled rect stay open; nothing is closed along the
//   border.
//
// Usage
//   const field = sampleField((x, y) => …, { x, y, width, height, step })
//   const lines = contour(field, level)

/**
 * Sample f on a (cols + 1) × (rows + 1) lattice covering the rect exactly.
 * `step` is the target spacing; the real one is stretched to fit.
 */
export function sampleField(f, { x, y, width, height, step }) {
  const cols = Math.max(1, Math.round(width / step))
  const rows = Math.max(1, Math.round(height / step))
  const sx = width / cols
  const sy = height / rows
  const values = new Float64Array((cols + 1) * (rows + 1))

  let min = Infinity, max = -Infinity
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const val = f(x + c * sx, y + r * sy)
      values[r * (cols + 1) + c] = val
      if (val < min) min = val
      if (val > max) max = val
    }
  }

  return { x, y, sx, sy, cols, rows, values, min, max }
}

/**
 * Marching squares for one level → polylines.
 *
 * Per cell, walk the edges clockwise (top, right, bottom, left). A crossing
 * going inside → outside is an exit, outside → inside an entry; each segment
 * runs exit → entry. Saddles (4 crossings) are resolved by the cell's mean:
 * mean inside → the inside connects through the centre.
 *
 * Crossings are keyed by lattice edge, not by coordinate, so chaining is
 * exact: a segment's entry edge is the next cell's exit edge.
 */
export function contour(field, level) {
  const { x, y, sx, sy, cols, rows, values } = field
  const W = cols + 1
  const val = (r, c) => values[r * W + c]
  const inside = (r, c) => val(r, c) > level

  // edge ids: horizontal (r, c)→(r, c+1) and vertical (r, c)→(r+1, c)
  const hId = (r, c) => r * W + c
  const vId = (r, c) => W * (rows + 1) + r * W + c

  const point = (r0, c0, r1, c1) => {
    const a = val(r0, c0)
    const t = (level - a) / (val(r1, c1) - a)
    return {
      x: x + (c0 + (c1 - c0) * t) * sx,
      y: y + (r0 + (r1 - r0) * t) * sy,
    }
  }

  const segs = new Map() // exit edge id → { from, to, a, b }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tl = inside(r, c), tr = inside(r, c + 1)
      const br = inside(r + 1, c + 1), bl = inside(r + 1, c)
      if (tl === tr && tr === br && br === bl) continue

      // clockwise: [edge id, from corner, to corner, from inside, to inside]
      const edges = [
        [hId(r, c),     [r, c],         [r, c + 1],     tl, tr], // top
        [vId(r, c + 1), [r, c + 1],     [r + 1, c + 1], tr, br], // right
        [hId(r + 1, c), [r + 1, c + 1], [r + 1, c],     br, bl], // bottom
        [vId(r, c),     [r + 1, c],     [r, c],         bl, tl], // left
      ]

      const crossings = edges
        .filter(([, , , a, b]) => a !== b)
        .map(([id, [r0, c0], [r1, c1], a]) => ({ id, exit: a, pt: point(r0, c0, r1, c1) }))

      const link = (from, to) => segs.set(from.id, { from: from.id, to: to.id, a: from.pt, b: to.pt })

      if (crossings.length === 2) {
        const [a, b] = crossings
        a.exit ? link(a, b) : link(b, a)
      } else {
        const mean = (val(r, c) + val(r, c + 1) + val(r + 1, c + 1) + val(r + 1, c)) / 4
        const shift = mean > level ? 1 : 3 // next / previous crossing clockwise
        crossings.forEach((cr, i) => {
          if (cr.exit) link(cr, crossings[(i + shift) % 4])
        })
      }
    }
  }

  return chain(segs)
}

/**
 * Exit-edge-keyed segments → polylines. A segment's `to` edge is where the
 * next one starts (`from`), so following the map walks a line. Chains that
 * start on the border first; what's left are loops, which end back on their
 * first point.
 */
function chain(segs) {
  const starts = new Set(segs.keys())
  ;[...segs.values()].forEach(s => starts.delete(s.to))

  const follow = (first) => {
    const pts = [first.a]
    for (let s = first; s; s = segs.get(s.to)) {
      segs.delete(s.from)
      pts.push(s.b)
    }
    return pts
  }

  const lines = [...starts].map(id => follow(segs.get(id)))
  while (segs.size) lines.push(follow(segs.values().next().value))
  return lines
}
