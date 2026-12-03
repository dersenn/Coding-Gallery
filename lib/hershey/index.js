// ─── Hershey / EMS single-stroke fonts ───────────────────────────────────────
// Parse SVG fonts (Evil Mad Scientist's Hershey + EMS sets) and lay out text
// as polylines for the plotter. No DOM, no framework imports.
//
// Conventions (same as on-lines/lib/textures.js)
// - Output is polylines: Array<Array<{x,y}>>, in the caller's units (mm on our
//   print sheets), y down.
// - `size` is the em size, like CSS font-size: size 10 → 1000 font units = 10 mm.
//   Caps in these fonts are ~0.6–0.7 em; use font.capHeight to size by caps
//   (size = capMm / font.capHeight).
// - `y` is the baseline of the first line.
//
// Fonts are plain strings (the .svg file). Load one with Vite's ?raw:
//   import raw from '~/lib/hershey/fonts/EMSReadability.svg?raw'
//   const font = parseFont(raw)
// or pick by name via ./fonts.js (bundles all of them).

/** Bezier segments are flattened to this many lines at parse time. */
const CURVE_STEPS = 8

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

const decode = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return ENTITIES[e] ?? m
  return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))
})

const attrs = s => Object.fromEntries([...s.matchAll(/([\w:-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]))

/**
 * Path data → polylines (font units, y up). The files only use absolute
 * M / L / C / Z, so that's all this reads.
 */
function parsePath(d) {
  const tokens = d.match(/[MLCZ]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []
  const lines = []
  let line = null
  let cmd = null
  let i = 0
  const num = () => parseFloat(tokens[i++])
  const last = () => line[line.length - 1]

  while (i < tokens.length) {
    if (/[MLCZ]/i.test(tokens[i])) cmd = tokens[i++].toUpperCase()

    if (cmd === 'M') {
      line = [{ x: num(), y: num() }]
      lines.push(line)
      cmd = 'L' // further pairs after M are line-tos
    } else if (cmd === 'L') {
      line.push({ x: num(), y: num() })
    } else if (cmd === 'C') {
      const p0 = last()
      const c1 = { x: num(), y: num() }
      const c2 = { x: num(), y: num() }
      const p3 = { x: num(), y: num() }
      for (let s = 1; s <= CURVE_STEPS; s++) {
        const t = s / CURVE_STEPS, u = 1 - t
        const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t
        line.push({ x: a * p0.x + b * c1.x + c * c2.x + e * p3.x, y: a * p0.y + b * c1.y + c * c2.y + e * p3.y })
      }
    } else if (cmd === 'Z') {
      if (line) line.push({ ...line[0] })
      cmd = null
    } else {
      i++ // unknown token, skip
    }
  }
  return lines.filter(l => l.length > 1)
}

/** Highest point of a glyph (font units), or null. */
const glyphTop = g => g?.strokes.length ? Math.max(...g.strokes.flat().map(p => p.y)) : null

/** Median glyph top over `chars` — robust against swashes and odd glyphs. */
function medianTop(glyphs, chars, fallback) {
  const tops = [...chars].map(ch => glyphTop(glyphs.get(ch))).filter(t => t != null).sort((a, b) => a - b)
  return tops.length ? tops[tops.length >> 1] : fallback
}

/**
 * Parse an SVG font file.
 * → { name, unitsPerEm, ascent, descent, capHeight, xHeight, glyphs: Map<char, { adv, strokes }>, missingAdv }
 *   capHeight / xHeight are measured (median top of A–Z / flat-topped lowercase),
 *   as fractions of the em — the values in the files' headers are placeholders.
 *   Swash and script caps make capHeight large in some fonts; that's real.
 */
export function parseFont(raw) {
  const fontTag = attrs(raw.match(/<font\b([^>]*)>/)?.[1] ?? '')
  const face = attrs(raw.match(/<font-face\b([^>]*)>/)?.[1] ?? '')
  const missing = attrs(raw.match(/<missing-glyph\b([^>]*)>/)?.[1] ?? '')

  const defaultAdv = parseFloat(fontTag['horiz-adv-x'] ?? 500)
  const unitsPerEm = parseFloat(face['units-per-em'] ?? 1000)

  const glyphs = new Map()
  for (const m of raw.matchAll(/<glyph\b([^>]*)>/g)) {
    const a = attrs(m[1])
    if (a.unicode == null) continue
    const char = decode(a.unicode)
    if ([...char].length !== 1) continue // no ligatures
    glyphs.set(char, {
      adv: parseFloat(a['horiz-adv-x'] ?? defaultAdv),
      strokes: a.d ? parsePath(a.d) : [],
    })
  }

  return {
    name: face['font-family'] ?? fontTag.id ?? 'unknown',
    unitsPerEm,
    ascent: parseFloat(face.ascent ?? 800) / unitsPerEm,
    descent: parseFloat(face.descent ?? -200) / unitsPerEm,
    capHeight: medianTop(glyphs, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 700) / unitsPerEm,
    xHeight: medianTop(glyphs, 'acemnorsuvwxz', 450) / unitsPerEm,
    glyphs,
    missingAdv: parseFloat(missing['horiz-adv-x'] ?? defaultAdv),
  }
}

/** Advance of one char in em (missing chars advance, but draw nothing). */
const advance = (font, ch) => (font.glyphs.get(ch)?.adv ?? font.missingAdv) / font.unitsPerEm

/**
 * Width of a single line, in caller units.
 * opts: size, tracking (em, added between glyphs), stretch (horizontal scale)
 */
export function measure(font, str, { size = 10, tracking = 0, stretch = 1 } = {}) {
  const chars = [...str]
  if (!chars.length) return 0
  const em = chars.reduce((w, ch) => w + advance(font, ch) * stretch, 0) + tracking * (chars.length - 1)
  return em * size
}

/**
 * Greedy word wrap → lines. Respects explicit '\n'. A word wider than
 * maxWidth gets a line of its own (not broken).
 */
export function wrap(font, str, maxWidth, opts = {}) {
  const out = []
  str.split('\n').forEach(para => {
    let line = ''
    para.split(/ +/).forEach(word => {
      const next = line ? `${line} ${word}` : word
      if (line && measure(font, next, opts) > maxWidth) {
        out.push(line)
        line = word
      } else {
        line = next
      }
    })
    out.push(line)
  })
  return out
}

/**
 * Text → polylines.
 * opts:
 *   x, y        position; y = baseline of the first line
 *   size        em size (default 10)
 *   align       'left' | 'center' | 'right', relative to x
 *   width       if set, word-wrap to this width
 *   lineHeight  in em (default 1.25)
 *   tracking    letter spacing in em (default 0)
 *   stretch     horizontal scale: < 1 condensed, > 1 expanded (default 1)
 *   slant       oblique angle in degrees, positive leans right (default 0)
 */
export function text(font, str, opts = {}) {
  const {
    x = 0, y = 0, size = 10, align = 'left', width,
    lineHeight = 1.25, tracking = 0, stretch = 1, slant = 0,
  } = opts
  const metricOpts = { size, tracking, stretch }
  const lines = width ? wrap(font, str, width, metricOpts) : str.split('\n')
  const k = size / font.unitsPerEm
  const shear = Math.tan(slant * Math.PI / 180)
  const out = []

  lines.forEach((line, li) => {
    const baseline = y + li * lineHeight * size
    const w = measure(font, line, metricOpts)
    let penX = x - (align === 'center' ? w / 2 : align === 'right' ? w : 0)

    for (const ch of line) {
      const g = font.glyphs.get(ch)
      g?.strokes.forEach(stroke => {
        out.push(stroke.map(p => ({
          x: penX + (p.x * stretch + p.y * shear) * k,
          y: baseline - p.y * k,
        })))
      })
      penX += (advance(font, ch) * stretch + tracking) * size
    }
  })
  return out
}
