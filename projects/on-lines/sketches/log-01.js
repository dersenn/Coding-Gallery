import { shortcuts } from '~/utils/shortcuts'
import { gate, toPathData } from '../lib/textures.js'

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
// - side: the front part of the bark contour (its lower envelope on screen),
//   repeated downwards. A 2D noise field over the side (x across, depth down,
//   both in mm) pushes each copy up or down: where it pulls copies together
//   the side gets darker, where it spreads them it gets lighter. Gaps from
//   vertically stretched noise read as fissures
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

/**
 * Index runs of the closed contour that lie on its lower envelope (nothing of
 * the contour below them in their column). Exactly what stays visible when
 * the contour is extruded straight down.
 */
function lowerRuns(pts) {
  const n = pts.length
  const lowestAt = (x) => {
    let y = -Infinity
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n]
      if ((p.x <= x) !== (q.x <= x)) y = Math.max(y, p.y + (x - p.x) / (q.x - p.x) * (q.y - p.y))
    }
    return y
  }
  const visible = pts.map(p => p.y >= lowestAt(p.x) - 1e-6)

  // start at a hidden point so no run wraps around the seam
  const start = visible.indexOf(false)
  if (start < 0) return [pts.map((_, i) => i)]
  const runs = []
  let run = null
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n
    if (visible[i]) {
      if (!run) { run = []; runs.push(run) }
      run.push(i)
    } else run = null
  }
  return runs.filter(r => r.length > 1)
}

/**
 * The visible bark front, repeated downwards every `band` down to `height`.
 * Copy at depth d is shifted by offset · noise(x, d), so neighbouring copies
 * move together and the spacing breathes. The offset fades in below the rim
 * and out towards the bottom edge (over `fade`), so the first and last copies
 * follow the outline. Clamped as a safety: below half their depth (clear of
 * the rim) and above the bottom edge, which is drawn clean.
 * Gaps come from noise stretched vertically.
 */
function buildSide({ contour, height, band, offset, offsetScaleX, offsetScaleY, gaps, gapScaleX, gapScaleY, utils }) {
  const { simplex2 } = shortcuts(utils)
  const runs = lowerRuns(contour).map(run => run.map(i => contour[i]))
  const shift = (run, dy) => run.map(p => ({ x: p.x, y: p.y + dy(p) }))

  const copies = Math.floor(height / band - 0.5)
  const fade = Math.min(offset * 3, height / 2)
  const smooth = t => t * t * (3 - 2 * t)
  const taper = d => fade > 0 ? smooth(Math.min(1, d / fade, (height - d) / fade)) : 0
  const threshold = gaps * 2 - 1 // gaps 0 → keep all, 1 → keep none
  const lines = []
  for (let k = 1; k <= copies; k++) {
    const d = k * band
    const amp = offset * taper(d)
    const dy = p => Math.min(height, Math.max(d * 0.5, d + amp * simplex2(p.x * offsetScaleX, d * offsetScaleY + 200)))
    const wobbled = runs.map(run => shift(run, dy))
    lines.push(...gate(wobbled, (x, y) => simplex2(x * gapScaleX, y * gapScaleY + 50) > threshold))
  }

  // bottom edge and silhouettes
  lines.push(...runs.map(run => shift(run, () => height)))
  const xs = contour.map(p => p.x)
  ;[contour[xs.indexOf(Math.min(...xs))], contour[xs.indexOf(Math.max(...xs))]].forEach(p => {
    lines.push([p, { x: p.x, y: p.y + height }])
  })

  return lines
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

  const side = buildSide({
    contour: barkLine,
    height: sideHeight,
    band: mm(c.bandMm),
    offset: mm(c.offsetMm),
    offsetScaleX: c.offsetScaleX,
    offsetScaleY: c.offsetScaleY,
    gaps: c.gaps,
    gapScaleX: c.gapScaleX,
    gapScaleY: c.gapScaleY,
    utils,
  })


  // DRAWING

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  const close = pts => [...pts, pts[0]]
  const pens = { rings: group('rings', svg.stage), bark: group('bark', svg.stage) }

  pens.rings.append(svg.path(toPathData(ringLines.map(close)), 'none', theme.black, mm(c.ringPenMm)))
  pens.bark.append(svg.path(toPathData([close(barkLine), ...side]), 'none', theme.black, mm(c.barkPenMm)))

  if (c.showTrim) svg.drawTrimBox()
}
