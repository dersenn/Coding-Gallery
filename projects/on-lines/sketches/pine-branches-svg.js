import { Path } from '~/types/project'
import { shortcuts } from '~/utils/shortcuts'

// ─── Pine Branches ───────────────────────────────────────────────────────────
// Dense close-up of pine branches for a plotted card. Stacked layers of
// branches (back → front); each branch is a noise-bent stem with fascicles of
// slightly curved needles sweeping towards the tip, shortening near the end.
// Colour by depth: back layers dark green, front light green. Front layers get
// yellow / white highlights where a light-noise field is high.
// Occlusion: each branch has a soft "body" (discs along the stem, sized from
// its needle fan); needles of lower layers are cut where a higher body sits.
// Needles are sampled at RES mm, so cuts are quantised to that.
// Plot order = group order: dark → mid → light → yellow → white.
// Units: viewBox is in mm (print target svg @ 25.4 dpi).

const PENS = [
  { id: 'green-dark', color: 'colorDark' },
  { id: 'green-mid', color: 'colorMid' },
  { id: 'green-light', color: 'colorLight' },
  { id: 'yellow', color: 'colorYellow' },
  { id: 'white', color: 'colorWhite' },
]

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

// No svg group helper in utils/svg.ts yet — candidate for UTILITY_GAP_BACKLOG.
function group(id, parent) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  g.setAttribute('id', id)
  parent.append(g)
  return g
}

/**
 * Stem through a random anchor in the frame: nodes every `nodeStep` mm,
 * heading drifts with signed noise `curl`. Needle length tapers to the tip.
 */
function buildBranch({ layer, frame, length, angle, curl, bend, nodeStep, needleLen, tipTaper, rnd, v }) {
  const anchor = v(frame.x + rnd() * frame.w, frame.y + rnd() * frame.h)
  const back = length * (0.2 + rnd() * 0.6)
  let p = v(anchor.x - Math.cos(angle) * back, anchor.y - Math.sin(angle) * back)
  let a = angle

  const n = Math.max(1, Math.round(length / nodeStep))
  const nodes = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    nodes.push({ p, angle: a, t, len: needleLen * (1 - tipTaper * smoothstep(0.55, 1, t)) })
    a += curl(p.x, p.y) * bend * nodeStep
    p = v(p.x + Math.cos(a) * nodeStep, p.y + Math.sin(a) * nodeStep)
  }
  return { layer, nodes }
}

/** One needle as a sampled arc: starts at `angle`, turns by `turn` over its length. */
function needlePts(base, angle, len, turn, res, v) {
  const n = Math.max(2, Math.ceil(len / res))
  const step = len / n
  const pts = [base]
  let p = base
  for (let i = 1; i <= n; i++) {
    const a = angle + turn * (i / n)
    p = v(p.x + Math.cos(a) * step, p.y + Math.sin(a) * step)
    pts.push(p)
  }
  return pts
}

/** Needles of one branch: `perNode` per node, random side, sweeping forward, curving back to the stem direction. */
function buildNeedles(branch, { perNode, keep, sweep, sweepJitter, lenJitter, curve, res, rnd, rndRange, v }) {
  const needles = []
  branch.nodes.forEach(node => {
    for (let k = 0; k < perNode; k++) {
      if (rnd() > keep) continue
      const side = rnd() < 0.5 ? -1 : 1
      const sw = sweep * (1 - 0.4 * node.t) * (1 + rndRange(-sweepJitter, sweepJitter))
      const len = node.len * (1 + rndRange(-lenJitter, lenJitter))
      needles.push(needlePts(node.p, node.angle + side * sw, len, -side * curve, res, v))
    }
  })
  return needles
}

// No spatial hash in utils — candidate for UTILITY_GAP_BACKLOG.
/** Disc occluder, bucketed: a disc goes into every bucket its bbox touches. */
function makeOccluder(cell) {
  const buckets = new Map()
  const key = (i, j) => `${i},${j}`
  return {
    add(c, r, layer) {
      const disc = { x: c.x, y: c.y, r2: r * r, layer }
      for (let i = Math.floor((c.x - r) / cell); i <= Math.floor((c.x + r) / cell); i++) {
        for (let j = Math.floor((c.y - r) / cell); j <= Math.floor((c.y + r) / cell); j++) {
          const k = key(i, j)
          if (!buckets.has(k)) buckets.set(k, [])
          buckets.get(k).push(disc)
        }
      }
    },
    /** Is `p` under a disc of a layer above `layer`? */
    hides(p, layer) {
      const list = buckets.get(key(Math.floor(p.x / cell), Math.floor(p.y / cell)))
      return !!list && list.some(d => d.layer > layer && (p.x - d.x) ** 2 + (p.y - d.y) ** 2 < d.r2)
    },
  }
}

/** Split a sampled polyline into its visible runs, dropping crumbs shorter than `minLen`. */
function visibleRuns(pts, isVisible, minLen) {
  const runs = []
  let run = []
  pts.forEach(p => {
    if (isVisible(p)) return run.push(p)
    if (run.length > 1) runs.push(run)
    run = []
  })
  if (run.length > 1) runs.push(run)
  const length = (r) => r.reduce((s, p, i) => (i ? s + Math.hypot(p.x - r[i - 1].x, p.y - r[i - 1].y) : 0), 0)
  return runs.filter(r => length(r) >= minLen)
}



