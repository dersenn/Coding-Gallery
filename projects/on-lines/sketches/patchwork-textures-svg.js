import { Grid, GridCell } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'
import { rectInset, toPathData } from '../lib/textures.js'
import { presetById } from '../lib/texture-presets.js'

// ─── Patchwork Textures ──────────────────────────────────────────────────────
// patchwork-lines grid + noise, cells filled with textures from
// ../lib/texture-presets.js instead of line patterns.
// Units: viewBox is in mm (print target svg @ 25.4 dpi).



// BANDS — which texture goes where. This is the part to tinker with.
//
// Each band claims a range [from, to) of the cell's normalised noise (0 … 1).
//   bands in sequence   → classic buckets
//   overlapping ranges  → both textures, layered, in the overlap
//   gaps                → blank paper
// `pen` is the layer it plots on (see PENS in draw()).
// Texture ids: ../lib/texture-presets.js, or browse them in the Texture Sheet sketch.

const BANDS = [
  { from: 0.00, to: 0.18, texture: 'dots-poisson', pen: 'pen-1' },
  { from: 0.18, to: 0.38, texture: 'hatch-wobbly', pen: 'pen-1' },
  { from: 0.32, to: 0.55, texture: 'rings-hand', pen: 'pen-2' }, // overlaps hatch 0.32–0.38
  { from: 0.55, to: 0.72, texture: 'crosshatch', pen: 'pen-1' },
  // 0.72 – 0.82 blank
  { from: 0.82, to: 1.00, texture: 'blobs-filled', pen: 'pen-2' },
]

/** [from, to), except a band ending at 1 also takes 1. */
const inBand = (n, band) => n >= band.from && (n < band.to || band.to >= 1)


function squareDivisions(width, height, divisions) {
  if (width <= height) {
    const cellSize = width / divisions
    return { cols: divisions, rows: Math.max(1, Math.floor(height / cellSize)) }
  } else {
    const cellSize = height / divisions
    return { cols: Math.max(1, Math.floor(width / cellSize)), rows: divisions }
  }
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
    this.bands = []    // every band this cell's noise falls into
    this.textures = [] // [{ band, lines }] — built geometry
  }

  // ── noise (same as patchwork-lines) ──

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

  // ── bands ──

  assignBands(bands) {
    this.bands = bands.filter(band => inBand(this.noise, band))
  }

  // ── build: texture geometry for the cell (minus half the gutter) ──
  // Not clipped here: with env.frame, marks (dots, blobs, ticks) belong to the
  // cell their centre falls in and stay whole, so they may poke over the edge.
  // Fields (hatch, waves, flow) clip themselves to the cell.

  build(env, gutter, opts) {
    const r = rectInset({ x: this.x, y: this.y, w: this.width, h: this.height }, gutter / 2)
    this.textures = this.bands.map(band => ({
      band,
      lines: presetById(band.texture).make(r, env, opts),
    }))
  }

  draw(svg, layers, style) {
    this.textures.forEach(({ band, lines }) => {
      if (!lines.length) return
      layers[band.pen].append(svg.path(toPathData(lines), 'none', style.colors[band.pen], style.penW))
    })

    if (style.showBands) {
      const text = `${this.noise.toFixed(2)} ${this.bands.map(b => BANDS.indexOf(b)).join('+') || '–'}`
      layers.labels.append(svg.text(text, { x: this.x + 0.6, y: this.y + 1.8 }, style.labelColor, { fontSize: 1.4, fontFamily: 'monospace' }))
    }
  }
}



export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  const { rnd, rndInt, simplex2, noiseField } = shortcuts(utils)
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = {
    top: mm(12),
    right: mm(12),
    bottom: mm(18),
    left: mm(12),
  }

  // PENS — top-level layers; BANDS refer to them by id
  const pens = [
    { id: 'pen-1', color: theme.palette[0] },
    { id: 'pen-2', color: theme.palette[1] },
  ]

  const style = {
    colors: Object.fromEntries(pens.map(p => [p.id, p.color])),
    penW: mm(c.penMm),
    showBands: c.showBands,
    labelColor: theme.black,
  }

  const width = trimWidth - border.left - border.right
  const height = trimHeight - border.top - border.bottom

  // textures: seeded env + recipe options
  // frame = whole drawing area → lattices and scatters run across cells, no repeats per cell
  const env = { rnd, noise: simplex2, frame: { x: border.left, y: border.top, w: width, h: height } }
  const textureOpts = { s: c.textureScale, irr: c.organic, pen: c.penMm }


  // GRID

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


  // NOISE → BANDS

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
    cell.assignBands(BANDS)
  })


  // TEXTURES

  terminals.forEach(cell => cell.build(env, mm(c.gutterMm), textureOpts))


  // LAYERS — one top-level group per pen, labels separate (not for plotting)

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

  if (c.showBands) layers.labels = group('labels', svg.stage)


  // DRAWING

  terminals.forEach(cell => cell.draw(svg, layers, style))

  if (c.showTrim) svg.drawTrimBox()
}
