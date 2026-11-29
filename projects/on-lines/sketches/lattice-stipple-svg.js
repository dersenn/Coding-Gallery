import { Grid, GridCell, Path } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'
import { poissonPoints, dot, toPathData } from '../lib/textures.js'

// ─── Lattice Stipple ─────────────────────────────────────────────────────────
// Warped lattice (as lattice-moire / grid-lattice), every field stippled.
// Dots come from ONE Poisson scatter over the whole sheet; each field keeps
// the dots inside it with probability = its density. So the stipple runs on
// seamlessly across fields; only the tone changes, field by field.
// Two pens: black + one colour, one pen per field.
// Units: viewBox is in mm (print target svg @ 25.4 dpi).



// TONE — field noise (0 … 1, after contrast) → share of dots kept. Tinker here.
const tone = (n, { min, max }) => min + (max - min) * n


/** Edge pinning weight for lattice index i of n — cubic ease-out over `falloff`. */
function pinWeight(i, n, falloff) {
  const d = Math.min(i, n - i)
  if (falloff <= 0) return d === 0 ? 0 : 1
  const t = Math.max(0, Math.min(1, d / falloff))
  return 1 - (1 - t) ** 3
}

/** Points sorted by x → those with x0 ≤ x ≤ x1 (binary search for the start). */
function pointsInXRange(sorted, x0, x1) {
  let lo = 0, hi = sorted.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (sorted[mid].x < x0) lo = mid + 1
    else hi = mid
  }
  const out = []
  for (let i = lo; i < sorted.length && sorted[i].x <= x1; i++) out.push(sorted[i])
  return out
}

// No svg group helper in utils/svg.ts yet — candidate for UTILITY_GAP_BACKLOG.
function group(id, parent) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  g.setAttribute('id', id)
  parent.append(g)
  return g
}



class MyGrid extends Grid {
  createCell(config) {
    return new MyCell(config)
  }

  buildLattice() {
    const { v } = shortcuts(this.utils)
    const origin = this.at(0, 0).tl()
    const cellW = this.at(0, 0).width
    const cellH = this.at(0, 0).height
    this.lattice = Array.from({ length: this.rows + 1 }, (_, r) =>
      Array.from({ length: this.cols + 1 }, (_, c) => v(origin.x + c * cellW, origin.y + r * cellH))
    )
  }

  /** fbm displacement, mean-centred so the warp doesn't drift the whole sheet. */
  warpLattice({ fbm2, warpAmp, pinEdges, pinFalloff }) {
    let sumDx = 0, sumDy = 0
    const offsets = this.lattice.map(row => row.map(p => {
      const dx = fbm2(p.x, p.y + 100)
      const dy = fbm2(p.x - 100, p.y)
      sumDx += dx
      sumDy += dy
      return { dx, dy }
    }))
    const count = (this.rows + 1) * (this.cols + 1)
    const meanDx = sumDx / count
    const meanDy = sumDy / count

    for (let r = 0; r <= this.rows; r++) {
      for (let c = 0; c <= this.cols; c++) {
        const p = this.lattice[r][c]
        const { dx, dy } = offsets[r][c]
        const wx = pinEdges ? pinWeight(c, this.cols, pinFalloff) : 1
        const wy = pinEdges ? pinWeight(r, this.rows, pinFalloff) : 1
        p.x += (dx - meanDx) * warpAmp * wx
        p.y += (dy - meanDy) * warpAmp * wy
      }
    }
  }

  /** Warped corners per cell, from the shared lattice (neighbours share points). */
  assignCellGeometry() {
    this.forEach(cell => {
      const { row: r, col: c } = cell
      cell.corners = [
        this.lattice[r][c],         // tl
        this.lattice[r][c + 1],     // tr
        this.lattice[r + 1][c + 1], // br
        this.lattice[r + 1][c],     // bl
      ]
    })
  }

  /** Bounding rect of the warped lattice — the area the stipple has to cover. */
  latticeBounds() {
    const pts = this.lattice.flat()
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y)
    const x = Math.min(...xs), y = Math.min(...ys)
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
  }

  /** Lattice edges as polylines: rows + cols. */
  latticeLines() {
    const rows = this.lattice.map(row => row.slice())
    const cols = this.lattice[0].map((_, c) => this.lattice.map(row => row[c]))
    return [...rows, ...cols]
  }
}

class MyCell extends GridCell {
  constructor(config) {
    super(config)
    this.corners = []
    this.noise = 0    // tone
    this.penNoise = 0 // which pen
    this.density = 0
    this.pen = 'pen-1'
    this.dots = []
  }

  // ── geometry (warped) ──

  warpedCenter() {
    const { v } = shortcuts(this.grid.utils)
    const [tl, tr, br, bl] = this.corners
    return v((tl.x + tr.x + br.x + bl.x) / 4, (tl.y + tr.y + br.y + bl.y) / 4)
  }

