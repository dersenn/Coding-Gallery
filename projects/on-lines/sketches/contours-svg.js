import { Path } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'
import { sampleField, contour } from '../lib/contours.js'

// ─── Contours ────────────────────────────────────────────────────────────────
// Iso-lines of a scalar field, like contour lines on a map. The field is built
// from a shape (centres, flow) + noise, everything evaluated at a domain-warped
// position. Levels are spaced in field units, which are mm for every shape, so
// `levelMm` reads as line spacing wherever the field slopes 1 mm per mm
// (rings, flow). Bumps and noise bunch up on the steep bits, as on a map.
//
// Shapes
//   noise  — noise only: terrain / map
//   rings  — distance to the nearest centre (smooth-min): ripples, wood rings
//   bumps  — sum of gaussian bumps at the centres: soft merging blobs
//   flow   — straight lines along `angle`, bent around the centres: current
//            around stones; with strong warp → marble
//
// The centres' distance is anisotropic (`aspect` along `angle`), which turns
// rings into wood grain.
//
// BANDS map each level's position in the field (0 … 1) to a pen, same as
// water-lines-svg. Units: viewBox is in mm (print target svg @ 25.4 dpi).



// PENS — one layer each. `color` indexes theme.palette (screen preview only).

const PENS = [
  { id: 'pen-1', color: 2 }, // blue
  { id: 'pen-2', color: 3 }, // orange
  { id: 'pen-3', color: 0 }, // red
]

// BANDS — which pen draws which levels, by the level's place in the field
// (0 = lowest, 1 = highest). In sequence → buckets, overlapping → both pens,
// gaps → no lines.

const BANDS = [
  { from: 0.00, to: 0.40, pen: 'pen-1' },
  { from: 0.40, to: 0.75, pen: 'pen-2' },
  { from: 0.75, to: 1.00, pen: 'pen-3' },
]

/** [from, to), except a band ending at 1 also takes 1. */
const inBand = (n, band) => n >= band.from && (n < band.to || band.to >= 1)

/** Polynomial smooth minimum; k = 0 → plain min. */
function smin(a, b, k) {
  if (k <= 0) return Math.min(a, b)
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k / 4
}

function polylineLength(pts) {
  let len = 0
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  return len
}

// No svg group helper in utils/svg.ts yet — see `svg-group-helper` in UTILITY_GAP_BACKLOG.
function group(id, parent) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  g.setAttribute('id', id)
  parent.append(g)
  return g
}



/**
 * The field: f(x, y) in mm. Shape at the warped position, plus noise.
 * Returns a plain function, sampled by sampleField().
 */
function buildField({ shape, centers, angle, aspect, blend, radius, height, noise, noiseAmp, warp, warpAmp }) {
  const cos = Math.cos(angle), sin = Math.sin(angle)

  // distance in a frame rotated to `angle`, stretched by `aspect` along it
  const dist = (x, y, p) => {
    const dx = x - p.x, dy = y - p.y
    const u = (dx * cos + dy * sin) / aspect
    const w = -dx * sin + dy * cos
    return Math.hypot(u, w)
  }
  const bumps = (x, y) => centers.reduce((sum, p) => sum + height * Math.exp(-(dist(x, y, p) ** 2) / (2 * radius * radius)), 0)

  const shapes = {
    noise: () => 0,
    rings: (x, y) => centers.reduce((d, p) => smin(d, dist(x, y, p), blend), Infinity),
    bumps: (x, y) => bumps(x, y),
    flow: (x, y) => -x * sin + y * cos + bumps(x, y),
  }
  const shapeAt = shapes[shape]

  return (x, y) => {
    const wx = x + warpAmp * warp(x, y)
    const wy = y + warpAmp * warp(x + 173, y - 91)
    return shapeAt(wx, wy) + noiseAmp * noise(wx, wy)
  }
}

/**
 * Contour every level in the field → per-level polylines, tagged with the
 * level's place in the field (0 … 1, contrast applied) for the bands.
 */
function buildLevels(field, { spacing, offset, contrast, minLength }) {
  const { min, max } = field
  const levels = []
  for (let k = Math.ceil(min / spacing - offset); (k + offset) * spacing < max; k++) {
    const level = (k + offset) * spacing
    if (level <= min) continue
    const t = Math.pow((level - min) / (max - min), 1 / contrast)
    const lines = contour(field, level).filter(pts => polylineLength(pts) >= minLength)
    levels.push({ level, t, lines })
  }
  return levels
}



export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  const { rndRange, simplex2, noiseField, rad } = shortcuts(utils)
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = svg.print.margin
  const area = {
    x: border.left,
    y: border.top,
    width: trimWidth - border.left - border.right,
    height: trimHeight - border.top - border.bottom,
  }


  // CENTRES — anywhere in the area (unused by `noise`)

  const centers = Array.from({ length: c.centers }, () => ({
    x: rndRange(area.x, area.x + area.width),
    y: rndRange(area.y, area.y + area.height),
  }))


  // FIELD

  const fbm = { octaves: c.octaves, lacunarity: c.lacunarity, persistence: c.persistence, signed: true }

  const f = buildField({
    shape: c.shape,
    centers,
    angle: rad(c.angle),
    aspect: c.aspect,
    blend: mm(c.blendMm),
    radius: mm(c.radiusMm),
    height: mm(c.heightMm),
    noise: noiseField(simplex2, { ...fbm, frequency: c.noiseScale }),
    noiseAmp: mm(c.noiseMm),
    warp: noiseField(simplex2, { ...fbm, frequency: c.warpScale }),
    warpAmp: mm(c.warpMm),
  })

  const field = sampleField(f, { ...area, step: mm(c.resMm) })


  // CONTOURS

  const levels = buildLevels(field, {
    spacing: mm(c.levelMm),
    offset: c.levelOffset,
    contrast: c.contrast,
    minLength: mm(c.minLenMm),
  })


  // DRAWING — one group per pen, one path per line

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  const penW = mm(c.penMm)

  PENS.forEach(({ id, color }) => {
    const stroke = theme.palette[color]
    const pen = group(id, svg.stage)
    pen.setAttribute('fill', 'none')
    pen.setAttribute('stroke', stroke)
    pen.setAttribute('stroke-width', penW)
    pen.setAttribute('stroke-linecap', 'round')
    pen.setAttribute('stroke-linejoin', 'round')
    if (c.overprint) pen.style.mixBlendMode = 'multiply' // preview only, plotters ignore it

    levels
      .filter(({ t }) => BANDS.some(band => band.pen === id && inBand(t, band)))
      .forEach(({ lines }) => lines.forEach(pts => {
        pen.append(svg.path(new Path(pts).buildPolygon(false), 'none', stroke, penW))
      }))
  })

  if (c.showTrim) svg.drawTrimBox()
}
