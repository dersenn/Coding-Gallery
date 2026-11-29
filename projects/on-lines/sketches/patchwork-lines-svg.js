import { Grid, GridCell, Path } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'

// ─── Patchwork Lines ─────────────────────────────────────────────────────────
// SVG / plotter port of patchwork/patchwork-1|2. Same grid and noise.
// Each terminal cell picks a line pattern from `bucket` (noise → pattern index)
// instead of a palette colour + weave. See the switch in MyCell.draw().
// Units: viewBox is in mm (print target svg @ 25.4 dpi).

const PATTERN_COUNT = 6

function squareDivisions(width, height, divisions) {
  if (width <= height) {
    const cellSize = width / divisions
    return { cols: divisions, rows: Math.max(1, Math.floor(height / cellSize)) }
  } else {
    const cellSize = height / divisions
    return { cols: Math.max(1, Math.floor(width / cellSize)), rows: divisions }
  }
}

/**
 * Join segments [a, b] whose end meets another's start into polylines.
 * All segments of one direction run the same way (left→right, top→bottom, …),
 * so a chain is just: follow end → start until nothing continues.
 */
function joinSegments(segs) {
  const key = (p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`
  const byStart = new Map(segs.map(seg => [key(seg[0]), seg]))
  const endKeys = new Set(segs.map(seg => key(seg[1])))

  const chains = []
  segs.forEach(seg => {
    if (endKeys.has(key(seg[0]))) return // continues another segment, not a chain start
    const pts = [seg[0], seg[1]]
    let next = byStart.get(key(seg[1]))
    while (next) {
      pts.push(next[1])
      next = byStart.get(key(next[1]))
    }
    chains.push(pts)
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
}

class MyCell extends GridCell {
  constructor(config) {
    super(config)
    this.noise = 0
    this.sampleSize = 0
    this.bucket = 0
  }

  // ── noise ──

  noiseSample(fbm2, ns) {
    const { x: cx, y: cy } = this.center()
    const rootCell = this.parent ?? this
    const delta = rootCell.index * ns.offset
    // align strip-phase offset with top-level split axis (rows → Y, cols → X)
    const offsetX = ns.portrait ? 0 : delta
    const offsetY = ns.portrait ? delta : 0

    this.sampleSize = this.width * ns.sampleMultiplier

    // snap to coarser sample grid
    const sx = this.sampleSize > 0 ? Math.floor((cx + offsetX) / this.sampleSize) * this.sampleSize : cx + offsetX
    const sy = this.sampleSize > 0 ? Math.floor((cy + offsetY) / this.sampleSize) * this.sampleSize : cy + offsetY

    return fbm2(sx, sy)
  }

  normalizeNoise(min, max, contrast) {
    const normalized = max > min ? (this.noise - min) / (max - min) : 0.5
    this.noise = Math.pow(normalized, 1 / contrast)
  }

  /** Same role as assignColor() in patchwork: noise → index. `order` allows shuffling. */
  assignPattern(order) {
    const i = Math.min(Math.floor(this.noise * order.length), order.length - 1)
    this.bucket = order[i]
  }

  // ── line patterns: each returns segments [a, b] ──

  /** left edge → right edge */
  horizontal(n) {
    const { divLength } = shortcuts(this.grid.utils)
    const left = divLength(this.tl(), this.bl(), n + 1)
    const right = divLength(this.tr(), this.br(), n + 1)
    return left.map((a, i) => [a, right[i]])
  }

  /** top edge → bottom edge */
  vertical(n) {
    const { divLength } = shortcuts(this.grid.utils)
    const top = divLength(this.tl(), this.tr(), n + 1)
    const bottom = divLength(this.bl(), this.br(), n + 1)
    return top.map((a, i) => [a, bottom[i]])
  }

  /**
   * Diagonals connect the same edge points the horizontals/verticals use
   * (n + 1 divisions per edge), so lines meet across neighbouring cells.
   * They run parallel to the cell's own diagonal — 45° only in square cells.
   */

  /** Edge points along a → corner → b, corner included. */
  edgePoints(a, corner, b, n) {
    const { divLength } = shortcuts(this.grid.utils)
    return [...divLength(a, corner, n + 1), corner, ...divLength(corner, b, n + 1)]
  }

  /** "/" — top/right edge → left/bottom edge */
  diagonal(n) {
    const starts = this.edgePoints(this.tl(), this.tr(), this.br(), n)
    const ends = this.edgePoints(this.tl(), this.bl(), this.br(), n)
    return starts.map((a, i) => [a, ends[i]])
  }

  /** "\" — top/left edge → right/bottom edge */
  antiDiagonal(n) {
    const starts = this.edgePoints(this.tr(), this.tl(), this.bl(), n)
    const ends = this.edgePoints(this.tr(), this.br(), this.bl(), n)
    return starts.map((a, i) => [a, ends[i]])
  }

  // ── lines: which segments this cell contributes, per direction ──

  lines() {
    const n = 1 // lines per cell — override per case as needed

    switch (this.bucket) {
      case 0:
        return { horizontal: this.horizontal(n) }
      case 1:
        return { vertical: this.vertical(n) }
      case 2:
        return { diagonal: this.diagonal(n) }
      case 3:
        return { antiDiagonal: this.antiDiagonal(n) }
      case 4:
        // cross: horizontal + vertical
        return { horizontal: this.horizontal(n), vertical: this.vertical(n) }
      case 5:
      default:
        // diagonal cross: diagonal + anti-diagonal
        return { diagonal: this.diagonal(n), antiDiagonal: this.antiDiagonal(n) }
    }
  }
}



export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  const { rndInt, shuffle, simplex2, noiseField } = shortcuts(utils)
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = {
    top: mm(12),
    right: mm(12),
    bottom: mm(18),
    left: mm(12),
  }

  // PENS — one per colour; each pen plots one or more line directions
  const pens = [
    { id: 'pen-1', color: theme.palette[0], directions: ['horizontal', 'diagonal'] },
    { id: 'pen-2', color: theme.palette[1], directions: ['vertical', 'antiDiagonal'] },
  ]

  const style = {
    colors: {}, // direction → pen colour, filled in LAYERS
    penW: mm(c.penMm),
  }

  const order = Array.from({ length: PATTERN_COUNT }, (_, i) => i)
  const patternOrder = c.shufflePatterns ? shuffle(order) : order


  // GRID

  const width = trimWidth - border.left - border.right
  const height = trimHeight - border.top - border.bottom
  const portrait = height > width
  const splits = rndInt(2, 2)

  const grid = new MyGrid({
    cols: portrait ? 1 : splits,
    rows: portrait ? splits : 1,
    width,
    height,
    x: border.left,
    y: border.top,
    utils,
  })

  const terminals = grid.subdivide({
    maxLevel: 1,
    rule: (cell, level) => {
      if (level === 0) return squareDivisions(cell.width, cell.height, c.divisions)
      return false
    }
  })


  // NOISE → PATTERN

  const fbm2 = noiseField(simplex2, {
    frequency: c.scale,
    frequencyX: c.stretchX,
    frequencyY: c.stretchY,
    octaves: c.octaves,
    lacunarity: c.lacunarity,
    persistence: c.persistence,
  })

  const noiseSettings = {
    sampleMultiplier: c.sampleMultiplier,
    offset: c.offset,
    portrait,
  }

  terminals.forEach(cell => { cell.noise = cell.noiseSample(fbm2, noiseSettings) })

  const min = Math.min(...terminals.map(cell => cell.noise))
  const max = Math.max(...terminals.map(cell => cell.noise))

  terminals.forEach(cell => {
    cell.normalizeNoise(min, max, c.contrast)
    cell.assignPattern(patternOrder)
  })


  // LAYERS — one top-level group per pen, sub-group per line direction

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  const layers = {}

  pens.forEach(({ id, color, directions }) => {
    const pen = group(id, svg.stage)
    pen.setAttribute('fill', 'none')
    pen.setAttribute('stroke', color)
    pen.setAttribute('stroke-linecap', 'round')
    pen.setAttribute('stroke-linejoin', 'round')

    directions.forEach(direction => {
      layers[direction] = group(direction, pen)
      style.colors[direction] = color
    })
  })


  // LINES — collect every cell's segments per direction, then join across cells

  const segments = { horizontal: [], vertical: [], diagonal: [], antiDiagonal: [] }

  terminals.forEach(cell => {
    const lines = cell.lines()
    Object.keys(lines).forEach(direction => segments[direction].push(...lines[direction]))
  })


  // DRAWING — one path per continuous line

  Object.entries(segments).forEach(([direction, segs]) => {
    joinSegments(segs).forEach(pts => {
      const d = new Path(pts).buildPolygon(false)
      layers[direction].append(svg.path(d, 'none', style.colors[direction], style.penW))
    })
  })

  if (c.showTrim) svg.drawTrimBox()
}
