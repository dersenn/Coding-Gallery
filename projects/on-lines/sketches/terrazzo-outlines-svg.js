import { Path } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'

// ─── Terrazzo Outlines ───────────────────────────────────────────────────────
// Packed stone chips as plain outlines, base for terrazzo / rock studies.
// Each stone = convex hull of a few points scattered near the rim of a rotated,
// squashed ellipse → angular, crushed-stone contours. Sizes follow a power
// curve (few big, many small) and are placed largest first, dart-throwing
// until each fits with at least `gap` to its neighbours.
// Outlines are kept as plain point lists (stone.pts) so triangulation /
// textures can be built on top later.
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

// No svg group helper in utils/svg.ts yet — candidate for UTILITY_GAP_BACKLOG.
function group(id, parent) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  g.setAttribute('id', id)
  parent.append(g)
  return g
}



export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  const { rnd, lerp } = shortcuts(utils)
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = {
    top: mm(12),
    right: mm(12),
    bottom: mm(18),
    left: mm(12),
  }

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


  // DRAWING — one pen, one closed path per stone

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  const stroke = theme.black
  const penW = mm(c.penMm)

  const pen = group('pen-1', svg.stage)
  pen.setAttribute('fill', 'none')
  pen.setAttribute('stroke', stroke)
  pen.setAttribute('stroke-width', penW)
  pen.setAttribute('stroke-linejoin', 'round')

  stones.forEach(stone => {
    const path = new Path(stone.pts, true)
    const d = c.roundness > 0 ? path.buildSpline(c.roundness, true) : path.buildPolygon(true)
    pen.append(svg.path(d, 'none', stroke, penW))
  })

  if (c.showTrim) svg.drawTrimBox()
}
