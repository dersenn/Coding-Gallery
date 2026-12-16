import { Grid, GridCell, Path } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'

// ─── Water Lines 03 ──────────────────────────────────────────────────────────
// Monochrome / negative take on water-lines-02 (light pen on dark paper).
// Everything from 02 stays: pens with their own warped lattice (`penOffset`),
// bands with overlaps and gaps, depth contrast and band grow.
//
// What changes: a pen no longer draws every row. Each pen draws every
// `every`th row, starting at row `phase`. All pens are equal and interleaved
// (every 5), so overlaps add up instead of doubling: 1/5 per pen, all five =
// every row. Phases 0 / 2 / 4 / 1 / 3 keep the build-up roughly even.
// With penOffset the interleaved lines drift against each other, so overlaps
// show as wiggle / graduation instead of doubled lines.
//
// ROWS — a pen can claim more than its own row: `rows` = how many of the
// `every` row slots it takes, filled in order own phase, +1, −1, +2, −2.
// A band can ramp it, `rows: [atFrom, atTo]`, lerped by the cell's position
// in the band and rounded, so density grows or fades inside a band.
// Inner (lighter) pens win contested rows; each cell's row goes to one pen,
// so nothing doubles up. Ramps on the outer pens give layering: blue thickens
// where it's alone, then gets eaten row by row as the lighter pens come in.
//
// Negative logic is done in the BANDS distribution: more lines = lighter.
// Bands are nested — each pen's ranges sit inside the previous pen's — so a
// pen never stands alone on bare paper, and every tone is a contiguous area.
// The normalised noise is bell-shaped (most cells around .3–.6, tails rare),
// so the troughs sit on the bulge and the highlights in the tails.
// Band grow therefore flips meaning: growing widens overlaps → lighter.
//
// Preview: `negative` = dark paper, `mono` = all pens one colour (white on dark,
// black on white); with mono off, pens use their `color` (approximate Posca
// hex, screen only), overprint as screen (negative) or multiply.
// Units: viewBox is in mm (print target svg @ 25.4 dpi).



// PENS — one layer each, Posca PC-5M, build-up from darkest to lightest.
// `color`: approximate hex for the screen preview only (mono off).
// `every` / `phase`: draws rows where (row - phase) % every === 0.
// All pens share `every`; phases must differ. Order = priority: later pens
// (inner, lighter) win contested rows.

const PENS = [
  { id: 'blue',            color: '#1f5fb4', every: 5, phase: 0 }, // rows 0, 5, 10 …
  { id: 'aqua-green',      color: '#2fb5a6', every: 5, phase: 2 }, // rows 2, 7, 12 …
  { id: 'sky-blue',        color: '#8cd2ef', every: 5, phase: 4 }, // rows 4, 9, 14 …
  { id: 'sunshine-yellow', color: '#ffd76a', every: 5, phase: 1 }, // rows 1, 6, 11 …
  { id: 'white',           color: '#ffffff', every: 5, phase: 3 }, // rows 3, 8, 13 …
]

// BANDS — which pen goes where, [from, to) of the normalised noise (0 … 1).
// Nested: blue widest, white innermost (pops). The normalised noise is
// bell-shaped, so troughs sit on the bulge, highlights in the tails.
//   0 – .31    ramp up to full at 0        (blue alone .24 – .31)
//   .31 – .355 trough, not drawn
//   .355 – .575 glint: blue builds up from .355, hard edge at .40 for the rest,
//              fades to .50, blue alone again to .575
//   .575 – .68 trough, not drawn
//   .68 – 1    ramp up to full at 1        (blue alone .68 – .76)
// `rows` (optional, default 1): rows of `every` the pen claims, [atFrom, atTo].
// A pen in several bands takes the largest count.

