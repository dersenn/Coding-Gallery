import { Grid, GridCell, Path } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'

// ─── Water Lines 02 ──────────────────────────────────────────────────────────
// Copy of water-lines-svg as the starting point for further exploration.
//
// DEPTH — near/far tone shift over y. Each cell gets a depth t (0 top/far,
// 1 bottom/near, shaped by `depthCurve`), which drives two things:
//   contrast   lerp(contrastTop, contrastBottom, t) — the noise curve per cell
//   band grow  lerp(growTop, growBottom, t) — every band's range widened (+) or
//              narrowed (−) by that much on both ends, in noise units. Growing
//              closes gaps and widens overlaps → more ink, darker; shrinking
//              opens paper → lighter.
// `invertContrast` / `invertGrow` swap top and bottom values.
// Defaults (1 / 1, 0 / 0) give the same result as water-lines-svg.
//
// Variant of grid-lattice-svg after the canvas grid-lattice-1, where the cell
// fill hue followed the noise. Here: horizontal midlines (cl → cr), the noise
// picks the pen(s) each cell's segment goes to, via BANDS. Warp amp is meant to
// stay low; warp and colour come from the same noise field, so the lines
// wiggle with the colour streaks.
// Each pen gets its own lattice, warped at a noise offset (`penOffset`), so the
// pens drift slightly apart; bands always come from the first pen's lattice.
// Segments are joined per pen, so a pen draws one path per continuous run.
// `overprint` previews overlaps as multiply (CSS blend on the pen groups).
// Units: viewBox is in mm (print target svg @ 25.4 dpi).



// PENS — one layer each. `color` indexes theme.palette (screen preview only,
// on paper the pen decides). Add / remove pens here, then point BANDS at them.

const PENS = [
  { id: 'pen-1', color: 4 }, // light blue
  { id: 'pen-2', color: 3 }, // orange
  { id: 'pen-3', color: 1 }, // green
  { id: 'pen-4', color: 1 }, // green
]

// BANDS — which pen goes where. Same technique as patchwork-textures-svg.
//
// Each band claims a range [from, to) of the cell's normalised noise (0 … 1).
//   bands in sequence   → classic buckets
//   overlapping ranges  → both pens, layered, in the overlap
//   gaps                → blank paper
// The top of the range is left blank: the highlights (the yellow spots in the
// canvas version).

const BANDS = [
  { from: 0.03, to: 0.12, pen: 'pen-3' },
  { from: 0.09, to: 0.36, pen: 'pen-1' },
  { from: 0.33, to: 0.42, pen: 'pen-2' },
  { from: 0.51, to: 0.69, pen: 'pen-3' },
  { from: 0.60, to: 0.78, pen: 'pen-1' },
  { from: 0.75, to: 0.87, pen: 'pen-2' },
]

/** [from, to) widened by `grow` on both ends, except a band ending at 1 also takes 1. */
const inBand = (n, band, grow = 0) => n >= band.from - grow && (n < band.to + grow || band.to >= 1)

/** Edge pinning weight for lattice index i of n — cubic ease-out over `falloff`. */
function pinWeight(i, n, falloff) {
  const d = Math.min(i, n - i)
  if (falloff <= 0) return d === 0 ? 0 : 1
  const t = Math.max(0, Math.min(1, d / falloff))
  return 1 - (1 - t) ** 3
}

/**
 * Join segments [a, b] whose end meets another's start into polylines.
 * All segments of one direction run the same way (left→right / top→bottom),
 * so a chain is just: follow end → start until nothing continues.
 * Hardened version from grid-lattice-svg (shared start points, loops).
 * See `join-segments` in UTILITY_GAP_BACKLOG.
 */
