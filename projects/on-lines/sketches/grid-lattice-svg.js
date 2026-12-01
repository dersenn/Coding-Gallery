import { Grid, GridCell, Path } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'

// ─── Grid & Lattice ──────────────────────────────────────────────────────────
// SVG / plotter port of grid-almighty/grid-lattice-1. Same warped lattice (fbm
// displacement, mean-centred, optional edge pinning), strokes only.
// Lines: cell midlines (`mid`, ct → cb) or the lattice edges (`rows`, `cols`,
// `grid`), joined across cells into one path per line so the plotter doesn't
// lift per cell.
// Noise gate: the canvas version varied stroke width by noise; a pen can't, so
// cells whose noise < gate drop their segments instead, breaking the line.
// Occlusion: the canvas version filled every cell, so where the warp folds the
// lattice over itself, later cells covered earlier lines. Here the same is done
// geometrically, see MyGrid.occlude(). Stacking order (`depth`): by rows (like
// the canvas) or by columns — see DEPTH in draw() for why it matters.
// Units: viewBox is in mm (print target svg @ 25.4 dpi).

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
 * Unlike the copies in patchwork-lines-svg / lattice-moire-svg, this one
 * tolerates several segments starting at the same point and closed loops:
 * occlusion cuts lines at quad edges, and in dense folds different lines can
 * be cut at the same point. See `join-segments` in UTILITY_GAP_BACKLOG.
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

// ── occlusion geometry ──
// No segment / polygon helpers in utils yet — see `path-hit-testing` in
// UTILITY_GAP_BACKLOG.

function distToSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
}

/**
 * Point strictly inside polygon (even-odd, so folded "bow-tie" quads work too).
 * Points within `eps` of an edge count as outside: lines lying on a shared
 * cell edge mustn't be erased by the neighbour.
 */
function insidePolygon(p, poly, eps) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if (distToSegment(p, a, b) < eps) return false
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** Parameter t (0–1, exclusive) where a→b crosses c→d, or null. */
function crossing(a, b, c, d) {
  const rx = b.x - a.x, ry = b.y - a.y
  const sx = d.x - c.x, sy = d.y - c.y
  const den = rx * sy - ry * sx
  if (den === 0) return null // parallel / collinear
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den
  return t > 0 && t < 1 && u >= 0 && u <= 1 ? t : null
}

/** The parts of segment [a, b] outside `poly`, as segments in the same direction. */
function clipOutside([a, b], poly, vLerp, eps) {
  const ts = [0, 1]
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const t = crossing(a, b, poly[j], poly[i])
    if (t !== null) ts.push(t)
  }
  ts.sort((x, y) => x - y)

  const at = (t) => (t === 0 ? a : t === 1 ? b : vLerp(a, b, t))
  const pieces = []
  let start = null
  for (let i = 0; i < ts.length - 1; i++) {
    const outside = !insidePolygon(at((ts[i] + ts[i + 1]) / 2), poly, eps)
    if (outside && start === null) start = ts[i]
    if (!outside && start !== null) {
      pieces.push([at(start), at(ts[i])])
      start = null
    }
  }
  if (start !== null) pieces.push([at(start), b])
  return pieces.filter(([p, q]) => Math.hypot(q.x - p.x, q.y - p.y) > eps)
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

  /**
   * Hidden-line pass, painter's order over `cells` (bottom → top):
   * each cell's quad erases what earlier cells drew inside it, then the cell
   * adds its own lines. Gated cells still cover — they're paper, not holes.
   * Lines carry an `id` (lattice edge / cell midline): a shared edge is drawn
   * by both neighbours, and only the copy of the upper one is kept.
   * Lines are bucketed by the unwarped cell size so a quad only tests lines
   * near it.
   */
  occlude(cells, linesOf) {
    const { vLerp } = shortcuts(this.utils)
    const eps = 1e-6
    const bucketW = this.at(0, 0).width
    const bucketH = this.at(0, 0).height

    const bucketKeys = (pts) => {
      const xs = pts.map(p => p.x), ys = pts.map(p => p.y)
      const keys = []
      for (let i = Math.floor(Math.min(...xs) / bucketW); i <= Math.floor(Math.max(...xs) / bucketW); i++) {
        for (let j = Math.floor(Math.min(...ys) / bucketH); j <= Math.floor(Math.max(...ys) / bucketH); j++) {
          keys.push(`${i},${j}`)
        }
      }
      return keys
    }

    const drawn = [] // { id, dir, seg, hidden }
    const buckets = new Map()
    const byId = new Map() // id → lines, incl. clipped pieces
    const place = (line) => {
      drawn.push(line)
      bucketKeys(line.seg).forEach(k => {
        if (!buckets.has(k)) buckets.set(k, [])
        buckets.get(k).push(line)
      })
      if (!byId.has(line.id)) byId.set(line.id, [])
      byId.get(line.id).push(line)
    }
    const add = (line) => {
      byId.get(line.id)?.forEach(old => { old.hidden = true }) // same edge, drawn lower down
      byId.delete(line.id)
      place(line)
    }

    cells.forEach(cell => {
      const near = new Set()
      bucketKeys(cell.corners).forEach(k => buckets.get(k)?.forEach(line => near.add(line)))

      near.forEach(line => {
        if (line.hidden) return
        const pieces = clipOutside(line.seg, cell.corners, vLerp, eps)
        const untouched = pieces.length === 1 && pieces[0][0] === line.seg[0] && pieces[0][1] === line.seg[1]
        if (untouched) return
        line.hidden = true
        pieces.forEach(seg => place({ id: line.id, dir: line.dir, seg }))
      })

      linesOf(cell).forEach(add)
    })

    return drawn.filter(line => !line.hidden)
  }
}

