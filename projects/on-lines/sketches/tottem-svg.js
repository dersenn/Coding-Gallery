import { Cell } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'
import { gate, toPathData } from '../lib/textures.js'
import { presetById } from '../lib/texture-presets.js'

// ─── tOTTEm (plotter) ────────────────────────────────────────────────────────
// Plotter version of tOTTEm/tOTTEm-1: a centred pillar of stacked segments
// with random widths and heights.
// - pillar: outlines + vertical lines, dense on one side (see DENSE_SIDE),
//   thinning out to none on the other
// - background: a texture preset (../lib/texture-presets.js) left and right of
//   each segment, dense at the page edge, fading towards the pillar
// Two pens: `pillar` and `background`, each with its own pen width.
// Units: viewBox is in mm (print target svg @ 25.4 dpi).

// No svg group helper in utils/svg.ts yet — see `svg-group-helper` in
// UTILITY_GAP_BACKLOG.
function group(id, parent) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  g.setAttribute('id', id)
  parent.append(g)
  return g
}

/** Dense side of segment i, per the `denseSide` control. */
const DENSE_SIDE = {
  random: (i, coin) => coin() ? 'left' : 'right',
  left: () => 'left',
  right: () => 'right',
  alternate: i => i % 2 ? 'right' : 'left',
}

/**
 * Line offsets 0 … width. Spacing is `gap` at 0 and opens up as the density
 * (1 - t)^fade drops to 0 at `width`, so it always fades to none.
 */
function fadeOffsets(width, gap, fade) {
  const out = []
  let x = gap
  while (x < width) {
    out.push(x)
    const d = Math.pow(1 - x / width, fade)
    x += gap / Math.max(d, 1e-3)
  }
  return out
}

/**
 * Pillar outline without doubled edges: the sides of every segment, plus one
 * horizontal line per boundary spanning the segments above and below it.
 */
function buildOutline(segments) {
  const sides = segments.flatMap(seg => [[seg.tl(), seg.bl()], [seg.tr(), seg.br()]])

  const edges = Array.from({ length: segments.length + 1 }, (_, k) => {
    const touching = [segments[k - 1], segments[k]].filter(Boolean)
    const y = segments[k] ? segments[k].y : segments[k - 1].y + segments[k - 1].height
    const x0 = Math.min(...touching.map(seg => seg.x))
    const x1 = Math.max(...touching.map(seg => seg.x + seg.width))
    return [{ x: x0, y }, { x: x1, y }]
  })

  return [...sides, ...edges]
}



class TotemCell extends Cell {
  constructor(config) {
    super(config)
    this.side = config.side // dense side: 'left' | 'right'
    this.lines = []         // vertical fill lines, polylines
    this.sidecars = []      // background marks, polylines
  }

  buildLines(gap, fade) {
    this.lines = fadeOffsets(this.width, gap, fade).map(o => {
      const x = this.side === 'left' ? this.x + o : this.x + this.width - o
      return [{ x, y: this.y }, { x, y: this.y + this.height }]
    })
  }

  // Not clipped: with env.frame each mark belongs to the rect its centre falls
  // in, so the dot lattice runs on seamlessly from segment to segment.
  buildSidecars(area, gap, texture, env, opts, fade) {
    const left = { x: area.x, y: this.y, w: this.x - gap - area.x, h: this.height }
    const rightX = this.x + this.width + gap
    const right = { x: rightX, y: this.y, w: area.x + area.w - rightX, h: this.height }

    // dense at the page edge, none at the pillar
    const sidecars = [
      { r: left, density: x => 1 - (x - left.x) / left.w },
      { r: right, density: x => (x - right.x) / right.w },
    ]

    // Fade: every mark gets a random threshold and keeps only the parts where
    // density beats it. Dots are kept or dropped whole, lines get cut short
    // somewhere between page edge and pillar.
    this.sidecars = sidecars.flatMap(({ r, density }) => {
      if (r.w <= 0) return []
      const marks = texture.make(r, env, opts)
      if (!fade) return marks
      return marks.flatMap(m => {
        const threshold = env.rnd()
        return gate([m], x => density(x) > threshold)
      })
    })
  }

  draw(svg, layers, style) {
    if (this.lines.length) layers.pillar.append(svg.path(toPathData(this.lines), 'none', style.pillarColor, style.penW))
    if (this.sidecars.length) layers.background.append(svg.path(toPathData(this.sidecars), 'none', style.bgColor, style.bgPenW))
  }
}



export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  const { v, rnd, rndRange, coin, divLength, simplex2 } = shortcuts(utils)
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = svg.print.margin

  const area = {
    x: border.left,
    y: border.top,
    w: trimWidth - border.left - border.right,
    h: trimHeight - border.top - border.bottom,
  }

  const pillar = {
    x: area.x + area.w / 2,
    minW: mm(10),
    maxW: area.w / 2,
    minH: mm(12),
  }

  const style = {
    pillarColor: theme.black,
    bgColor: theme.palette[0],
    penW: mm(c.penMm),
    bgPenW: mm(c.bgPenMm),
  }


  // SEGMENTS

  const pts = divLength(
    v(pillar.x, area.y),
    v(pillar.x, area.y + area.h),
    c.segments,
    { includeEndpoints: true, mode: 'randomGaps', minSegmentLength: pillar.minH }
  )

  const segments = pts.slice(0, -1).map((pt, i) => {
    const w = rndRange(pillar.minW, pillar.maxW)
    return new TotemCell({
      x: pillar.x - w / 2,
      y: pt.y,
      width: w,
      height: pts[i + 1].y - pt.y,
      index: i,
      side: DENSE_SIDE[c.denseSide](i, coin),
    })
  })


  // LINES

  segments.forEach(seg => seg.buildLines(mm(c.lineGapMm), c.fade))
  const outline = buildOutline(segments)


  // BACKGROUND
  // frame = drawing area → the lattice runs across all segments, no repeats

  const env = { rnd, noise: simplex2, frame: area }
  const texture = presetById(c.bgTexture)
  const textureOpts = { s: c.bgScale, irr: c.bgOrganic, pen: c.bgPenMm }

  segments.forEach(seg => seg.buildSidecars(area, mm(c.bgGapMm), texture, env, textureOpts, c.bgFade))


  // LAYERS — one group per pen

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  const layers = {}
  ;['pillar', 'background'].forEach(id => {
    const pen = group(id, svg.stage)
    pen.setAttribute('fill', 'none')
    pen.setAttribute('stroke-linecap', 'round')
    pen.setAttribute('stroke-linejoin', 'round')
    layers[id] = pen
  })


  // DRAWING

  layers.pillar.append(svg.path(toPathData(outline), 'none', style.pillarColor, style.penW))
  segments.forEach(seg => seg.draw(svg, layers, style))

  if (c.showTrim) svg.drawTrimBox()
}
