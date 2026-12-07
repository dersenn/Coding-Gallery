import { Grid, GridCell, PathBuilder } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'
import { buildWeave } from '~/utils/weave'

// ─── Weave Lines ─────────────────────────────────────────────────────────────
// SVG / plotter take on patchwork/patchwork-1: same buildWeave() drawdowns, but
// drawn as actual threads going over and under instead of coloured squares.
// Two pens: warp (vertical) and weft (horizontal).
//
// Threads are global: one lattice of warp × weft threads over the whole sheet,
// pitch `pitchMm`. The patch grid sits on that lattice (patch = `s` threads
// square), so every crossing belongs to exactly one patch, and the patch's
// weave decides who's on top there. Threads run continuously across patches.
//
// Pen width:
// - a thread is `threadMm` wide, filled with parallel lanes ~1 pen width apart
// - where a thread goes under, it's cut around the crossing: half the top
//   thread + `clearanceMm` + half a pen (the round cap), so the inks keep
//   `clearanceMm` apart
// Units: viewBox is in mm (print target svg @ 25.4 dpi).

// Drawdowns only — colours come from the pens. Row = weft, col = warp, 1 = warp up.
const WEAVES = {
  tabby: {
    threading: [1, 2],
    treadling: [1, 2],
    tieup: [
      [true, false],
      [false, true],
    ],
  },
  basket: {
    threading: [1, 1, 2, 2],
    treadling: [1, 1, 2, 2],
    tieup: [
      [true, false],
      [false, true],
    ],
  },
  twill22: {
    threading: [1, 2, 3, 4],
    treadling: [1, 2, 3, 4],
    tieup: [
      [true, true, false, false],
      [false, true, true, false],
      [false, false, true, true],
      [true, false, false, true],
    ],
  },
  twill31: {
    threading: [1, 2, 3, 4],
    treadling: [1, 2, 3, 4],
    tieup: [
      [true, true, true, false],
      [false, true, true, true],
      [true, false, true, true],
      [true, true, false, true],
    ],
  },
  satin: {
    // 5-end weft-faced satin, step 2
    threading: [1, 2, 3, 4, 5],
    treadling: [1, 2, 3, 4, 5],
    tieup: [
      [true, false, false, false, false],
      [false, false, true, false, false],
      [false, false, false, false, true],
      [false, true, false, false, false],
      [false, false, false, true, false],
    ],
  },
}

/**
 * Visible runs of one thread along its axis, as [a, b] pairs.
 * `n` crossings, centred at start + (k + 0.5) * pitch. Where the thread is
 * under (`isOver(k)` false), [c - gapHalf, c + gapHalf] is cut out.
 * `inset` keeps the round caps inside the area at both ends.
 */
function threadRuns(n, isOver, { start, pitch, gapHalf, inset }) {
  const runs = []
  let cursor = start + inset
  for (let k = 0; k < n; k++) {
    if (isOver(k)) continue
    const c = start + (k + 0.5) * pitch
    if (c - gapHalf > cursor) runs.push([cursor, c - gapHalf])
    cursor = Math.max(cursor, c + gapHalf)
  }
  const end = start + n * pitch - inset
  if (end > cursor) runs.push([cursor, end])
  return runs
}

/** Lane offsets across a thread of width `threadW`, ~one pen width apart, centred. */
function laneOffsets(threadW, penW) {
  const n = Math.max(1, Math.round(threadW / penW))
  return Array.from({ length: n }, (_, i) => (i + 0.5) * threadW / n - threadW / 2)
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
    this.weave = null
  }

  // ── noise (as patchwork-lines, without the root-split offset) ──

  noiseSample(fbm2, ns) {
    const { x: cx, y: cy } = this.center()
    this.sampleSize = this.width * ns.sampleMultiplier

    // snap to coarser sample grid
    const sx = this.sampleSize > 0 ? Math.floor(cx / this.sampleSize) * this.sampleSize : cx
    const sy = this.sampleSize > 0 ? Math.floor(cy / this.sampleSize) * this.sampleSize : cy

    return fbm2(sx, sy)
  }

  normalizeNoise(min, max, contrast) {
    const normalized = max > min ? (this.noise - min) / (max - min) : 0.5
    this.noise = Math.pow(normalized, 1 / contrast)
  }

  /** noise → weave, same role as assignColor() in patchwork */
  assignWeave(weaves) {
    const i = Math.min(Math.floor(this.noise * weaves.length), weaves.length - 1)
    this.weave = weaves[i]
  }

  /** Global thread indices, so the repeat lines up across patches. */
  warpUp(warp, weft) {
    const { drawdown, rows, cols } = this.weave
    return drawdown[weft % rows][warp % cols] === 1
  }
}