const BANDS = [
  { from: 0.00, to: 0.27, pen: 'blue', rows: [4, 4] }, // full blue strength
  { from: 0.27, to: 0.31, pen: 'blue', rows: [4, 1] }, // short ramp at the trough edge
  { from: 0.355, to: 0.375, pen: 'blue', rows: [1, 3] },
  { from: 0.375, to: 0.54, pen: 'blue', rows: [3, 3] },
  { from: 0.54, to: 0.575, pen: 'blue', rows: [3, 1] },
  { from: 0.68, to: 0.72, pen: 'blue', rows: [1, 4] },
  { from: 0.72, to: 1.00, pen: 'blue', rows: [4, 4] },

  { from: 0.00, to: 0.24, pen: 'aqua-green', rows: [3, 1] },
  { from: 0.40, to: 0.50, pen: 'aqua-green', rows: [3, 1] },
  { from: 0.76, to: 1.00, pen: 'aqua-green', rows: [1, 3] },

  { from: 0.00, to: 0.19, pen: 'sky-blue', rows: [3, 1] },
  { from: 0.40, to: 0.48, pen: 'sky-blue', rows: [3, 1] },
  { from: 0.81, to: 1.00, pen: 'sky-blue', rows: [1, 3] },

  { from: 0.00, to: 0.08, pen: 'sunshine-yellow', rows: [3, 1] },
  { from: 0.40, to: 0.43, pen: 'sunshine-yellow', rows: [3, 1] },
  { from: 0.92, to: 1.00, pen: 'sunshine-yellow', rows: [1, 3] },

  { from: 0.00, to: 0.03, pen: 'white', rows: [5, 1] },
  { from: 0.40, to: 0.41, pen: 'white', rows: [4, 1] },
  { from: 0.97, to: 1.00, pen: 'white', rows: [1, 5] },
]

/**
 * Rank of row slot `slot` for a pen: 0 its own phase, then +1, −1, +2, −2 …
 * A pen claiming n rows takes the slots with rank < n.
 */
function slotRank(slot, pen) {
  const d = (((slot - pen.phase) % pen.every) + pen.every) % pen.every
  if (d === 0) return 0
  return d <= pen.every / 2 ? 2 * d - 1 : 2 * (pen.every - d)
}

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

  /** Rows claimed per pen this cell plots on: the largest over that pen's bands. */
  rowCounts() {
    const { lerp } = shortcuts(this.grid.utils)
    const counts = new Map()
    this.bands.forEach(band => {
      const [a, b] = band.rows ?? [1, 1]
      const t = Math.max(0, Math.min(1, (this.noise - band.from) / (band.to - band.from)))
      const n = Math.round(lerp(a, b, t))
      counts.set(band.pen, Math.max(counts.get(band.pen) ?? 0, n))
    })
    return counts
  }

  /** The one pen drawing this cell's row: innermost pen that claims the row's slot. */
  owner(pens) {
    const counts = this.rowCounts()
    return [...pens].reverse().find(pen =>
      counts.has(pen.id) && slotRank(this.row, pen) < counts.get(pen.id)
    )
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


  // LINES — per cell, the row goes to its owner pen, drawn on that pen's lattice

  grid.forEach(cell => {
    const pen = cell.owner(pens)
    if (pen) pen.segs.push(pen.grid.at(cell.row, cell.col).line())
  })


  // DRAWING — one group per pen, one path per continuous run

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = c.negative ? theme.black : theme.white
  const monoStroke = c.negative ? theme.white : theme.black

  const penW = mm(c.penMm)

  pens.forEach(({ id, color, segs }) => {
    const stroke = c.mono ? monoStroke : color
    const pen = group(id, svg.stage)
    pen.setAttribute('fill', 'none')
    pen.setAttribute('stroke', stroke)
    pen.setAttribute('stroke-width', penW)
    pen.setAttribute('stroke-linecap', 'round')
    pen.setAttribute('stroke-linejoin', 'round')
    if (c.overprint) pen.style.mixBlendMode = c.negative ? 'screen' : 'multiply' // preview only

    joinSegments(segs).forEach(pts => {
      pen.append(svg.path(new Path(pts).buildPolygon(false), 'none', stroke, penW))
    })
  })

  if (c.showTrim) svg.drawTrimBox()
}
