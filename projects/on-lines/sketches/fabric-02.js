import { Grid, GridCell, Path } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'

// ─── Fabric 02 ───────────────────────────────────────────────────────────────
// A piece of woven fabric coming apart, as a net of threads that is relaxed
// into shape — instead of Fabric 01's spacing per row / column.
//
// The net: one grid cell per thread node. Core cells are crossings, shared by
// a warp (vertical) and a weft (horizontal) — move one, the other comes along.
// Cells in the fringe (outer `fringe` rows / cols) belong to one thread only:
// its loose end. Each thread keeps a random number of them at each end (at
// least one, so no thread stops flush at its last crossing), so the edges
// fray. Fringe corners have no thread.
//
// Shaping, per step (position-based relaxation, no velocities):
// 1. every node is pulled a bit towards its target: rest position + a
//    displacement that runs downhill on two noise fields (X moves warps
//    sideways, Y moves wefts up / down). Where the flow converges threads pile
//    up into bundles, where it diverges they open up.
// 2. then the constraints are projected a few times:
//    - rope: a thread segment can go slack (bunch) but not stretch past
//      `slack` × its rest length → limits how far gaps can open
//    - bending: a thread pulls each node towards its neighbours, across the
//      thread only (wefts in y, warps in x) → threads stay smooth and drag
//      their neighbours along
//    - order: nodes next to each other in a row / column keep their order and
//      a minimum gap (pen + clearance) → threads never overlap; this includes
//      the fringe rows / cols, so loose ends don't cross either
//    - bounds: nodes stay inside the margins
// A final sweep makes the order constraint exact.
//
// Deterministic: forces come from seeded noise / rnd, step count is fixed and
// nodes are always visited in the same order → same seed, same fabric.
// Positions are plain { x, y } (Vec caches its length, so it isn't mutated);
// they're turned into Vecs for drawing.
// Controls: cols / rows are locked by default and randomise within a narrower
// `randomRange` than their sliders (see project.config.ts).
// Units: viewBox is in mm (print target svg @ 25.4 dpi).

// ── constraints ──
// Small position-based dynamics toolkit — see `relax-constraints` in
// UTILITY_GAP_BACKLOG.

/** Rope: if a and b are further apart than `maxLen`, pull both in. Shorter is fine. */
function keepWithin(a, b, maxLen) {
  const dx = b.x - a.x, dy = b.y - a.y
  const d = Math.hypot(dx, dy)
  if (d <= maxLen) return
  const k = (d - maxLen) / d / 2
  a.x += dx * k
  a.y += dy * k
  b.x -= dx * k
  b.y -= dy * k
}

/** Order: keep b at least `gap` after a along `axis` ('x' | 'y'); both move half. */
function keepOrder(a, b, axis, gap) {
  const overlap = gap - (b[axis] - a[axis])
  if (overlap <= 0) return
  a[axis] -= overlap / 2
  b[axis] += overlap / 2
}

/** Bending: pull b's `axis` towards the mean of its neighbours a and c by `k` (0–1). */
function smooth(a, b, c, axis, k) {
  b[axis] += ((a[axis] + c[axis]) / 2 - b[axis]) * k
}

