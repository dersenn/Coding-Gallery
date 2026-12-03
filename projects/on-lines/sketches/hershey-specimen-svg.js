import { text } from '~/lib/hershey/index.js'
import { font as loadFont } from '~/lib/hershey/fonts.js'
import { FONT_NAMES, fontLabel } from '~/lib/hershey/names.js'
import { toPathData } from '../lib/textures.js'

// ─── Hershey Specimen ────────────────────────────────────────────────────────
// Demo for ~/lib/hershey: single-stroke type as plottable polylines.
// Specimen = one font (title, charset, styling, sizes, paragraph, accents)
// Catalog  = every bundled font, one line each, in itself.
// Specimen sizes are cap heights in mm (size = cap / font.capHeight). The
// catalog uses one em size for all fonts instead: swash and script caps are
// tall, so cap-matching would shrink exactly those fonts.
// Units: viewBox is in mm (print target svg @ 25.4 dpi).

const PANGRAM = 'The quick brown fox jumps over the lazy dog.'
const PARAGRAPH = 'Single-stroke fonts draw each letter as a centre line rather than an outline, so a pen plotter traces it once. ' +
  'The Hershey fonts were made in 1967 by Allen V. Hershey at the U.S. Naval Weapons Laboratory; ' +
  'the EMS fonts are later single-line interpretations by Evil Mad Scientist, mostly derived from open outline fonts.'
const CHARSET = [
  ' !"#$%&\'()*+,-./0123456789:;<=>?',
  '@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_',
  '`abcdefghijklmnopqrstuvwxyz{|}~',
]
const ACCENTS = 'áàâäãåçéèêëíìîïñóòôöõúùûüÿ ÄÖÜ ß € « »'

// No svg group helper in utils/svg.ts yet — candidate for UTILITY_GAP_BACKLOG.
function group(id, parent) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  g.setAttribute('id', id)
  parent.append(g)
  return g
}

/** Specimen blocks for one font, stacked top to bottom. → [{ id, lines }] */
function buildSpecimen(name, box, style, align) {
  const f = loadFont(name)
  const blocks = []
  const size = cap => cap / f.capHeight
  let y = box.y

  /** add a block whose first baseline sits `cap` below the cursor, then move on by `after` */
  const add = (id, str, cap, after, opts = {}) => {
    y += cap
    blocks.push({ id, lines: text(f, str, { x: box.x, y, size: size(cap), ...style, ...opts }) })
    y += after
  }

  add('title', fontLabel(name), 14, 6)
  add('hello', 'Hello World!', 8, 12)

  CHARSET.forEach((row, i) => add(`charset-${i}`, row, 3.5, 3))
  y += 6

  add('style-slant', `Slant 12°: ${PANGRAM}`, 3.5, 3, { slant: 12 })
  add('style-expanded', 'Expanded 1.4: AaBbCcDdEe', 3.5, 3, { stretch: 1.4 })
  add('style-condensed', `Condensed 0.7: ${PANGRAM}`, 3.5, 3, { stretch: 0.7 })
  add('style-tracked', 'Tracking 0.2: AaBbCcDdEe', 3.5, 9, { tracking: 0.2 })

  ;[10, 7, 5, 4, 3, 2.5, 2].forEach(cap => add(`size-${cap}`, `${cap} mm: Hamburgefonstiv`, cap, cap * 0.6))
  y += 6

  const paraCap = 3
  const para = text(f, PARAGRAPH, {
    x: align === 'center' ? box.x + box.w / 2 : align === 'right' ? box.x + box.w : box.x,
    y: y + paraCap,
    size: size(paraCap),
    width: box.w,
    align,
    lineHeight: 2.2 * f.capHeight, // leading = 2.2 × cap
    ...style,
  })
  blocks.push({ id: 'paragraph', lines: para })
  y = Math.max(y, ...para.flat().map(p => p.y)) + 8

  add('accents', ACCENTS, 3.5, 0)
  return blocks
}

/** One line per bundled font, spread over the box height. → [{ id, lines }] */
function buildCatalog(box, style, size) {
  const step = box.h / FONT_NAMES.length
  return FONT_NAMES.map((name, i) => {
    const f = loadFont(name)
    return {
      id: `font-${name}`,
      lines: text(f, `${fontLabel(name)} — ${PANGRAM}`, {
        x: box.x,
        y: box.y + (i + 0.75) * step,
        size,
        ...style,
      }),
    }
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
  const style = { slant: c.slant, stretch: c.stretch, tracking: c.tracking }


  // BUILD

  const blocks = c.mode === 'catalog'
    ? buildCatalog(box, style, c.catalogSize)
    : buildSpecimen(c.font, box, style, c.align)


  // LAYERS — everything on pen-1, one <g> per block

  // Paper colour via CSS, not a <rect> (it would be plotted).
  svg.stage.style.background = theme.white

  const pen = group('pen-1', svg.stage)
  pen.setAttribute('fill', 'none')
  pen.setAttribute('stroke-linecap', 'round')
  pen.setAttribute('stroke-linejoin', 'round')


  // DRAWING

  blocks.forEach(({ id, lines }) => {
    if (!lines.length) return
    group(id, pen).append(svg.path(toPathData(lines), 'none', theme.black, mm(c.penMm)))
  })

  if (c.showTrim) svg.drawTrimBox()
}
