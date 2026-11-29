import { Grid, GridCell, Path } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'

// ─── Lattice Moiré ───────────────────────────────────────────────────────────
// Two independent warped lattices on one sheet, one pen each, to overlap and
// play with moiré. Each lattice draws only horizontal or only vertical lines,
// through its cell midpoints (cl → cr, ct → cb), joined across cells into one
// path per line so the plotter doesn't lift per cell.
// Noise gate: cells whose noise < gate drop their segment, breaking the line.
// Grid settings (direction, cols, rows, pen) are shared; warp, noise gate and
// pinning are per lattice, prefixed `a…` / `b…` (see latticeSettings()).
// Units: viewBox is in mm (print target svg @ 25.4 dpi).

/** Read one lattice's own controls by prefix ('a' | 'b'). */
function latticeSettings(c, p) {
  return {
    show: c[`${p}Show`],
    noiseGate: c[`${p}NoiseGate`],
    warpAmpMm: c[`${p}WarpAmpMm`],
    warpScale: c[`${p}WarpScale`],
    warpScaleX: c[`${p}WarpScaleX`],
    warpScaleY: c[`${p}WarpScaleY`],
    octaves: c[`${p}Octaves`],
    lacunarity: c[`${p}Lacunarity`],
    persistence: c[`${p}Persistence`],
    offset: c[`${p}Offset`],
    pinEdges: c[`${p}PinEdges`],
    pinFalloff: c[`${p}PinFalloff`],
  }
}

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
 * Same as patchwork-lines-svg — candidate for UTILITY_GAP_BACKLOG.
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
  }

  // ── geometry (warped) ──

  warpedCenter() {
    const { v } = shortcuts(this.grid.utils)
    const [tl, tr, br, bl] = this.corners
    return v((tl.x + tr.x + br.x + bl.x) / 4, (tl.y + tr.y + br.y + bl.y) / 4)
  }

  // ── noise ──

  noiseSample(fbm2, offset) {
    const { x, y } = this.warpedCenter()
    return fbm2(x + offset, y + offset)
  }

  // ── lines: segments [a, b] this cell contributes ──

  lines(direction) {
    const { vMid } = shortcuts(this.grid.utils)
    const [tl, tr, br, bl] = this.corners

    switch (direction) {
      case 'vertical':
        // ct → cb; cb of this cell === ct of the cell below
        return [[vMid(tl, tr), vMid(bl, br)]]
      case 'horizontal':
      default:
        // cl → cr; cr of this cell === cl of the cell to the right
        return [[vMid(tl, bl), vMid(tr, br)]]
    }
  }
}



export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  const { simplex2, noiseField } = shortcuts(utils)
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = {
    top: mm(12),
    right: mm(12),
    bottom: mm(18),
    left: mm(12),
  }

  // PENS — one per lattice
  const lattices = [
    { id: 'pen-1', color: theme.palette[0], ...latticeSettings(c, 'a') },
    { id: 'pen-2', color: theme.palette[1], ...latticeSettings(c, 'b') },
  ].filter(l => l.show)


  // GRIDS + WARPING LATTICES

  lattices.forEach(l => {
    l.grid = new MyGrid({
      cols: c.cols,
      rows: c.rows,
      width: trimWidth - border.left - border.right,
      height: trimHeight - border.top - border.bottom,
      x: border.left,
      y: border.top,
      utils,
    })

    const fbm2 = noiseField(simplex2, {
      frequency: l.warpScale,
      frequencyX: l.warpScaleX,
      frequencyY: l.warpScaleY,
      octaves: l.octaves,
      lacunarity: l.lacunarity,
      persistence: l.persistence,
    })

    l.grid.buildLattice()
    l.grid.warpLattice({
      fbm2,
      warpAmp: mm(l.warpAmpMm),
      offset: l.offset,
      pinEdges: l.pinEdges,
      pinFalloff: l.pinFalloff,
    })
    l.grid.assignCellGeometry()
    l.grid.forEach(cell => { cell.noise = cell.noiseSample(fbm2, l.offset) })
  })


  // LINES — gated cell segments, joined across cells

  lattices.forEach(l => {
    const segs = []
    l.grid.forEach(cell => {
      if (cell.noise >= l.noiseGate) segs.push(...cell.lines(c.direction))
    })
    l.chains = joinSegments(segs)
  })


  // DRAWING — one group per pen, one path per continuous line

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  const penW = mm(c.penMm)

  lattices.forEach(l => {
    const pen = group(l.id, svg.stage)
    pen.setAttribute('fill', 'none')
    pen.setAttribute('stroke', l.color)
    pen.setAttribute('stroke-width', penW)
    pen.setAttribute('stroke-linecap', 'round')
    pen.setAttribute('stroke-linejoin', 'round')

    l.chains.forEach(pts => {
      const d = new Path(pts).buildPolygon(false)
      pen.append(svg.path(d, 'none', l.color, penW))
    })
  })

  if (c.showTrim) svg.drawTrimBox()
}
