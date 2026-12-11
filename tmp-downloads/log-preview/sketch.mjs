import { shortcuts } from './stub.mjs'
import { gate, toPathData } from '../../projects/on-lines/lib/textures.js'

// ─── Log 01 ──────────────────────────────────────────────────────────────────
// First tests towards a log / stump segment simulator. An upright log, seen
// from slightly above (orthographic, no vanishing point yet):
// - cut face: growth rings as nested noisy blobs. Each ring is the previous
//   one plus one year of growth, so rings can never cross:
//     r_k(θ) = Σ_{j ≤ k} width_j · shape_j(θ)
//   width_j: good and bad years; shape_j(θ): eccentricity (off-centre pith)
//   plus noise sampled at the ring's position on the face (mm), drifting
//   slowly from year to year → young rings stay round, bumps build up outwards
// - bark: the outermost ring pushed out by a noisy bark thickness
// - side: copies of the bark contour, dropped down the side. Each copy is a
//   variation of the contour on the log itself (face space), relative to
//   the rim so the first copy starts exactly there:
//   - twist: the whole contour turns a little (noise over height) → bumps
//     wander sideways down the log, like spiral grain
//   - breathe: the contour gets slightly fatter or thinner (noise over height)
//   - slide: points move along the circumference (noise over angle and
//     height) → ridges that drift and merge
//   Visibility: a running lower envelope on screen (rim, then every copy);
//   a copy only shows where it lies below everything above it.
//   Gaps from vertically stretched noise read as fissures
// Projection: face point at angle θ, radius r → (r cos θ, r sin θ · sin(view));
// a height h on the side → h · cos(view). θ = 90° is the front.
// Two pens: `rings` and `bark`.
// Units: viewBox is in mm (print target svg @ 25.4 dpi).

const RES = 360 // samples per ring

// No svg group helper in utils/svg.ts yet — see `svg-group-helper` in
// UTILITY_GAP_BACKLOG.
function group(id, parent) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  g.setAttribute('id', id)
  g.setAttribute('fill', 'none')
  g.setAttribute('stroke-linecap', 'round')
  g.setAttribute('stroke-linejoin', 'round')
  parent.append(g)
  return g
}

/**
 * Growth rings in face coordinates, pith at (0, 0).
 * Returns { angles, rings, bark }: rings[k][i] / bark[i] = radius at angles[i].
 */
function buildRings({ count, radius, barkThickness, growth, ecc, wobble, wobbleScale, drift, utils }) {
  const { rnd, simplex2, simplex3 } = shortcuts(utils)
  const angles = Array.from({ length: RES }, (_, i) => i / RES * Math.PI * 2)
  const eccAngle = rnd() * Math.PI * 2

  // good and bad years: slow noise over the years plus some jitter
  const widths = Array.from({ length: count }, (_, k) =>
    Math.max(0.1, 1 + growth * (0.7 * simplex2(k * 0.15, 0) + 0.3 * (rnd() * 2 - 1)))
  )

  // rough mm per growth unit, so the noise can be sampled in mm
  const unit = radius / widths.reduce((s, w) => s + w, 0)

  const rings = []
  let acc = angles.map(() => 0)
  widths.forEach((w, k) => {
    acc = acc.map((r, i) => {
      const a = angles[i]
      const x = Math.cos(a) * r * unit, y = Math.sin(a) * r * unit
      const n = simplex3(x * wobbleScale, y * wobbleScale, k * drift)
      const shape = 1 + ecc * Math.cos(a - eccAngle) + wobble * n
      return r + w * Math.max(0.05, shape)
    })
    rings.push(acc)
  })

  // scale so the outermost ring averages `radius`
  const mean = acc.reduce((s, r) => s + r, 0) / RES
  const scaled = rings.map(ring => ring.map(r => r / mean * radius))

  const outer = scaled[scaled.length - 1]
  const bark = outer.map((r, i) => {
    const a = angles[i]
    return r + barkThickness * (1 + 0.6 * simplex3(Math.cos(a) * 3, Math.sin(a) * 3, 100))
  })

  return { angles, rings: scaled, bark }
}

/** Radii → screen points around `center`. */
function project(radii, angles, center, squash) {
  return radii.map((r, i) => ({
    x: center.x + Math.cos(angles[i]) * r,
    y: center.y + Math.sin(angles[i]) * r * squash,
  }))
}

const close = pts => [...pts, pts[0]]

const BIN = 0.1  // mm, x resolution of the occlusion envelope
const TOL = 0.02 // mm, tolerance for "on the envelope"

/** Lower envelope on screen: the lowest y seen per x column, BIN mm apart. */
function makeEnvelope(x0, x1) {
  return { x0, ys: new Float64Array(Math.ceil((x1 - x0) / BIN) + 2).fill(-Infinity) }
}

/** Push the envelope down to a polyline's segments. */
function raiseEnvelope(env, pts) {
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1]
    if (p.x === q.x) continue
    const j0 = Math.max(0, Math.ceil((Math.min(p.x, q.x) - env.x0) / BIN))
    const j1 = Math.min(env.ys.length - 1, Math.floor((Math.max(p.x, q.x) - env.x0) / BIN))
    for (let j = j0; j <= j1; j++) {
      const y = p.y + (env.x0 + j * BIN - p.x) / (q.x - p.x) * (q.y - p.y)
      if (y > env.ys[j]) env.ys[j] = y
    }
  }
}

function envelopeAt(env, x) {
  const f = (x - env.x0) / BIN
  const j = Math.floor(f)
  const a = env.ys[j] ?? -Infinity, b = env.ys[j + 1] ?? -Infinity
  if (a === -Infinity || b === -Infinity) return Math.max(a, b)
  return a + (b - a) * (f - j)
}