class MyCell extends GridCell {
  constructor(config) {
    super(config)
    this.corners = []
    this.noise = 0
  }

  // ── geometry (warped) ──

  warpedCenter() {
    const { v } = shortcuts(this.grid.utils)
    const [tl, tr, br, bl] = this.corners
    return v((tl.x + tr.x + br.x + bl.x) / 4, (tl.y + tr.y + br.y + bl.y) / 4)
  }

  // ── noise ──

  noiseSample(fbm2) {
    const { x, y } = this.warpedCenter()
    return fbm2(x, y)
  }

  // ── lines: { id, dir, seg: [a, b] } this cell contributes ──
  // `dir` keeps horizontals and verticals apart for joining; `id` names the
  // lattice edge, so neighbours drawing the same edge can be matched.

  lines(mode, fullOutline) {
    const { vMid } = shortcuts(this.grid.utils)
    const [tl, tr, br, bl] = this.corners
    const { row: r, col: c } = this
    const edge = this.edgeFlags()

    // edge modes: a cell owns its top / left edge, the last row / col also
    // bottom / right. With `fullOutline` (occlusion) every cell draws all four.
    const top = { id: `h${r},${c}`, dir: 'h', seg: [tl, tr] }
    const bottom = { id: `h${r + 1},${c}`, dir: 'h', seg: [bl, br] }
    const left = { id: `v${r},${c}`, dir: 'v', seg: [tl, bl] }
    const right = { id: `v${r},${c + 1}`, dir: 'v', seg: [tr, br] }
    const rowEdges = fullOutline || edge.bottom ? [top, bottom] : [top]
    const colEdges = fullOutline || edge.right ? [left, right] : [left]

    switch (mode) {
      case 'rows':
        return rowEdges
      case 'cols':
        return colEdges
      case 'grid':
        return [...rowEdges, ...colEdges]
      case 'mid':
      default:
        // ct → cb; cb of this cell === ct of the cell below
        return [{ id: `m${r},${c}`, dir: 'v', seg: [vMid(tl, tr), vMid(bl, br)] }]
    }
  }
}



export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  const { simplex2, noiseField } = shortcuts(utils)
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = svg.print.margin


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


  // WARPING LATTICE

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
  grid.forEach(cell => { cell.noise = cell.noiseSample(fbm2) })


  // DEPTH — stacking order for occlusion, bottom → top
  // Stack along the folds, not across them: across, the two layers of a fold sit
  // ~1 row apart and their order flips row by row → dashed lines at the crease.
  // Warp noise stretched in y (scaleX > scaleY) folds columns over each other,
  // stretched in x folds rows; `auto` picks from that.

  const byCols = c.depth === 'cols' || (c.depth === 'auto' && c.warpScaleX >= c.warpScaleY)
  const cells = grid.map(cell => cell)
  if (byCols) cells.sort((a, b) => a.col - b.col || a.row - b.row)


  // LINES — gated cell segments, optionally occluded, joined per direction

  const linesOf = (cell) => (cell.noise >= c.noiseGate ? cell.lines(c.lineMode, c.occlude) : [])
  const lines = c.occlude ? grid.occlude(cells, linesOf) : grid.map(linesOf).flat()

  const chains = ['h', 'v'].flatMap(dir =>
    joinSegments(lines.filter(line => line.dir === dir).map(line => line.seg))
  )


  // DRAWING — one group per pen, one path per continuous line

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  const stroke = theme.black
  const penW = mm(c.penMm)

  const pen = group('pen-1', svg.stage)
  pen.setAttribute('fill', 'none')
  pen.setAttribute('stroke', stroke)
  pen.setAttribute('stroke-width', penW)
  pen.setAttribute('stroke-linecap', 'round')
  pen.setAttribute('stroke-linejoin', 'round')

  chains.forEach(pts => {
    const d = new Path(pts).buildPolygon(false)
    pen.append(svg.path(d, 'none', stroke, penW))
  })

  if (c.showTrim) svg.drawTrimBox()
}
