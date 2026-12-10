import { shortcuts } from '~/utils/shortcuts'

// ─── Lines AB ────────────────────────────────────────────────────────────────
// Scratchpad for straight-line plotter sketches: collect { a, b } pairs in
// buildLines(), DRAWING just plots them.
// Starter content: two rails (left edge, bottom edge) split with divLength,
// point i on one rail joined to point i on the other → string-art envelope.
// Units: viewBox is in mm (print target svg @ 25.4 dpi).

// No svg group helper in utils/svg.ts yet — see `svg-group-helper` in
// UTILITY_GAP_BACKLOG.
function group(id, parent) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  g.setAttribute('id', id)
  parent.append(g)
  return g
}

/** Returns [{ a, b }, …]. */
function buildLines({ tl, tr, bl, br, count, utils, c }) {
  const { vLerp, divLength } = shortcuts(utils)

  // rail B is pulled from the bottom edge towards the top edge
  const railA = divLength(tl, bl, count, true)
  const railB = divLength(vLerp(bl, tl, c.lift), vLerp(br, tr, c.lift), count, true)

  return railA.map((a, i) => ({ a, b: railB[i] }))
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

  // LINES

  const lines = buildLines({ tl, tr, bl, br, count: c.count, utils, c })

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