  bounds() {
    const xs = this.corners.map(p => p.x), ys = this.corners.map(p => p.y)
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
  }

  /** Point in the warped quad (ray casting). Shared edges → each point lands in one field. */
  contains(p) {
    let inside = false
    const q = this.corners
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
      if ((q[i].y > p.y) !== (q[j].y > p.y) &&
        p.x < ((q[j].x - q[i].x) * (p.y - q[i].y)) / (q[j].y - q[i].y) + q[i].x) inside = !inside
    }
    return inside
  }

  // ── noise ──

  noiseSample(fbm2, offset) {
    const { x, y } = this.warpedCenter()
    return fbm2(x + offset, y + offset)
  }

  // ── stipple: keep this field's share of the sheet-wide scatter ──

  stipple(sortedPoints, rnd) {
    const { x0, x1, y0, y1 } = this.bounds()
    this.dots = pointsInXRange(sortedPoints, x0, x1)
      .filter(p => p.y >= y0 && p.y <= y1 && this.contains(p))
      .filter(() => rnd() < this.density)
  }

  draw(svg, layers, style) {
    if (!this.dots.length) return
    const marks = this.dots.map(p => dot(p, { r: style.dotR }))
    layers[this.pen].append(svg.path(toPathData(marks), 'none', style.colors[this.pen], style.penW))
  }
}



export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  const { rnd, simplex2, noiseField } = shortcuts(utils)
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = {
    top: mm(12),
    right: mm(12),
    bottom: mm(18),
    left: mm(12),
  }

  // PENS — black + one colour
  const pens = [
    { id: 'pen-1', color: theme.black },
    { id: 'pen-2', color: theme.palette[0] },
  ]

  const style = {
    colors: Object.fromEntries(pens.map(p => [p.id, p.color])),
    penW: mm(c.penMm),
    dotR: mm(c.penMm) / 2, // dot ≈ 2 × pen wide, see textures.js dot()
  }


  // GRID + WARPING LATTICE

  const grid = new MyGrid({
    cols: c.cols,
    rows: c.rows,
    width: trimWidth - border.left - border.right,
    height: trimHeight - border.top - border.bottom,
    x: border.left,
    y: border.top,
    utils,
  })

  const fbm2 = noiseField(simplex2, {
    frequency: c.warpScale,
    frequencyX: c.warpScaleX,
    frequencyY: c.warpScaleY,
    octaves: c.octaves,
    lacunarity: c.lacunarity,
    persistence: c.persistence,
  })

  grid.buildLattice()
  grid.warpLattice({
    fbm2,
    warpAmp: mm(c.warpAmpMm),
    pinEdges: c.pinEdges,
    pinFalloff: c.pinFalloff,
  })
  grid.assignCellGeometry()

  const cells = grid.cells


  // NOISE → TONE

  cells.forEach(cell => { cell.noise = cell.noiseSample(fbm2, c.toneOffset) })

  const min = Math.min(...cells.map(cell => cell.noise))
  const max = Math.max(...cells.map(cell => cell.noise))

  cells.forEach(cell => {
    const n = max > min ? (cell.noise - min) / (max - min) : 0.5
    cell.noise = Math.pow(n, 1 / c.contrast)
    cell.density = tone(cell.noise, { min: c.densityMin, max: c.densityMax })
  })


  // NOISE → PEN — the `colorShare` of fields with the highest pen noise go colour

  cells.forEach(cell => { cell.penNoise = cell.noiseSample(fbm2, c.toneOffset + 5000) })

  const colorCount = Math.round(c.colorShare * cells.length)
  ;[...cells]
    .sort((a, b) => b.penNoise - a.penNoise)
    .forEach((cell, i) => { cell.pen = i < colorCount ? 'pen-2' : 'pen-1' })


  // STIPPLE — one scatter over the whole lattice, sorted by x for fast lookup

  const points = poissonPoints(grid.latticeBounds(), { minDist: mm(c.dotSpacingMm) }, { rnd })
    .sort((a, b) => a.x - b.x)

  cells.forEach(cell => cell.stipple(points, rnd))


  // LAYERS — one top-level group per pen

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  const layers = {}

  pens.forEach(({ id }) => {
    const pen = group(id, svg.stage)
    pen.setAttribute('fill', 'none')
    pen.setAttribute('stroke-linecap', 'round')
    pen.setAttribute('stroke-linejoin', 'round')
    layers[id] = pen
  })


  // DRAWING

  cells.forEach(cell => cell.draw(svg, layers, style))

  if (c.showLattice) {
    const lines = group('lattice', layers['pen-1'])
    grid.latticeLines().forEach(pts => {
      lines.append(svg.path(new Path(pts).buildPolygon(false), 'none', style.colors['pen-1'], style.penW))
    })
  }

  if (c.showTrim) svg.drawTrimBox()
}
