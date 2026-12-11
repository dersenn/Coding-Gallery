import { text, measure } from '~/lib/hershey/index.js'
import { font as loadFont } from '~/lib/hershey/fonts.js'
import { toPathData } from '../lib/textures.js'

// ─── Hershey Card ────────────────────────────────────────────────────────────
// A6 greeting card: one word per line, centred on the page. Each line has its
// own font and pen width (controls line1…line5; more words cycle the slots).
// Text comes from the `text` control; whitespace splits words / lines.
// Size is a cap height in mm; a word too wide for the box shrinks to fit.
// Units: viewBox is in mm (print target svg @ 25.4 dpi).

const SLOTS = 5

// No svg group helper in utils/svg.ts yet — candidate for UTILITY_GAP_BACKLOG.
function group(id, parent) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  g.setAttribute('id', id)
  parent.append(g)
  return g
}

/** One entry per word, centred vertically in the box (minus the optical lift). → [{ word, penMm, lines }] */
function buildLines(words, box, c) {
  const total = (words.length - 1) * c.leadingMm + c.capMm
  // opticalMm lifts the block above geometric centre
  let baseline = box.y + (box.h - total) / 2 + c.capMm - c.opticalMm

  return words.map((word, i) => {
    const slot = (i % SLOTS) + 1
    const f = loadFont(c[`line${slot}Font`])
    let size = c.capMm / f.capHeight
    const w = measure(f, word, { size })
    if (w > box.w) size *= box.w / w

    const lines = text(f, word, { x: box.x + box.w / 2, y: baseline, size, align: 'center' })
    baseline += c.leadingMm
    return { word, penMm: c[`line${slot}PenMm`], lines }
  })
}



export function draw(context) {
  const { svg, theme, controls: c } = context
  if (!svg?.print) return

  const { mm, trimWidth, trimHeight } = svg.print

  const border = svg.print.margin
  const box = {
    x: border.left,
    y: border.top,
    w: trimWidth - border.left - border.right,
    h: trimHeight - border.top - border.bottom,
  }
  const words = c.text.trim().split(/\s+/).filter(Boolean)


  if (!words.length) return


  // BUILD

  const lines = buildLines(words, box, c)


  // LAYERS — one <g> per line, so each can go on its own pen

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white


  // DRAWING

  lines.forEach(({ word, penMm, lines }, i) => {
    if (!lines.length) return
    const g = group(`line-${i + 1}-${word}`, svg.stage)
    g.setAttribute('fill', 'none')
    g.setAttribute('stroke-linecap', 'round')
    g.setAttribute('stroke-linejoin', 'round')
    g.append(svg.path(toPathData(lines), 'none', theme.black, mm(penMm)))
  })

  if (c.showTrim) svg.drawTrimBox()
}