/** Downhill direction of a noise field at (x, y), by central difference. Not normalised. */
function downhill(field, x, y, h) {
  return {
    x: -(field(x + h, y) - field(x - h, y)) / (2 * h),
    y: -(field(x, y + h) - field(x, y - h)) / (2 * h),
  }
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

  /** Active cells of row r / column c, in order. */
  activeRow(r) {
    return Array.from({ length: this.cols }, (_, c) => this.at(r, c)).filter(cell => cell.active)
  }

  activeCol(c) {
    return Array.from({ length: this.rows }, (_, r) => this.at(r, c)).filter(cell => cell.active)
  }

  /**
   * Assign threads and fray the edges. Core rows are wefts, core cols warps;
   * each thread keeps 1…fringe loose-end nodes at either end (none if fringe is 0).
   */
  fray(fringe) {
    const { rndInt } = shortcuts(this.utils)
    const inCore = (i, n) => i >= fringe && i < n - fringe
    const looseEnd = () => rndInt(Math.min(1, fringe), fringe)

    this.forEach(cell => {
      cell.inWarp = inCore(cell.col, this.cols)
      cell.inWeft = inCore(cell.row, this.rows)
      cell.active = cell.inWarp || cell.inWeft
    })

    for (let c = fringe; c < this.cols - fringe; c++) {
      const top = looseEnd()
      const bottom = looseEnd()
      for (let k = 0; k < fringe; k++) {
        this.at(fringe - 1 - k, c).active = k < top
        this.at(this.rows - fringe + k, c).active = k < bottom
      }
    }
    for (let r = fringe; r < this.rows - fringe; r++) {
      const left = looseEnd()
      const right = looseEnd()
      for (let k = 0; k < fringe; k++) {
        this.at(r, fringe - 1 - k).active = k < left
        this.at(r, this.cols - fringe + k).active = k < right
      }
    }

    // node lists, fixed from here on
    this.wefts = []
    this.warps = []
    this.rowLines = []
    this.colLines = []
    for (let r = 0; r < this.rows; r++) {
      const cells = this.activeRow(r)
      if (cells.length > 1) this.rowLines.push(cells)
      if (inCore(r, this.rows)) this.wefts.push(cells)
    }
    for (let c = 0; c < this.cols; c++) {
      const cells = this.activeCol(c)
      if (cells.length > 1) this.colLines.push(cells)
      if (inCore(c, this.cols)) this.warps.push(cells)
    }
  }

  /** Targets: rest position + downhill flow on the two fields (+ a little jitter per node). */
  displace({ fieldX, fieldY, amountX, amountY, jitter }) {
    const { rnd } = shortcuts(this.utils)
    const h = Math.min(this.at(0, 0).width, this.at(0, 0).height) / 2
    this.forEach(cell => {
      const { x, y } = cell.home
      const flowX = downhill(fieldX, x, y, h).x
      const flowY = downhill(fieldY, x, y, h).y
      cell.target = {
        x: x + flowX * amountX + (rnd() - 0.5) * jitter,
        y: y + flowY * amountY + (rnd() - 0.5) * jitter,
      }
    })
  }

  relax({ steps, iterations, pull, slack, stiffness, minGap }) {
    const restX = this.at(0, 0).width * slack
    const restY = this.at(0, 0).height * slack
    const cells = this.filter(cell => cell.active)
    const box = { x0: this.x, y0: this.y, x1: this.x + this.width, y1: this.y + this.height }

    for (let step = 0; step < steps; step++) {
      // 1. towards the targets
      cells.forEach(cell => {
        cell.pos.x += (cell.target.x - cell.pos.x) * pull
        cell.pos.y += (cell.target.y - cell.pos.y) * pull
      })

      // 2. constraints
      for (let it = 0; it < iterations; it++) {
        this.wefts.forEach(line => {
          for (let i = 1; i < line.length; i++) keepWithin(line[i - 1].pos, line[i].pos, restX)
          for (let i = 1; i < line.length - 1; i++) smooth(line[i - 1].pos, line[i].pos, line[i + 1].pos, 'y', stiffness)
        })
        this.warps.forEach(line => {
          for (let i = 1; i < line.length; i++) keepWithin(line[i - 1].pos, line[i].pos, restY)
          for (let i = 1; i < line.length - 1; i++) smooth(line[i - 1].pos, line[i].pos, line[i + 1].pos, 'x', stiffness)
        })
        this.rowLines.forEach(line => {
          for (let i = 1; i < line.length; i++) keepOrder(line[i - 1].pos, line[i].pos, 'x', minGap)
        })
        this.colLines.forEach(line => {
          for (let i = 1; i < line.length; i++) keepOrder(line[i - 1].pos, line[i].pos, 'y', minGap)
        })
        cells.forEach(({ pos }) => {
          pos.x = Math.min(box.x1, Math.max(box.x0, pos.x))
          pos.y = Math.min(box.y1, Math.max(box.y0, pos.y))
        })
      }
    }

    // exact order: sweep each row / column once (may nudge past the margin by a hair)
    this.rowLines.forEach(line => {
      for (let i = 1; i < line.length; i++) line[i].pos.x = Math.max(line[i].pos.x, line[i - 1].pos.x + minGap)
    })
    this.colLines.forEach(line => {
      for (let i = 1; i < line.length; i++) line[i].pos.y = Math.max(line[i].pos.y, line[i - 1].pos.y + minGap)
    })
  }

  /** Thread points, end to end. */
  threads() {
    const toPts = (line) => line.map(cell => cell.point())
    return { wefts: this.wefts.map(toPts), warps: this.warps.map(toPts) }
  }
}

class MyCell extends GridCell {
  constructor(config) {
    super(config)
    this.home = this.center()                // rest position
    this.target = this.center()              // home + displacement, see displace()
    this.pos = { x: this.home.x, y: this.home.y } // relaxed position, mutated
    this.inWarp = false
    this.inWeft = false
    this.active = false
  }

  point() {
    const { v } = shortcuts(this.grid.utils)
    return v(this.pos.x, this.pos.y)
  }
}



export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  const { simplex2, noiseField } = shortcuts(utils)
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = svg.print.margin
  const penW = mm(c.penMm)
  const fringe = c.fringe


  // GRID — one cell per node: crossings in the core, loose ends in the fringe

  const grid = new MyGrid({
    cols: c.cols + 2 * fringe,
    rows: c.rows + 2 * fringe,
    width: trimWidth - border.left - border.right,
    height: trimHeight - border.top - border.bottom,
    x: border.left,
    y: border.top,
    utils,
  })


  // THREADS & FRAYING

  grid.fray(fringe)


  // FORCES — X moves warps sideways, Y moves wefts up / down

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

  // the downhill slope scales with the field's frequency; divide it out so
  // the amounts read as (roughly) mm
  grid.displace({
    fieldX,
    fieldY,
    amountX: mm(c.flowXMm) / c.scaleX,
    amountY: mm(c.flowYMm) / c.scaleY,
    jitter: mm(c.jitterMm),
  })


  // RELAXING

  grid.relax({
    steps: c.steps,
    iterations: c.iterations,
    pull: c.pull,
    slack: c.slack,
    stiffness: c.stiffness,
    minGap: penW + mm(c.clearanceMm),
  })
  const { wefts, warps } = grid.threads()


  // DRAWING — one group per pen (warp / weft), one path per thread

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
      if (pts.length < 2) return
      const d = pts.length === 2 ? new Path(pts).buildPolygon(false) : new Path(pts).buildSpline(c.tension)
      pen.append(svg.path(d, 'none', stroke, penW))
    })
  })

  if (c.showTrim) svg.drawTrimBox()
}