export function draw(context) {
  const { svg, utils, controls: c } = context
  const { v, rnd, rndRange, rad, simplex2, noiseField } = shortcuts(utils)
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = svg.print.margin
  const frame = {
    x: border.left,
    y: border.top,
    w: trimWidth - border.left - border.right,
    h: trimHeight - border.top - border.bottom,
  }

  const RES = mm(0.4)      // needle sampling = occlusion resolution
  const MIN_RUN = mm(0.8)  // shorter visible pieces are dropped
  const sweep = rad(c.sweepDeg)

  // layer → green pen, layers split evenly across the greens in use
  // (2 greens: dark + light, 1 green: dark only)
  const GREENS = { 1: ['green-dark'], 2: ['green-dark', 'green-light'], 3: ['green-dark', 'green-mid', 'green-light'] }[c.greens]
  const greenPen = (layer) => GREENS[Math.min(GREENS.length - 1, Math.floor(layer * GREENS.length / c.layers))]


  // NOISE

  const curl = noiseField(simplex2, { frequency: c.bendScale, signed: true })
  const light = noiseField(simplex2, { frequency: c.hlScale, octaves: 2 })


  // BRANCHES — back → front

  const branches = []
  for (let layer = 0; layer < c.layers; layer++) {
    for (let i = 0; i < c.branches; i++) {
      branches.push(buildBranch({
        layer,
        frame,
        length: mm(rndRange(c.lenMinMm, c.lenMaxMm)),
        angle: rad(c.flowDeg + rndRange(-c.spreadDeg, c.spreadDeg)),
        curl,
        bend: rad(c.bendDeg) / mm(10),
        nodeStep: mm(c.nodeMm),
        needleLen: mm(c.needleMm),
        tipTaper: c.tipTaper,
        rnd,
        v,
      }))
    }
  }


  // BODIES — discs along each stem, centred a bit forward in the needle fan

  const occ = makeOccluder(mm(4))
  branches.forEach(({ layer, nodes }) => {
    if (layer === 0) return // nothing below to hide
    nodes.forEach((node, i) => {
      if (i % 2) return
      const fwd = node.len * Math.cos(sweep) * 0.5
      const centre = v(node.p.x + Math.cos(node.angle) * fwd, node.p.y + Math.sin(node.angle) * fwd)
      occ.add(centre, node.len * Math.sin(sweep) * c.cover, layer)
    })
  })


  // NEEDLES — coloured by layer, front layers lit by the light field

  const strokes = [] // { pen, layer, pts }
  branches.forEach(branch => {
    const { layer } = branch
    const depth = c.layers > 1 ? layer / (c.layers - 1) : 1
    const front = layer >= c.layers - c.hlLayers
    const green = greenPen(layer)

    const needles = buildNeedles(branch, {
      perNode: c.perNode,
      keep: 1 - c.backThin * (1 - depth),
      sweep,
      sweepJitter: c.sweepJitter,
      lenJitter: c.lenJitter,
      curve: rad(c.curveDeg),
      res: RES,
      rnd,
      rndRange,
      v,
    })

    needles.forEach(pts => {
      const tip = pts[pts.length - 1]
      const lit = front && light(tip.x + 500, tip.y) + rndRange(-0.15, 0.15) > 1 - c.hlAmount
      if (!lit) return strokes.push({ pen: green, layer, pts })

      const hl = rnd() < c.whiteShare ? 'white' : 'yellow'
      const split = Math.floor((pts.length - 1) * (1 - c.hlPortion))
      if (split > 0) strokes.push({ pen: green, layer, pts: pts.slice(0, split + 1) })
      strokes.push({ pen: hl, layer, pts: pts.slice(split) })
    })

    if (c.showStems) strokes.push({ pen: green, layer, pts: branch.nodes.map(n => n.p) })
  })


  // OCCLUSION + FRAME CLIP

  const inFrame = (p) => p.x >= frame.x && p.x <= frame.x + frame.w && p.y >= frame.y && p.y <= frame.y + frame.h
  const lines = strokes.flatMap(({ pen, layer, pts }) =>
    visibleRuns(pts, p => inFrame(p) && !(c.occlude && occ.hides(p, layer)), MIN_RUN).map(run => ({ pen, pts: run }))
  )


  // DRAWING — one group per pen, back layers first within each

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = c.paperColor

  const penW = mm(c.penMm)

  PENS.forEach(({ id, color }) => {
    const mine = lines.filter(line => line.pen === id)
    if (!mine.length) return
    const stroke = c[color]
    const pen = group(id, svg.stage)
    pen.setAttribute('fill', 'none')
    pen.setAttribute('stroke', stroke)
    pen.setAttribute('stroke-width', penW)
    pen.setAttribute('stroke-linecap', 'round')
    pen.setAttribute('stroke-linejoin', 'round')
    if (c.overprint) pen.style.mixBlendMode = 'multiply' // preview only (Pitt); Posca is opaque

    mine.forEach(({ pts }) => {
      pen.append(svg.path(new Path(pts).buildPolygon(false), 'none', stroke, penW))
    })
  })

  if (c.showTrim) svg.drawTrimBox()
}
