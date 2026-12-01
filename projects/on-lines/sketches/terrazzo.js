import { Path, splineHandles } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'

// ─── Terrazzo ────────────────────────────────────────────────────────────────
// Packed stone chips as plain outlines, base for terrazzo / rock studies.
// Each stone = convex hull of a few points scattered near the rim of a rotated,
// squashed ellipse → angular, crushed-stone contours. Sizes follow a power
// curve (few big, many small) and are placed largest first, dart-throwing
// until each fits with at least `gap` to its neighbours.
// Outlines are kept as plain point lists (stone.pts) so triangulation /
// textures can be built on top later.
// Background: horizontal stripes on a second pen, clipped at the stones'
// drawn contours (rounded ones included), so nothing is plotted twice.
// Units: viewBox is in mm (print target svg @ 25.4 dpi).

/** Andrew's monotone chain. Returns the hull's points (from the input), CCW. */
function convexHull(pts) {
  const sorted = [...pts].sort((a, b) => a.x - b.x || a.y - b.y)
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const half = (list) => {
    const h = []
    list.forEach(p => {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop()
      h.push(p)
    })
    return h
  }
  const lower = half(sorted)
  const upper = half([...sorted].reverse())
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

function bounds(pts) {
  const xs = pts.map(p => p.x)
  const ys = pts.map(p => p.y)
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
}

function boundsApart(a, b, gap) {
  return b.minX - a.maxX >= gap || a.minX - b.maxX >= gap ||
         b.minY - a.maxY >= gap || a.minY - b.maxY >= gap
}

/**
 * Separating axis test for two convex polygons: true if they are at least
 * `gap` apart along one of their edge normals. Conservative (may reject a
 * pair that is just far enough apart corner-to-corner) — fine for packing.
 */
function separated(a, b, gap) {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]
      const q = poly[(i + 1) % poly.length]
      const len = Math.hypot(q.x - p.x, q.y - p.y)
      const nx = -(q.y - p.y) / len
      const ny = (q.x - p.x) / len
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity
      a.forEach(s => { const d = s.x * nx + s.y * ny; minA = Math.min(minA, d); maxA = Math.max(maxA, d) })
      b.forEach(s => { const d = s.x * nx + s.y * ny; minB = Math.min(minB, d); maxB = Math.max(maxB, d) })
      if (minB - maxA >= gap || minA - maxB >= gap) return true
    }
  }
  return false
}

/** Spatial hash keys covering a bounds box. */
function hashKeys(b, cell) {
  const keys = []
  for (let ix = Math.floor(b.minX / cell); ix <= Math.floor(b.maxX / cell); ix++) {
    for (let iy = Math.floor(b.minY / cell); iy <= Math.floor(b.maxY / cell); iy++) {
      keys.push(`${ix},${iy}`)
    }
  }
  return keys
}

/** One stone contour around (0, 0), `size` = long-axis diameter. */
function stoneOutline(size, shape, { v, rnd, rndInt, rndRange }) {
  const rx = size / 2
  const ry = rx * (1 - shape.elongation * rnd())
  const rotation = rnd() * Math.PI * 2
  const n = rndInt(shape.pointsMin, shape.pointsMax)
  const pts = Array.from({ length: n }, () => {
    const a = rnd() * Math.PI * 2
    const r = rndRange(shape.rimMin, 1)
    return v(Math.cos(a) * rx * r, Math.sin(a) * ry * r).rot(rotation)
  })
  return convexHull(pts)
}

/** Place stones largest first; each gets `tries` random positions to fit. */
function buildStones({ area, sizes, gap, tries, shape, utils }) {
  const { v, rndRange } = shortcuts(utils)
  const cell = Math.max(sizes[0] / 4, gap * 2)
  const hash = new Map()
  const stones = []

  sizes.forEach(size => {
    const outline = stoneOutline(size, shape, shortcuts(utils))
    const local = bounds(outline)

    for (let t = 0; t < tries; t++) {
      const x = rndRange(area.x - local.minX, area.x + area.width - local.maxX)
      const y = rndRange(area.y - local.minY, area.y + area.height - local.maxY)
      const pts = outline.map(p => v(p.x + x, p.y + y))
      const b = bounds(pts)

      const near = new Set()
      const query = { minX: b.minX - gap, maxX: b.maxX + gap, minY: b.minY - gap, maxY: b.maxY + gap }
      hashKeys(query, cell).forEach(k => hash.get(k)?.forEach(s => near.add(s)))
      const fits = [...near].every(s => boundsApart(s.bounds, b, gap) || separated(s.pts, pts, gap))
      if (!fits) continue

      const stone = { pts, bounds: b, size }
      stones.push(stone)
      hashKeys(b, cell).forEach(k => {
        if (!hash.has(k)) hash.set(k, [])
        hash.get(k).push(stone)
      })
      break
    }
  })
  return stones
}

/** Point on a cubic bezier at t (de Casteljau). */
function cubicPoint(a, b, c, d, t) {
  const ab = a.lerp(b, t), bc = b.lerp(c, t), cd = c.lerp(d, t)
  return ab.lerp(bc, t).lerp(bc.lerp(cd, t), t)
}