export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  const { simplex2, noiseField, shuffle } = shortcuts(utils)
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = svg.print.margin

  const pitch = mm(c.pitchMm)
  const threadW = mm(c.threadMm)
  const penW = mm(c.penMm)
  const gapHalf = threadW / 2 + mm(c.clearanceMm) + penW / 2

  const pens = {
    warp: { id: 'pen-1', color: theme.palette[2] },
    weft: { id: 'pen-2', color: theme.palette[3] },
  }

  const names = Object.keys(WEAVES)
  const order = c.weave === 'patchwork' ? (c.shuffleWeaves ? shuffle(names) : names) : [c.weave]
  const weaves = order.map(name => buildWeave(WEAVES[name]))


  // THREAD LATTICE — whole threads only, centred in the area

  const width = trimWidth - border.left - border.right
  const height = trimHeight - border.top - border.bottom
  const warpCount = Math.floor(width / pitch)
  const weftCount = Math.floor(height / pitch)
  const x0 = border.left + (width - warpCount * pitch) / 2
  const y0 = border.top + (height - weftCount * pitch) / 2


  // GRID — patches of s × s threads; the last row / col may overhang the lattice

  const s = Math.max(1, Math.round(Math.min(warpCount, weftCount) / c.divisions))
  const cols = Math.ceil(warpCount / s)
  const rows = Math.ceil(weftCount / s)

  const grid = new MyGrid({
    cols,
    rows,
    width: cols * s * pitch,
    height: rows * s * pitch,
    x: x0,
    y: y0,
    utils,
  })

  const patchAt = (warp, weft) => grid.at(Math.floor(weft / s), Math.floor(warp / s))


  // NOISE → WEAVE

  const fbm2 = noiseField(simplex2, {
    frequency: c.scale,
    frequencyX: c.stretchX,
    frequencyY: c.stretchY,
    octaves: c.octaves,
    lacunarity: c.lacunarity,
    persistence: c.persistence,
  })

  grid.forEach(cell => { cell.noise = cell.noiseSample(fbm2, { sampleMultiplier: c.sampleMultiplier }) })

  const cells = grid.cells
  const min = Math.min(...cells.map(cell => cell.noise))
  const max = Math.max(...cells.map(cell => cell.noise))

  cells.forEach(cell => {
    cell.normalizeNoise(min, max, c.contrast)
    cell.assignWeave(weaves)
  })


  // THREADS — visible runs per thread, then one lane per pen width

  const lanes = laneOffsets(threadW, penW)
  const inset = penW / 2

  const warpLanes = []
  for (let i = 0; i < warpCount; i++) {
    const runs = threadRuns(weftCount, j => patchAt(i, j).warpUp(i, j), { start: y0, pitch, gapHalf, inset })
    const x = x0 + (i + 0.5) * pitch
    lanes.forEach(o => warpLanes.push({ pos: x + o, runs }))
  }

  const weftLanes = []
  for (let j = 0; j < weftCount; j++) {
    const runs = threadRuns(warpCount, i => !patchAt(i, j).warpUp(i, j), { start: x0, pitch, gapHalf, inset })
    const y = y0 + (j + 0.5) * pitch
    lanes.forEach(o => weftLanes.push({ pos: y + o, runs }))
  }


  // DRAWING — one group per pen, one path per lane (runs as subpaths)

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  const drawLanes = ({ id, color }, laneList, toPoints) => {
    const pen = group(id, svg.stage)
    pen.setAttribute('fill', 'none')
    pen.setAttribute('stroke', color)
    pen.setAttribute('stroke-width', penW)
    pen.setAttribute('stroke-linecap', 'round')

    laneList.forEach(({ pos, runs }) => {
      if (!runs.length) return
      const d = new PathBuilder()
      runs.forEach(([a, b]) => {
        const [p, q] = toPoints(pos, a, b)
        d.moveTo(p[0], p[1]).lineTo(q[0], q[1])
      })
      pen.append(svg.path(d.build(), 'none', color, penW))
    })
  }

  drawLanes(pens.warp, warpLanes, (x, a, b) => [[x, a], [x, b]])
  drawLanes(pens.weft, weftLanes, (y, a, b) => [[a, y], [b, y]])

  if (c.showTrim) svg.drawTrimBox()
}