function joinSegments(segs) {
  const key = (p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`
  const byStart = new Map()
  segs.forEach(seg => {
    const k = key(seg[0])
    if (!byStart.has(k)) byStart.set(k, [])
    byStart.get(k).push(seg)
  })
  const endKeys = new Set(segs.map(seg => key(seg[1])))

  const used = new Set()
  const nextFrom = (p) => byStart.get(key(p))?.find(seg => !used.has(seg))
  const chainFrom = (seg) => {
    const pts = [seg[0]]
    for (let next = seg; next; next = nextFrom(next[1])) {
      used.add(next)
      pts.push(next[1])
    }
    return pts
  }

  const chains = []
  segs.forEach(seg => {
    if (!used.has(seg) && !endKeys.has(key(seg[0]))) chains.push(chainFrom(seg))
  })
  segs.forEach(seg => {
    if (!used.has(seg)) chains.push(chainFrom(seg)) // leftovers: loops, shared starts
  })
  return chains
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
  warpLattice({ fbm2, warpAmp, offset, pinEdges, pinFalloff }) {
    let sumDx = 0, sumDy = 0
    const offsets = this.lattice.map(row => row.map(p => {
      const dx = fbm2(p.x + offset, p.y + offset + 100)
      const dy = fbm2(p.x + offset - 100, p.y + offset)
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
}

class MyCell extends GridCell {
  constructor(config) {
    super(config)
    this.corners = []
    this.noise = 0
    this.bands = [] // every band this cell's noise falls into
  }

  // ── geometry (warped) ──

  warpedCenter() {
    const { v } = shortcuts(this.grid.utils)
    const [tl, tr, br, bl] = this.corners
    return v((tl.x + tr.x + br.x + bl.x) / 4, (tl.y + tr.y + br.y + bl.y) / 4)
  }

  // ── noise → bands ──

  noiseSample(fbm2) {
    const { x, y } = this.warpedCenter()
    return fbm2(x, y)
  }

  normalizeNoise(min, max, contrast) {
    const normalized = max > min ? (this.noise - min) / (max - min) : 0.5
    this.noise = Math.pow(normalized, 1 / contrast)
  }

  /** Depth t: 0 at the top row (far), 1 at the bottom row (near). */
  depth(curve) {
    return Math.pow(this.row / Math.max(1, this.grid.rows - 1), curve)
  }

  assignBands(bands, grow) {
    this.bands = bands.filter(band => inBand(this.noise, band, grow))
  }

  /** Pens this cell plots on (two overlapping bands on one pen → once). */
  pens() {
    return [...new Set(this.bands.map(band => band.pen))]
  }

  // ── line: cl → cr; cr of this cell === cl of the cell to the right ──

  line() {
    const { vMid } = shortcuts(this.grid.utils)
    const [tl, tr, br, bl] = this.corners
    return [vMid(tl, bl), vMid(tr, br)]
  }
}



export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  const { simplex2, noiseField, lerp } = shortcuts(utils)
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = svg.print.margin


  // NOISE FIELD — colour and warp

  const fbm2 = noiseField(simplex2, {
    frequency: c.scale,
    frequencyX: c.stretchX,
    frequencyY: c.stretchY,
    octaves: c.octaves,
    lacunarity: c.lacunarity,
    persistence: c.persistence,
  })


  // GRIDS + WARPING LATTICES — one per pen, pen i warped at offset i × penOffset

  const pens = PENS.map((pen, i) => ({ ...pen, offset: i * c.penOffset, segs: [] }))

  pens.forEach(pen => {
    pen.grid = new MyGrid({
      cols: c.cols,
      rows: c.rows,
      width: trimWidth - border.left - border.right,
      height: trimHeight - border.top - border.bottom,
      x: border.left,
      y: border.top,
      utils,
    })
    pen.grid.buildLattice()
    pen.grid.warpLattice({
      fbm2,
      warpAmp: mm(c.warpAmpMm),
      offset: pen.offset,
      pinEdges: c.pinEdges,
      pinFalloff: c.pinFalloff,
    })
    pen.grid.assignCellGeometry()
  })


  // NOISE → DEPTH → BANDS — on the first pen's grid (offset 0), so the colour
  // map doesn't move with penOffset

  const grid = pens[0].grid

  grid.forEach(cell => { cell.noise = cell.noiseSample(fbm2) })

  const noises = grid.map(cell => cell.noise)
  const min = Math.min(...noises)
  const max = Math.max(...noises)

  grid.forEach(cell => {
    const t = cell.depth(c.depthCurve)
    const contrast = c.invertContrast
      ? lerp(c.contrastBottom, c.contrastTop, t)
      : lerp(c.contrastTop, c.contrastBottom, t)
    const grow = c.invertGrow
      ? lerp(c.growBottom, c.growTop, t)
      : lerp(c.growTop, c.growBottom, t)
    cell.normalizeNoise(min, max, contrast)
    cell.assignBands(BANDS, grow)
  })


  // LINES — per pen: its own lattice's segments where the cell is in its bands

  grid.forEach(cell => cell.pens().forEach(id => {
    const pen = pens.find(p => p.id === id)
    pen.segs.push(pen.grid.at(cell.row, cell.col).line())
  }))


  // DRAWING — one group per pen, one path per continuous run

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  const penW = mm(c.penMm)

  pens.forEach(({ id, color, segs }) => {
    const stroke = theme.palette[color]
    const pen = group(id, svg.stage)
    pen.setAttribute('fill', 'none')
    pen.setAttribute('stroke', stroke)
    pen.setAttribute('stroke-width', penW)
    pen.setAttribute('stroke-linecap', 'round')
    pen.setAttribute('stroke-linejoin', 'round')
    if (c.overprint) pen.style.mixBlendMode = 'multiply' // preview only, plotters ignore it

    joinSegments(segs).forEach(pts => {
      pen.append(svg.path(new Path(pts).buildPolygon(false), 'none', stroke, penW))
    })
  })

  if (c.showTrim) svg.drawTrimBox()
}
