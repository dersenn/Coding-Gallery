import { Grid, GridCell, Path } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'

// ─── Fabric 01 ───────────────────────────────────────────────────────────────
// A piece of woven fabric, cut loose on all sides and coming apart: threads
// bunch up or pull apart, but never cross each other.
// One warp (vertical) per grid column, one weft (horizontal) per row, each a
// single continuous spline through its crossings. No over/under yet.
//
// Spacing, not warping: the grid is the relaxed reference. Each cell gets a
// slot along its row (width, from noise X) and along its column (height, from
// noise Y); the crossing sits at the centre of the cell's two slots.
// - Noise is normalised per sheet, then bucketed into tight / normal / loose /
//   stretched: threads switch state over a crossing or two instead of drifting.
//   Stretched is a rarer, much wider loose — the sheet scale then squeezes the
//   rest harder.
// - Edges are free: a row is as long as its slots add up to (blended towards
//   the mean length by `freeEdges`), centred on the sheet, so the outline goes
//   ragged. One scale for the whole sheet fits the longest row / column into
//   the margins.
// - Each field is stretched along its threads: weft bands run across the
//   sheet, warp bands down it.
// Slots have a floor (pen width + clearance), so neighbouring threads keep
// apart at every crossing.
// Units: viewBox is in mm (print target svg @ 25.4 dpi).

/** Min–max normalise values to 0–1. */
function normalise(values) {
  const min = Math.min(...values), max = Math.max(...values)
  return values.map(n => (max > min ? (n - min) / (max - min) : 0.5))
}

/**
 * Rescale each line's weights so its length is lerp(mean, own, amount):
 * 0 = all lines the same length (pinned edges), 1 = fully free.
 */
function freeLengths(lines, amount) {
  const lengths = lines.map(ws => ws.reduce((acc, w) => acc + w, 0))
  const mean = lengths.reduce((acc, l) => acc + l, 0) / lengths.length
  return lines.map((ws, i) => {
    const k = (mean + (lengths[i] - mean) * amount) / lengths[i]
    return ws.map(w => w * k)
  })
}

/**
 * Sheet scale s so that the longest line, with every slot max(w · s, minGap),
 * fits `avail`. Monotonic in s → bisection.
 */
function fitScale(lines, avail, minGap) {
  const longest = (s) => Math.max(...lines.map(ws => ws.reduce((acc, w) => acc + Math.max(w * s, minGap), 0)))
  let lo = 0
  let hi = avail / Math.max(...lines.map(ws => ws.reduce((acc, w) => acc + w, 0)))
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (longest(mid) <= avail) lo = mid
    else hi = mid
  }
  return lo
}

/** Slot sizes laid end to end, centred on `centre`: { start, end, mids }. */
function layoutSlots(sizes, centre) {
  const length = sizes.reduce((acc, s) => acc + s, 0)
  const start = centre - length / 2
  let pos = start
  const mids = sizes.map(s => {
    pos += s
    return pos - s / 2
  })
  return { start, end: start + length, mids }
}

// No svg group helper in utils/svg.ts yet — see `svg-group-helper` in UTILITY_GAP_BACKLOG.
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

  rowCells(r) {
    return Array.from({ length: this.cols }, (_, c) => this.at(r, c))
  }

  colCells(c) {
    return Array.from({ length: this.rows }, (_, r) => this.at(r, c))
  }

  /** Sample both fields at the cell centres, normalised per sheet. */
  sampleNoise(fieldX, fieldY) {
    const cells = this.map(cell => cell)
    const xs = normalise(cells.map(cell => fieldX(cell.center().x, cell.center().y)))
    const ys = normalise(cells.map(cell => fieldY(cell.center().x, cell.center().y)))
    cells.forEach((cell, i) => {
      cell.noiseX = xs[i]
      cell.noiseY = ys[i]
    })
  }

  /** Slot sizes → crossings and thread extents. Rows / columns centred, one sheet scale. */
  spreadThreads({ buckets, freeEdges, minGap }) {
    const rows = Array.from({ length: this.rows }, (_, r) => this.rowCells(r))
    const cols = Array.from({ length: this.cols }, (_, c) => this.colCells(c))
    const rowWeights = freeLengths(rows.map(cells => cells.map(cell => cell.width * cell.slotWeight(cell.noiseX, buckets))), freeEdges)
    const colWeights = freeLengths(cols.map(cells => cells.map(cell => cell.height * cell.slotWeight(cell.noiseY, buckets))), freeEdges)

    const sx = fitScale(rowWeights, this.width, minGap)
    const sy = fitScale(colWeights, this.height, minGap)
    const centre = { x: this.x + this.width / 2, y: this.y + this.height / 2 }

    this.rowExtents = rows.map((cells, r) => {
      const { start, end, mids } = layoutSlots(rowWeights[r].map(w => Math.max(w * sx, minGap)), centre.x)
      cells.forEach((cell, i) => { cell.crossX = mids[i] })
      return { start, end }
    })
    this.colExtents = cols.map((cells, c) => {
      const { start, end, mids } = layoutSlots(colWeights[c].map(w => Math.max(w * sy, minGap)), centre.y)
      cells.forEach((cell, i) => { cell.crossY = mids[i] })
      return { start, end }
    })
  }

  /** Thread points, end to end through the crossings. */
  threads() {
    const { v } = shortcuts(this.utils)

    const wefts = this.rowExtents.map(({ start, end }, r) => {
      const pts = this.rowCells(r).map(cell => cell.crossing())
      return [v(start, pts[0].y), ...pts, v(end, pts.at(-1).y)]
    })
    const warps = this.colExtents.map(({ start, end }, c) => {
      const pts = this.colCells(c).map(cell => cell.crossing())
      return [v(pts[0].x, start), ...pts, v(pts.at(-1).x, end)]
    })

    return { wefts, warps }
  }
}

