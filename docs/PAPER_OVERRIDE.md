# Paper override `[IMPLEMENTED]`

Change the paper size (and margins) of any print sketch from the control panel, without
touching its config. The same algorithm can then run on A6, A3, landscape, or a custom
size.

## Using it

Every sketch with a print contract (`container.print`) gets a collapsible **Paper** group
at the top of its controls:

| Control | Key | Notes |
|---|---|---|
| Format | `paperFormat` | `sketch` (the declared size, default), `a6`, `a5`, `a4`, `a3`, `custom` |
| Landscape | `paperLandscape` | Presets only. Defaults to the declared orientation |
| Width / Height (mm) | `paperWidth`, `paperHeight` | Only for `custom`. Default to the declared size |
| Margin top/right/bottom/left (mm) | `paperMarginTop` … `paperMarginLeft` | Only if the sketch declares `margin` |

### Format margins

A format can carry its own default margins in `PAPER_FORMATS` (`utils/paper.ts`), e.g.
A6 → `[6, 6, 9, 6]`. Picking a format in the panel sets the margin sliders to the
format's margins, or back to the sketch's declared margins if the format has none.
"Sketch default" restores the declared margins too. Custom leaves them alone. After
picking, the sliders are free to adjust. This only applies to sketches that declare `margin`.

Mechanism: select options can carry `sets: { key: value, … }` (`ControlOptionDefinition`).
When an option is picked in the panel, the control panel applies those values in the same
batch, so they land in the URL too. It's generic, but so far only the Paper format uses it.

These are ordinary per-sketch controls, so they behave like every other control:
- the URL holds them (`?sketch.<id>.paperFormat=a6`)
- they're embedded in PNG/SVG export metadata, so dropping an export back on the app
  restores the paper as well
- **Reset all** returns to the sketch's declared paper
- they are never randomised

The `paper*` key prefix is reserved. Don't use it for sketch controls.

## Declaring defaults

The sketch config stays the source of the defaults:

```ts
container: {
  print: { width: 148, height: 210, unit: 'mm', dpi: 25.4, bleed: 0, margin: [12, 12, 18, 12], target: 'svg' },
  padding: '3vmin',
},
```

`margin` is a number (uniform) or `[top, right, bottom, left]`, in the config's `unit`.
Declaring it is what adds the margin fields to the panel. Sketches without a `margin`
get paper size only, and `print.margin` is all zeros.

## Reading it in a sketch

```js
const { mm, trimWidth, trimHeight } = svg.print   // or canvas.print
const border = svg.print.margin                   // { top, right, bottom, left }, logical units
```

`print.margin` uses the same units as everything else on the contract: mm for SVG
(`dpi: 25.4, target: 'svg'`), px for canvas. Size the layout from `trimWidth` /
`trimHeight` minus the margins, never from hardcoded page dimensions. That is what
makes a sketch format-agnostic.

The behaviour is **re-layout, not scale**: values in mm (pen width, dot spacing, warp
amplitude) stay physical, and the drawing area changes. Scaling the whole drawing down
is intentionally not supported (it would crowd lines at a fixed pen width).

## How it works

- `utils/paper.ts`: `PAPER_FORMATS`, `paperControls(print)` (builds the group from the
  declared config) and `resolvePaperPrint(print, controls)` (declared config + controls
  → effective config, always in mm; bleed is converted, dpi/target are kept).
- `runtime/scopedProjectConfig.ts`: `normalizeScopedProjectConfig()` prepends the
  Paper group to each print sketch's controls.
- `runtime/projectBootstrap.ts`: print sketches get a mutable container config. Before
  each draw, `draw()` resolves the effective print config. When it changed (or on the
  first draw) it calls `layerManager.remount()`, which recreates the runtime, the
  container layout and the `SVG`/`Canvas` with the new contract.
- `utils/print.ts`: `PrintContractConfig.margin` → `PrintContract.margin`.

Not covered: projects using the `definition.init()` escape hatch, and project-level
`container.print` (no project uses one; the override is per sketch).
