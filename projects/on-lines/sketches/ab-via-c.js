import { shortcuts } from '~/utils/shortcuts'

// ─── AB via C ───────────────────────────────────────────────────────────────
// Rail A runs down the left edge, rail B down the right edge, rail C down the
// middle (shorter, vertically centred). Each split into n random segments
// (divLength, randomGaps).
// Neighbouring rails form n quads per pair (A1 C1 C2 A2, A2 C2 C3 A3 …, same
// for C/B). Each quad is filled with x lines lerped between its edges A_i C_i
// and A_i+1 C_i+1, starting on the first edge; x is random per quad.
// Quad outlines aren't drawn (only the edges the fill lands on).
// Units: viewBox is in mm (print target svg @ 25.4 dpi).

// No svg group helper in utils/svg.ts yet — see `svg-group-helper` in
// UTILITY_GAP_BACKLOG.
function group(id, parent) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  g.setAttribute('id', id)
  parent.append(g)
  return g
}

/**
 * Rails A (left edge), B (right edge) and C (centre, shorter, vertically
 * centred), each split into n random segments.
 */
function buildRails({ tl, tr, bl, br, segments, cLength, utils }) {
  const { divLength, vMid, vLerp } = shortcuts(utils)
  // shortest segment: 30 % of the average one, so it scales with n
  const opts = { includeEndpoints: true, mode: 'randomGaps', minSegmentRatio: 0.3 / segments }

  // C: centre line, shortened from both ends by (1 - cLength) / 2
  const top = vMid(tl, tr)
  const bottom = vMid(bl, br)
  const inset = (1 - cLength) / 2
  const cTop = vLerp(top, bottom, inset)
  const cBottom = vLerp(bottom, top, inset)

  return {
    railA: divLength(tl, bl, segments, opts),
    railB: divLength(tr, br, segments, opts),
    railC: divLength(cTop, cBottom, segments, opts),
  }
}

/**
 * Quads between two neighbouring rails, one per segment, each with its own
 * line count. Returns [{ pts: [l0, r0, r1, l1], count }, …].
 */
function buildQuads(left, right, linesMin, linesMax, utils) {
  const { rndInt } = shortcuts(utils)
  return left.slice(0, -1).map((l0, i) => ({
    pts: [l0, right[i], right[i + 1], left[i + 1]],
    count: rndInt(linesMin, linesMax),
    last: i === left.length - 2,
  }))
}

/**
 * Fill lines of one quad: `count` lines evenly lerped between edge l0→r0 and
 * edge l1→r1. The first edge is drawn, the second belongs to the next quad,
 * except for the last quad, which closes the stack.
 */
function fillLines({ pts: [l0, r0, r1, l1], count, last }, utils) {
  const { divLength } = shortcuts(utils)
  const lefts = divLength(l0, l1, count, true)
  const rights = divLength(r0, r1, count, true)
  const lines = lefts.map((a, i) => ({ a, b: rights[i] }))
  return last ? lines : lines.slice(0, -1)
}

export function draw(context) {
  const { svg, theme, utils, controls: c } = context
  const { v } = shortcuts(utils)
  if (!svg) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = svg.print.margin

  // AREA

  const tl = v(border.left, border.top)
  const tr = v(trimWidth - border.right, border.top)
  const bl = v(border.left, trimHeight - border.bottom)
  const br = v(trimWidth - border.right, trimHeight - border.bottom)

  // RAILS

  const { railA, railB, railC } = buildRails({ tl, tr, bl, br, segments: c.segments, cLength: c.cLength, utils })

  // QUADS — between neighbouring rails, left → right

  const rails = [railA, railC, railB]
  const quads = rails.slice(0, -1).flatMap((left, r) =>
    buildQuads(left, rails[r + 1], c.linesMin, c.linesMax, utils)
  )

  // FILLS

  const lines = quads.flatMap(quad => fillLines(quad, utils))

  // DRAWING — one group per pen

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  const stroke = theme.black
  const penW = mm(c.penMm)

  const pen = group('pen-1', svg.stage)
  pen.setAttribute('fill', 'none')
  pen.setAttribute('stroke-linecap', 'round')

  lines.forEach(({ a, b }) => pen.append(svg.line(a, b, stroke, penW)))

  if (c.showTrim) svg.drawTrimBox()
}