/**
 * The closed spline Path.buildSpline(t, true) draws, flattened to points —
 * same handles (splineHandles), so clipping matches the plotted curve.
 * Candidate for UTILITY_GAP_BACKLOG (path-resampling).
 */
function splineOutline(pts, t, steps = 8) {
  const handles = splineHandles(pts, t)
  return handles.flatMap((h, i) => {
    const next = handles[(i + 1) % handles.length]
    return Array.from({ length: steps }, (_, s) => cubicPoint(h.pt, h.cpOut, next.cpIn, next.pt, s / steps))
  })
}

/** x-intervals [x0, x1] where the horizontal line at y is inside the polygon (even-odd). */
function insideIntervals(poly, y) {
  const xs = []
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]
    if ((p.y <= y) !== (q.y <= y)) xs.push(p.x + (y - p.y) / (q.y - p.y) * (q.x - p.x))
  })
  xs.sort((a, b) => a - b)
  const intervals = []
  for (let i = 0; i + 1 < xs.length; i += 2) intervals.push([xs[i], xs[i + 1]])
  return intervals
}

/**
 * Horizontal stripes across the area, cut out where they hit a stone.
 * Returns segments [a, b] in plot order (serpentine: every other row reversed).
 */
function buildStripes({ area, spacing, stones, utils }) {
  const { v } = shortcuts(utils)
  const left = area.x
  const right = area.x + area.width
  const rows = Math.floor(area.height / spacing)
  const offsetY = (area.height - (rows - 1) * spacing) / 2 // centre the block of lines

  const segments = []
  for (let r = 0; r < rows; r++) {
    const y = area.y + offsetY + r * spacing

    const holes = stones
      .filter(s => s.outlineBounds.minY < y && s.outlineBounds.maxY > y)
      .flatMap(s => insideIntervals(s.outline, y))
      .sort((a, b) => a[0] - b[0])

    const row = []
    let x = left
    holes.forEach(([x0, x1]) => {
      if (x0 > x) row.push([v(x, y), v(x0, y)])
      x = Math.max(x, x1)
    })
    if (x < right) row.push([v(x, y), v(right, y)])

    if (r % 2 === 1) row.reverse().forEach(seg => seg.reverse())
    segments.push(...row)
  }
  return segments
}

// No svg group helper in utils/svg.ts yet — candidate for UTILITY_GAP_BACKLOG.
function penGroup(svg, id, color, width) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  g.setAttribute('id', id)
  g.setAttribute('fill', 'none')
  g.setAttribute('stroke', color)
  g.setAttribute('stroke-width', width)
  g.setAttribute('stroke-linecap', 'round')
  g.setAttribute('stroke-linejoin', 'round')
  svg.stage.append(g)
  return g
}

function drawStones(svg, stones, { id, color, width, roundness }) {
  const pen = penGroup(svg, id, color, width)
  stones.forEach(stone => {
    const path = new Path(stone.pts, true)
    const d = roundness > 0 ? path.buildSpline(roundness, true) : path.buildPolygon(true)
    pen.append(svg.path(d, 'none', color, width))
  })
}

function drawStripes(svg, segments, { id, color, width }) {
  const pen = penGroup(svg, id, color, width)
  segments.forEach(seg => {
    pen.append(svg.path(new Path(seg).buildPolygon(false), 'none', color, width))
  })
}



export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  const { rnd, lerp } = shortcuts(utils)
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = svg.print.margin

  const area = {
    x: border.left,
    y: border.top,
    width: trimWidth - border.left - border.right,
    height: trimHeight - border.top - border.bottom,
  }


  // SIZES — power curve, largest first

  const sizes = Array.from({ length: c.count }, () => lerp(mm(c.sizeMin), mm(c.sizeMax), rnd() ** c.sizeBias))
    .sort((a, b) => b - a)


  // STONES

  const stones = buildStones({
    area,
    sizes,
    gap: mm(c.gapMm),
    tries: c.tries,
    shape: {
      pointsMin: c.pointsMin,
      pointsMax: c.pointsMax,
      rimMin: c.rimMin,
      elongation: c.elongation,
    },
    utils,
  })


  // OUTLINES — contour as drawn (rounded = flattened spline), for clipping

  stones.forEach(stone => {
    stone.outline = c.roundness > 0 ? splineOutline(stone.pts, c.roundness) : stone.pts
    stone.outlineBounds = bounds(stone.outline)
  })


  // STRIPES — background, clipped at the stones

  const stripes = buildStripes({
    area,
    spacing: mm(10 / c.stripeDensity), // lines per cm
    stones,
    utils,
  })


  // DRAWING

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  drawStones(svg, stones, { id: 'pen-1', color: theme.black, width: mm(c.penMm), roundness: c.roundness })
  drawStripes(svg, stripes, { id: 'pen-2', color: theme.black, width: mm(c.stripePenMm) })

  if (c.showTrim) svg.drawTrimBox()
}