/** Runs of consecutive visible points of a closed contour, as polylines. */
function visibleRuns(pts, visible) {
  const n = pts.length
  const start = visible.indexOf(false)
  if (start < 0) return [close(pts)]
  const runs = []
  let run = null
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n
    if (visible[i]) {
      if (!run) { run = []; runs.push(run) }
      run.push(pts[i])
    } else run = null
  }
  return runs.filter(r => r.length > 1)
}

/**
 * Copies of the bark contour every `band` down to `height`, plus the bottom
 * edge (last copy, ungated) and both silhouettes. All variation is measured
 * from the rim (noise(d) - noise(0)), so the first copy hugs it.
 */
function buildSide({ angles, bark, pith, squash, height, band, twist, breathe, heightScale, slide, slideScaleX, slideScaleY, gaps, gapScaleX, gapScaleY, utils }) {
  const { simplex2, simplex3 } = shortcuts(utils)
  const R = bark.reduce((s, r) => s + r, 0) / bark.length

  const along = (d, z) => simplex2(d * heightScale, z) - simplex2(0, z)
  const around = (a, d) => {
    const x = Math.cos(a) * R * slideScaleX, y = Math.sin(a) * R * slideScaleX
    return simplex3(x, y, d * slideScaleY) - simplex3(x, y, 0)
  }

  const copyAt = d => {
    const turn = twist * along(d, 0)
    const scale = 1 + breathe * along(d, 100)
    const as = angles.map(a => a + turn + slide * around(a, d))
    return project(bark.map(r => r * scale), as, { x: pith.x, y: pith.y + d }, squash)
  }

  const rim = project(bark, angles, pith, squash)
  const xs = rim.map(p => p.x)
  const x0 = Math.min(...xs) - R, x1 = Math.max(...xs) + R
  const env = makeEnvelope(x0, x1)
  raiseEnvelope(env, close(rim))

  const extremes = pts => {
    const px = pts.map(p => p.x)
    return [pts[px.indexOf(Math.min(...px))], pts[px.indexOf(Math.max(...px))]]
  }
  const [left, right] = extremes(rim).map(p => [p])

  const copies = Math.floor(height / band - 0.5)
  const depths = [...Array.from({ length: copies }, (_, k) => (k + 1) * band), height]
  const threshold = gaps * 2 - 1 // gaps 0 → keep all, 1 → keep none

  const lines = []
  depths.forEach((d, k) => {
    const pts = copyAt(d)
    const own = makeEnvelope(x0, x1)
    raiseEnvelope(own, close(pts))

    const visible = pts.map(p => p.y >= Math.max(envelopeAt(env, p.x), envelopeAt(own, p.x)) - TOL)
    const runs = visibleRuns(pts, visible)
    const isBottom = k === depths.length - 1
    lines.push(...(isBottom ? runs : gate(runs, (x, y) => simplex2(x * gapScaleX, y * gapScaleY + 50) > threshold)))

    const [l, r] = extremes(pts)
    left.push(l)
    right.push(r)
    own.ys.forEach((y, j) => { if (y > env.ys[j]) env.ys[j] = y })
  })

  return [...lines, left, right]
}



export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = svg.print.margin

  const area = {
    x: border.left,
    y: border.top,
    w: trimWidth - border.left - border.right,
    h: trimHeight - border.top - border.bottom,
  }

  const view = c.view / 180 * Math.PI
  const squash = Math.sin(view)        // cut face, depth → screen y
  const sideHeight = mm(c.heightMm) * Math.cos(view)


  // RINGS

  const { angles, rings, bark } = buildRings({
    count: c.rings,
    radius: mm(c.diameterMm) / 2 - mm(c.barkMm),
    barkThickness: mm(c.barkMm),
    growth: c.growth,
    ecc: c.ecc,
    wobble: c.wobble,
    wobbleScale: c.wobbleScale,
    drift: c.drift,
    utils,
  })


  // PLACEMENT — centre the whole log (face + side) in the area

  const local = project(bark, angles, { x: 0, y: 0 }, squash)
  const minX = Math.min(...local.map(p => p.x)), maxX = Math.max(...local.map(p => p.x))
  const minY = Math.min(...local.map(p => p.y)), maxY = Math.max(...local.map(p => p.y))
  const pith = {
    x: area.x + area.w / 2 - (minX + maxX) / 2,
    y: area.y + (area.h - (maxY - minY + sideHeight)) / 2 - minY,
  }

  const ringLines = rings.map(ring => project(ring, angles, pith, squash))
  const barkLine = project(bark, angles, pith, squash)


  // SIDE

  const deg = Math.PI / 180
  const side = buildSide({
    angles,
    bark,
    pith,
    squash,
    height: sideHeight,
    band: mm(c.bandMm),
    twist: c.twistDeg * deg,
    breathe: c.breathe,
    heightScale: c.heightScale,
    slide: c.slideDeg * deg,
    slideScaleX: c.slideScaleX,
    slideScaleY: c.slideScaleY,
    gaps: c.gaps,
    gapScaleX: c.gapScaleX,
    gapScaleY: c.gapScaleY,
    utils,
  })


  // DRAWING

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  const pens = { rings: group('rings', svg.stage), bark: group('bark', svg.stage) }

  pens.rings.append(svg.path(toPathData(ringLines.map(close)), 'none', theme.black, mm(c.ringPenMm)))
  pens.bark.append(svg.path(toPathData([close(barkLine), ...side]), 'none', theme.black, mm(c.barkPenMm)))

  if (c.showTrim) svg.drawTrimBox()
}
