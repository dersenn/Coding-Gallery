# hershey

Single-stroke (Hershey / EMS) SVG fonts → plottable polylines. Pure JS, no DOM.

## Files

- `index.js` — `parseFont`, `text`, `measure`, `wrap`
- `fonts.js` — `font(name)`: every font bundled, parsed + cached on first use (~2.7 MB raw into the importing sketch's chunk)
- `names.js` — `FONT_NAMES`, `fontLabel(name)`: names only, cheap (use in `project.config.ts`)
- `fonts/` — the SVG fonts, unchanged, + `OFL.txt`

## Use

```js
// one font, only that file in the bundle
import raw from '~/lib/hershey/fonts/HersheySans1.svg?raw'
import { parseFont, text } from '~/lib/hershey/index.js'
const f = parseFont(raw)               // module level: parse once

// or by name (bundles all fonts)
import { font } from '~/lib/hershey/fonts.js'
const f = font('EMSReadability')

// inside draw(), mm units
const lines = text(f, 'Hello World!', { x: 20, y: 40, size: 5 / f.capHeight }) // 5 mm caps
svg.path(toPathData(lines), 'none', theme.black, mm(0.3))
```

`text(font, str, opts)` → `Array<Array<{x,y}>>`, same shape as `on-lines/lib/textures.js`.

| opt | default | |
|---|---|---|
| `x`, `y` | 0 | `y` = baseline of the first line |
| `size` | 10 | em size (1000 font units → `size`) |
| `align` | `'left'` | `'center'`, `'right'` — around `x` |
| `width` | – | word-wrap to this width |
| `lineHeight` | 1.25 | em |
| `tracking` | 0 | em, between glyphs |
| `stretch` | 1 | horizontal scale (condensed < 1 < expanded) |
| `slant` | 0 | degrees, positive leans right |

`measure(font, str, { size, tracking, stretch })` → width of one line.
`wrap(font, str, maxWidth, opts)` → lines; keeps `\n`, never breaks words.

Font object: `name`, `unitsPerEm`, `ascent`, `descent`, `capHeight`, `xHeight` (em fractions; cap/x are measured, the file headers are placeholders), `glyphs: Map<char, { adv, strokes }>` (font units, y up).

## Notes

- Files use absolute `M L C Z` only; curves are flattened to 8 segments at parse time.
- No kerning in these files. Missing glyphs advance by the font default and draw nothing.
- Each glyph's strokes stay separate polylines — no joining across glyphs, no path ordering (the plot tool does that).
- Hershey "Med"/"Bold" and Gothic faces are drawn with several parallel strokes; the `1` faces are true single stroke.

## Licences

- **EMS fonts** (Sheldon B. Michaels, SVG conversion Windell H. Oskay / Evil Mad Scientist): SIL Open Font License 1.1, see `fonts/OFL.txt`. Derivatives keep the OFL; plots/documents made with them don't.
- **Hershey fonts**: free for any use provided the acknowledgements travel with the font data — they're in each file's `<metadata>`, so keep the files unmodified.

Source: copied from the iDraw/AxiDraw Hershey Text extension (`plot-tool/idraw-extension/idraw_deps/hta/svg_fonts`).
