import { Grid, GridCell, PathBuilder } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'
import { buildWeave } from '~/utils/weave'

// ─── Weave Lines ─────────────────────────────────────────────────────────────
// SVG / plotter take on patchwork/patchwork-1: same buildWeave() drawdowns, but
// drawn as actual threads going over and under instead of coloured squares.
// Warp (vertical) and weft (horizontal); pens are grouped by colour.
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
//
// Colour (jacquard logic): warps are continuous, one colour. Each weave pattern
// has its own weft colour (`weftColors` > 1, cycling over the patterns). Think of
// several wefts per row: each patch shows its own on the face, the others float
// hidden on the back. A weft can only swap to the back where it's hidden, i.e.
// under a warp, so a visible float never changes colour: it keeps the colour of
// the patch it starts in, even if it reaches into the next patch. Picks alternate
// direction like a shuttle (even rows → right, odd rows ← left), so "starts in"
// flips row by row and neither side always wins.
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
    this.weftColor = ''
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

  /** noise → weave + its weft colour, same role as assignColor() in patchwork */
  assignWeave(weaves, weftColors) {
    const i = Math.min(Math.floor(this.noise * weaves.length), weaves.length - 1)
    this.weave = weaves[i]
    this.weftColor = weftColors[i % weftColors.length]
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

  // warp: palette[2]; wefts: palette[3] onwards, wrapping round, skipping the warp colour
  const warpColor = theme.palette[2]
  const weftColors = [4, 3, 4, 5, 0, 1].map(i => theme.palette[i]).slice(0, c.weftColors)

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


  // NOISE → WEAVE (+ WEFT COLOUR)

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
    cell.assignWeave(weaves, weftColors)
  })


  // THREADS — visible runs per thread, then one lane per pen width.
  // Lanes are collected with their colour: { color, dir, pos, runs }

  const lanes = laneOffsets(threadW, penW)
  const inset = penW / 2 // sheet edges: caps stay inside

  const threadLanes = []

  for (let i = 0; i < warpCount; i++) {
    const runs = threadRuns(weftCount, j => patchAt(i, j).warpUp(i, j), { start: y0, pitch, gapHalf, inset })
    const x = x0 + (i + 0.5) * pitch
    lanes.forEach(o => threadLanes.push({ color: warpColor, dir: 'v', pos: x + o, runs }))
  }

  for (let j = 0; j < weftCount; j++) {
    const y = y0 + (j + 0.5) * pitch
    const runs = threadRuns(warpCount, i => !patchAt(i, j).warpUp(i, j), { start: x0, pitch, gapHalf, inset })

    // colour of each float: the crossing it starts at, in this pick's direction
    const toRight = j % 2 === 0
    const byColor = new Map()
    runs.forEach(([a, b]) => {
      const k = toRight
        ? Math.ceil((a - x0) / pitch - 0.5)   // first crossing centre at or after a
        : Math.floor((b - x0) / pitch - 0.5)  // last crossing centre at or before b
      const color = patchAt(Math.min(warpCount - 1, Math.max(0, k)), j).weftColor
      if (!byColor.has(color)) byColor.set(color, [])
      byColor.get(color).push([a, b])
    })
    byColor.forEach((colorRuns, color) => {
      lanes.forEach(o => threadLanes.push({ color, dir: 'h', pos: y + o, runs: colorRuns }))
    })
  }


  // DRAWING — one group per pen, one path per lane (runs as subpaths)

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  // one <g> per colour (= pen), in order of first use: warp is pen-1
  const pens = new Map()

  threadLanes.forEach(({ color, dir, pos, runs }) => {
    if (!runs.length) return
    if (!pens.has(color)) {
      const pen = group(`pen-${pens.size + 1}`, svg.stage)
      pen.setAttribute('fill', 'none')
      pen.setAttribute('stroke', color)
      pen.setAttribute('stroke-width', penW)
      pen.setAttribute('stroke-linecap', 'round')
      pens.set(color, pen)
    }
    const d = new PathBuilder()
    runs.forEach(([a, b]) => {
      if (dir === 'v') d.moveTo(pos, a).lineTo(pos, b)
      else d.moveTo(a, pos).lineTo(b, pos)
    })
    pens.get(color).append(svg.path(d.build(), 'none', color, penW))
  })

  if (c.showTrim) svg.drawTrimBox()
}