class MyCell extends GridCell {
  constructor(config) {
    super(config)
    this.noiseX = 0
    this.noiseY = 0
    this.crossX = 0
    this.crossY = 0
  }

  /** Relative slot size from a normalised noise value: tight / normal / loose / stretched. */
  slotWeight(n, { tightBelow, looseAbove, stretchAbove, tight, loose, stretch }) {
    const state = n < tightBelow ? 'tight' : n > stretchAbove ? 'stretched' : n > looseAbove ? 'loose' : 'normal'
    switch (state) {
      case 'tight':
        return tight
      case 'loose':
        return loose
      case 'stretched':
        return stretch
      case 'normal':
      default:
        return 1
    }
  }

  crossing() {
    const { v } = shortcuts(this.grid.utils)
    return v(this.crossX, this.crossY)
  }
}



export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  const { simplex2, noiseField } = shortcuts(utils)
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = svg.print.margin
  const penW = mm(c.penMm)


  // GRID

  const grid = new MyGrid({
    cols: c.cols,
    rows: c.rows,
    width: trimWidth - border.left - border.right,
    height: trimHeight - border.top - border.bottom,
    x: border.left,
    y: border.top,
    utils,
  })


  // NOISE — X spaces the warps (bands down the sheet), Y the wefts (bands across)

  const field = (scale, frequencyX, frequencyY) => noiseField(simplex2, {
    frequency: scale,
    frequencyX,
    frequencyY,
    octaves: c.octaves,
    lacunarity: c.lacunarity,
    persistence: c.persistence,
  })
  const fieldX = field(c.scaleX, 1, 1 / c.bandsX)
  const fieldYRaw = field(c.scaleY, 1 / c.bandsY, 1)
  const fieldY = (x, y) => fieldYRaw(x + 500, y - 500) // offset: same scale ≠ same field

  grid.sampleNoise(fieldX, fieldY)


  // SPACING

  grid.spreadThreads({
    buckets: {
      tightBelow: c.tightBelow,
      looseAbove: c.looseAbove,
      stretchAbove: c.stretchAbove,
      tight: c.tightSize,
      loose: c.looseSize,
      stretch: c.stretchSize,
    },
    freeEdges: c.freeEdges,
    minGap: penW + mm(c.clearanceMm),
  })
  const { wefts, warps } = grid.threads()


  // DRAWING — one group per pen (warp / weft, so they can be plotted
  // differently), one path per thread

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  const stroke = theme.black

  const pens = [['weft', wefts], ['warp', warps]]
  pens.forEach(([id, threads]) => {
    const pen = group(id, svg.stage)
    pen.setAttribute('fill', 'none')
    pen.setAttribute('stroke', stroke)
    pen.setAttribute('stroke-width', penW)
    pen.setAttribute('stroke-linecap', 'round')
    pen.setAttribute('stroke-linejoin', 'round')

    threads.forEach(pts => {
      pen.append(svg.path(new Path(pts).buildSpline(c.tension), 'none', stroke, penW))
    })
  })

  if (c.showTrim) svg.drawTrimBox()
}
