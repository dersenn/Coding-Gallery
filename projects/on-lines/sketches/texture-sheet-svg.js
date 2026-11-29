import { Grid, GridCell } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'
import { clip, toPathData } from '../lib/textures.js'
import { PRESETS, presetById } from '../lib/texture-presets.js'

// ─── Texture Sheet ───────────────────────────────────────────────────────────
// Specimen sheet of plotter textures, one per square. Geometry comes from
// ../lib/textures.js (pure calc, framework-free) via the recipes in
// ../lib/texture-presets.js; this sketch only lays out squares and draws.
//
// Focus = 'all'  → one square per preset
// Focus = <id>   → that preset in every square, organic amount ramping 0 → Organic
//
// Units: viewBox is in mm (print target svg @ 25.4 dpi).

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
    this.preset = null
    this.irr = 1
    this.square = null
    this.lines = []
  }

  /** Square inside the cell, gutter split evenly around it. */
  setSquare(gutter) {
    this.square = { x: this.x + gutter / 2, y: this.y + gutter / 2, w: this.width - gutter, h: this.height - gutter }
  }

  build(env, { s, pen }) {
    if (!this.preset) return
    this.lines = clip(this.preset.make(this.square, env, { s, irr: this.irr, pen }), this.square)
  }

  draw(svg, layers, style) {
    if (!this.preset) return
    const { x, y, w, h } = this.square

    const g = group(`t-${this.index}-${this.preset.id}`, layers.pen)
    if (this.lines.length) g.append(svg.path(toPathData(this.lines), 'none', style.stroke, style.penW))

    if (style.frames) {
      layers.frames.append(svg.path(`M${x} ${y}h${w}v${h}h${-w}Z`, 'none', style.stroke, style.penW))
    }

    if (style.labels) {
      const text = style.focus ? `organic ${this.irr.toFixed(2)}` : this.preset.label
      layers.labels.append(svg.text(text, { x, y: y + h + 2.2 }, style.stroke, { fontSize: 1.8, fontFamily: 'monospace' }))
    }
  }
}



export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  const { rnd, simplex2 } = shortcuts(utils)
  if (!svg?.print) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = { top: mm(12), right: mm(12), bottom: mm(18), left: mm(12) }
  const env = { rnd, noise: simplex2 }
  const focus = c.focus === 'all' ? null : presetById(c.focus)

  const style = {
    stroke: theme.black,
    penW: mm(c.penMm),
    labels: c.showLabels,
    frames: c.showFrames,
    focus: !!focus,
  }


  // GRID — square cells, `cols` across.
  // all: rows = presets / cols, squares shrink to fit the height if needed
  // focus: fill the sheet

  const width = trimWidth - border.left - border.right
  const height = trimHeight - border.top - border.bottom
  const rows = focus
    ? Math.floor(height / (width / c.cols))
    : Math.ceil(PRESETS.length / c.cols)
  const side = Math.min(width / c.cols, height / rows)

  const grid = new MyGrid({
    cols: c.cols,
    rows,
    width: side * c.cols,
    height: side * rows,
    x: border.left + (width - side * c.cols) / 2,
    y: border.top,
    utils,
  })


  // ASSIGN

  const cells = grid.cells
  cells.forEach((cell, i) => {
    cell.setSquare(mm(c.gutterMm))
    if (focus) {
      cell.preset = focus
      cell.irr = cells.length > 1 ? (i / (cells.length - 1)) * c.organic : c.organic
    } else {
      cell.preset = PRESETS[i] ?? null
      cell.irr = c.organic
    }
  })


  // BUILD

  cells.forEach(cell => cell.build(env, { s: c.scale, pen: c.penMm }))


  // LAYERS — pen-1 holds the textures (one <g> per square), frames + labels separate

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  const pen = group('pen-1', svg.stage)
  pen.setAttribute('fill', 'none')
  pen.setAttribute('stroke-linecap', 'round')
  pen.setAttribute('stroke-linejoin', 'round')

  const layers = {
    pen,
    frames: group('frames', svg.stage),
    labels: group('labels', svg.stage), // text — not for plotting
  }
  layers.frames.setAttribute('fill', 'none')


  // DRAWING

  cells.forEach(cell => cell.draw(svg, layers, style))

  if (c.showTrim) svg.drawTrimBox()
}
