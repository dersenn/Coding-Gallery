import type {
  ProjectActionDefinition,
  ProjectControlDefinition,
  ProjectDefinition,
  ProjectSketchDefinition
} from '~/types/project'
import { PRESETS } from './lib/texture-presets.js'
import { FONT_NAMES, fontLabel } from '~/lib/hershey/names.js'

const GRID_LATTICE_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'grid',
    label: 'Grid',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'cols', label: 'Cols', type: 'slider', default: 40, min: 2, max: 240, step: 1 },
      { key: 'rows', label: 'Rows', type: 'slider', default: 60, min: 2, max: 360, step: 1 },
    ]
  },
  {
    id: 'lines',
    label: 'Lines',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      {
        key: 'lineMode',
        label: 'Lines',
        type: 'select',
        default: 'mid',
        options: [
          { label: 'Mid (vertical)', value: 'mid' },
          { label: 'Lattice rows', value: 'rows' },
          { label: 'Lattice cols', value: 'cols' },
          { label: 'Lattice grid', value: 'grid' },
        ]
      },
      { key: 'noiseGate', label: 'Noise gate', type: 'slider', default: 0, min: 0, max: 1, step: 0.01 },
      { key: 'occlude', label: 'Occlusion (hide folded-under lines)', type: 'toggle', default: false },
      {
        key: 'depth',
        label: 'Stacking',
        type: 'select',
        default: 'auto',
        visibleWhenSelectKey: 'occlude',
        visibleWhenSelectValue: true,
        options: [
          { label: 'Auto (from warp scale X/Y)', value: 'auto' },
          { label: 'Rows (like canvas)', value: 'rows' },
          { label: 'Columns', value: 'cols' },
        ]
      },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 0.3, min: 0.05, max: 8, step: 0.05 },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
  {
    id: 'warp',
    label: 'Warp',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'warpAmpMm', label: 'Warp amp (mm)', type: 'slider', default: 9, min: 0, max: 80, step: 1 },
      { key: 'warpScale', label: 'Warp scale (1/mm)', type: 'slider', default: 0.035, min: 0.002, max: 0.24, step: 0.001 },
      { key: 'warpScaleX', label: 'Warp scale X', type: 'slider', default: 1, min: 0.2, max: 5, step: 0.05 },
      { key: 'warpScaleY', label: 'Warp scale Y', type: 'slider', default: 1, min: 0.2, max: 5, step: 0.05 },
      { key: 'octaves', label: 'Octaves', type: 'slider', default: 1, min: 1, max: 6, step: 1 },
      { key: 'lacunarity', label: 'Lacunarity', type: 'slider', default: 2.0, min: 1.2, max: 4.0, step: 0.1, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
      { key: 'persistence', label: 'Persistence', type: 'slider', default: 0.5, min: 0.1, max: 0.95, step: 0.05, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] }
    ]
  },
  {
    id: 'pin',
    label: 'Pinning',
    type: 'group',
    collapsible: true,
    defaultOpen: false,
    controls: [
      { key: 'pinEdges', label: 'Pin edges', type: 'toggle', default: false },
      { key: 'pinFalloff', label: 'Pin falloff', type: 'slider', default: 20, min: 0, max: 80, step: 1 },
    ]
  }
]

const PATCHWORK_LINES_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'patterns',
    label: 'Patterns',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'divisions', label: 'Cells (short side)', type: 'slider', default: 15, min: 3, max: 40, step: 1 },
      { key: 'shufflePatterns', label: 'Shuffle patterns', type: 'toggle', default: false },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 0.3, min: 0.05, max: 1.5, step: 0.05 },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
  {
    id: 'noise',
    label: 'Noise Sample',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'sampleMultiplier', label: 'Sample multiplier', type: 'slider', default: 2, min: 0, max: 10, step: 1, randomize: true },
      { key: 'scale', label: 'Scale (1/mm)', type: 'slider', default: 0.005, min: 0.0005, max: 0.02, step: 0.0005, randomize: true },
      { key: 'offset', label: 'Offset', type: 'slider', default: 1000, min: 1000, max: 10000, step: 1000, randomize: true },
      { key: 'stretchX', label: 'Stretch X', type: 'slider', default: 1, min: 0.1, max: 10, step: 0.1, randomize: true },
      { key: 'stretchY', label: 'Stretch Y', type: 'slider', default: 1, min: 0.1, max: 10, step: 0.1, randomize: true },
      { key: 'contrast', label: 'Contrast', type: 'slider', default: 1, min: 0.1, max: 5, step: 0.1, randomize: true },
      { key: 'octaves', label: 'Octaves', type: 'slider', default: 3, min: 1, max: 10, step: 1, randomize: true },
      { key: 'lacunarity', label: 'Lacunarity', type: 'slider', default: 1.1, min: 0.1, max: 10, step: 0.1, randomize: true },
      { key: 'persistence', label: 'Persistence', type: 'slider', default: 0.9, min: 0.1, max: 10, step: 0.1, randomize: true },
    ]
  }
]

const PATCHWORK_TEXTURES_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'textures',
    label: 'Textures',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'divisions', label: 'Cells (short side)', type: 'slider', default: 8, min: 2, max: 30, step: 1 },
      { key: 'gutterMm', label: 'Gutter (mm)', type: 'slider', default: 0, min: 0, max: 6, step: 0.5 },
      { key: 'textureScale', label: 'Texture scale', type: 'slider', default: 1, min: 0.4, max: 3, step: 0.05 },
      { key: 'organic', label: 'Organic', type: 'slider', default: 1, min: 0, max: 3, step: 0.05 },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 0.3, min: 0.05, max: 1.5, step: 0.05 },
      { key: 'showBands', label: 'Show bands', type: 'toggle', default: false },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
  {
    id: 'noise',
    label: 'Noise Sample',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'sampleMultiplier', label: 'Sample multiplier', type: 'slider', default: 2, min: 0, max: 10, step: 1, randomize: true },
      { key: 'scale', label: 'Scale (1/mm)', type: 'slider', default: 0.005, min: 0.0005, max: 0.02, step: 0.0005, randomize: true },
      { key: 'offset', label: 'Offset', type: 'slider', default: 1000, min: 1000, max: 10000, step: 1000, randomize: true },
      { key: 'stretchX', label: 'Stretch X', type: 'slider', default: 1, min: 0.1, max: 10, step: 0.1, randomize: true },
      { key: 'stretchY', label: 'Stretch Y', type: 'slider', default: 1, min: 0.1, max: 10, step: 0.1, randomize: true },
      { key: 'contrast', label: 'Contrast', type: 'slider', default: 1, min: 0.1, max: 5, step: 0.1, randomize: true },
      { key: 'octaves', label: 'Octaves', type: 'slider', default: 3, min: 1, max: 10, step: 1, randomize: true },
      { key: 'lacunarity', label: 'Lacunarity', type: 'slider', default: 1.1, min: 0.1, max: 10, step: 0.1, randomize: true },
      { key: 'persistence', label: 'Persistence', type: 'slider', default: 0.9, min: 0.1, max: 10, step: 0.1, randomize: true },
    ]
  }
]

const WEAVE_LINES_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'weave',
    label: 'Weave',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      {
        key: 'weave',
        label: 'Weave',
        type: 'select',
        default: 'patchwork',
        options: [
          { label: 'Patchwork (noise)', value: 'patchwork' },
          { label: 'Tabby', value: 'tabby' },
          { label: 'Basket 2/2', value: 'basket' },
          { label: 'Twill 2/2', value: 'twill22' },
          { label: 'Twill 3/1', value: 'twill31' },
          { label: 'Satin 5', value: 'satin' },
        ]
      },
      { key: 'divisions', label: 'Patches (short side)', type: 'slider', default: 21, min: 1, max: 40, step: 1, visibleWhenSelectKey: 'weave', visibleWhenSelectValue: 'patchwork' },
      { key: 'shuffleWeaves', label: 'Shuffle weaves', type: 'toggle', default: false, visibleWhenSelectKey: 'weave', visibleWhenSelectValue: 'patchwork' },
    ]
  },
  {
    id: 'colour',
    label: 'Colour',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'weftColors', label: 'Weft colours (one per pattern, cycling)', type: 'slider', default: 1, min: 1, max: 5, step: 1 },
    ]
  },
  {
    id: 'threads',
    label: 'Threads',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'pitchMm', label: 'Thread pitch (mm)', type: 'slider', default: 1.4, min: 0.3, max: 10, step: 0.05 },
      { key: 'threadMm', label: 'Thread width (mm)', type: 'slider', default: 1.2, min: 0.05, max: 10, step: 0.05 },
      { key: 'clearanceMm', label: 'Clearance (mm)', type: 'slider', default: 0, min: 0, max: 2, step: 0.05 },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 1.2, min: 0.05, max: 1.5, step: 0.05 },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
  {
    id: 'noise',
    label: 'Noise Sample',
    type: 'group',
    collapsible: true,
    defaultOpen: false,
    controls: [
      { key: 'sampleMultiplier', label: 'Sample multiplier', type: 'slider', default: 0, min: 0, max: 10, step: 1, randomize: true },
      { key: 'scale', label: 'Scale (1/mm)', type: 'slider', default: 0.012, min: 0.0005, max: 0.02, step: 0.0005, randomize: true },
      { key: 'stretchX', label: 'Stretch X', type: 'slider', default: 1, min: 0.1, max: 10, step: 0.1, randomize: true },
      { key: 'stretchY', label: 'Stretch Y', type: 'slider', default: 1, min: 0.1, max: 10, step: 0.1, randomize: true },
      { key: 'contrast', label: 'Contrast', type: 'slider', default: 0.7, min: 0.1, max: 5, step: 0.1, randomize: true },
      { key: 'octaves', label: 'Octaves', type: 'slider', default: 3, min: 1, max: 10, step: 1, randomize: true },
      { key: 'lacunarity', label: 'Lacunarity', type: 'slider', default: 1.1, min: 0.1, max: 10, step: 0.1, randomize: true },
      { key: 'persistence', label: 'Persistence', type: 'slider', default: 0.9, min: 0.1, max: 10, step: 0.1, randomize: true },
    ]
  }
]

const TEXTURE_SHEET_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'sheet',
    label: 'Sheet',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      {
        key: 'focus',
        label: 'Focus',
        type: 'select',
        default: 'all',
        options: [
          { label: 'All presets', value: 'all' },
          ...PRESETS.map(p => ({ label: p.label, value: p.id })),
        ]
      },
      { key: 'cols', label: 'Squares across', type: 'slider', default: 6, min: 2, max: 10, step: 1 },
      { key: 'gutterMm', label: 'Gutter (mm)', type: 'slider', default: 5, min: 1, max: 15, step: 0.5 },
      { key: 'showLabels', label: 'Labels', type: 'toggle', default: true },
      { key: 'showFrames', label: 'Frames', type: 'toggle', default: false },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
  {
    id: 'texture',
    label: 'Texture',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'scale', label: 'Scale', type: 'slider', default: 1, min: 0.4, max: 3, step: 0.05 },
      { key: 'organic', label: 'Organic', type: 'slider', default: 1, min: 0, max: 3, step: 0.05 },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 0.3, min: 0.05, max: 1.5, step: 0.05 },
    ]
  }
]

const LATTICE_STIPPLE_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'grid',
    label: 'Grid',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'cols', label: 'Cols', type: 'slider', default: 10, min: 1, max: 60, step: 1 },
      { key: 'rows', label: 'Rows', type: 'slider', default: 14, min: 1, max: 90, step: 1 },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 5.5, min: 0.05, max: 8, step: 0.05 },
      { key: 'showLattice', label: 'Lattice lines', type: 'toggle', default: false },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
  {
    id: 'stipple',
    label: 'Stipple',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'dotSpacingMm', label: 'Dot spacing (mm)', type: 'slider', default: 7, min: 0.3, max: 20, step: 0.1 },
      { key: 'dotRMm', label: 'Dot radius (mm)', type: 'slider', default: 0.15, min: 0.05, max: 3, step: 0.05 },
      { key: 'densityMin', label: 'Density min', type: 'slider', default: 0, min: 0, max: 1, step: 0.01 },
      { key: 'densityMax', label: 'Density max', type: 'slider', default: 0.9, min: 0, max: 1, step: 0.01 },
      { key: 'contrast', label: 'Contrast', type: 'slider', default: 1, min: 0.1, max: 5, step: 0.1, randomize: true },
      { key: 'toneOffset', label: 'Tone noise offset', type: 'slider', default: 0, min: 0, max: 10000, step: 100, randomize: true },
      { key: 'colorShare', label: 'Colour share', type: 'slider', default: 0.3, min: 0, max: 1, step: 0.01, randomize: true },
    ]
  },
  {
    id: 'warp',
    label: 'Warp',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'warpAmpMm', label: 'Warp amp (mm)', type: 'slider', default: 9, min: 0, max: 80, step: 1 },
      { key: 'warpScale', label: 'Warp scale (1/mm)', type: 'slider', default: 0.035, min: 0.002, max: 0.24, step: 0.001 },
      { key: 'warpScaleX', label: 'Warp scale X', type: 'slider', default: 1, min: 0.2, max: 5, step: 0.05 },
      { key: 'warpScaleY', label: 'Warp scale Y', type: 'slider', default: 1, min: 0.2, max: 5, step: 0.05 },
      { key: 'octaves', label: 'Octaves', type: 'slider', default: 1, min: 1, max: 6, step: 1 },
      { key: 'lacunarity', label: 'Lacunarity', type: 'slider', default: 2.0, min: 1.2, max: 4.0, step: 0.1, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
      { key: 'persistence', label: 'Persistence', type: 'slider', default: 0.5, min: 0.1, max: 0.95, step: 0.05, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] }
    ]
  },
  {
    id: 'pin',
    label: 'Pinning',
    type: 'group',
    collapsible: true,
    defaultOpen: false,
    controls: [
      { key: 'pinEdges', label: 'Pin edges', type: 'toggle', default: false },
      { key: 'pinFalloff', label: 'Pin falloff', type: 'slider', default: 20, min: 0, max: 80, step: 1 },
    ]
  }
]

/** One lattice's warp controls, keys prefixed with `p` ('a' | 'b'). */
const latticeControls = (p: string, label: string, d: { warpAmpMm: number, offset: number }): ProjectControlDefinition => ({
  id: `${p}-warp`,
  label,
  type: 'group',
  collapsible: true,
  defaultOpen: true,
  controls: [
    { key: `${p}Show`, label: 'Show', type: 'toggle', default: true },
    { key: `${p}WarpAmpMm`, label: 'Warp amp (mm)', type: 'slider', default: d.warpAmpMm, min: 0, max: 80, step: 0.5 },
    { key: `${p}WarpScale`, label: 'Warp scale (1/mm)', type: 'slider', default: 0.035, min: 0.002, max: 0.24, step: 0.001 },
    { key: `${p}WarpScaleX`, label: 'Warp scale X', type: 'slider', default: 1, min: 0.2, max: 5, step: 0.05 },
    { key: `${p}WarpScaleY`, label: 'Warp scale Y', type: 'slider', default: 1, min: 0.2, max: 5, step: 0.05 },
    { key: `${p}Octaves`, label: 'Octaves', type: 'slider', default: 1, min: 1, max: 6, step: 1 },
    { key: `${p}Lacunarity`, label: 'Lacunarity', type: 'slider', default: 2.0, min: 1.2, max: 4.0, step: 0.1, visibleWhenSelectKey: `${p}Octaves`, visibleWhenSelectValues: [2, 3, 4, 5, 6] },
    { key: `${p}Persistence`, label: 'Persistence', type: 'slider', default: 0.5, min: 0.1, max: 0.95, step: 0.05, visibleWhenSelectKey: `${p}Octaves`, visibleWhenSelectValues: [2, 3, 4, 5, 6] },
    { key: `${p}Offset`, label: 'Noise offset', type: 'slider', default: d.offset, min: 0, max: 10000, step: 100 },
    { key: `${p}NoiseGate`, label: 'Noise gate', type: 'slider', default: 0, min: 0, max: 1, step: 0.01 },
    { key: `${p}PinEdges`, label: 'Pin edges', type: 'toggle', default: false },
    { key: `${p}PinFalloff`, label: 'Pin falloff', type: 'slider', default: 20, min: 0, max: 80, step: 1 },
  ]
})

const LATTICE_MOIRE_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'grid',
    label: 'Grid (both lattices)',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      {
        key: 'direction',
        label: 'Direction',
        type: 'select',
        default: 'horizontal',
        options: [
          { label: 'Horizontal', value: 'horizontal' },
          { label: 'Vertical', value: 'vertical' },
        ]
      },
      { key: 'cols', label: 'Cols', type: 'slider', default: 60, min: 2, max: 360, step: 1 },
      { key: 'rows', label: 'Rows', type: 'slider', default: 100, min: 2, max: 360, step: 1 },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 1, min: 0.05, max: 8, step: 0.05 },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
  latticeControls('a', 'Lattice A', { warpAmpMm: 12, offset: 0 }),
  latticeControls('b', 'Lattice B', { warpAmpMm: 3, offset: 1600 }),
]

const TERRAZZO_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'stones',
    label: 'Stones',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'count', label: 'Count (attempts)', type: 'slider', default: 1500, min: 50, max: 6000, step: 50 },
      { key: 'sizeMin', label: 'Size min (mm)', type: 'slider', default: 1.5, min: 0.5, max: 10, step: 0.1, randomize: true },
      { key: 'sizeMax', label: 'Size max (mm)', type: 'slider', default: 36, min: 2, max: 60, step: 0.5, randomize: true },
      { key: 'sizeBias', label: 'Size bias (small ↔)', type: 'slider', default: 2.1, min: 0.5, max: 8, step: 0.1, randomize: true },
      { key: 'gapMm', label: 'Gap (mm)', type: 'slider', default: 1.9, min: 0, max: 5, step: 0.05, randomize: true },
      { key: 'tries', label: 'Tries per stone', type: 'slider', default: 40, min: 1, max: 200, step: 1 },
    ]
  },
  {
    id: 'shape',
    label: 'Shape',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'pointsMin', label: 'Points min', type: 'slider', default: 6, min: 3, max: 20, step: 1, randomize: true },
      { key: 'pointsMax', label: 'Points max', type: 'slider', default: 27, min: 3, max: 30, step: 1, randomize: true },
      { key: 'rimMin', label: 'Rim min (0 = scattered)', type: 'slider', default: 1, min: 0, max: 1, step: 0.01, randomize: true },
      { key: 'elongation', label: 'Elongation', type: 'slider', default: 0.69, min: 0, max: 0.95, step: 0.01, randomize: true },
      { key: 'roundness', label: 'Roundness (0 = sharp)', type: 'slider', default: 0.13, min: 0, max: 0.5, step: 0.01, randomize: true },
    ]
  },
  {
    id: 'pen',
    label: 'Pen',
    type: 'group',
    collapsible: true,
    defaultOpen: false,
    controls: [
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 0.5, min: 0.05, max: 1.5, step: 0.05 },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
  {
    id: 'stripes',
    label: 'Stripes (pen 2)',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'stripeDensity', label: 'Density (lines/cm)', type: 'slider', default: 8, min: 1, max: 40, step: 0.5 },
      { key: 'stripePenMm', label: 'Pen width (mm)', type: 'slider', default: 0.3, min: 0.05, max: 1.5, step: 0.05 },
    ]
  },
]

const WATER_LINES_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'lines',
    label: 'Lines',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'rows', label: 'Lines (rows)', type: 'slider', default: 90, min: 10, max: 300, step: 1 },
      { key: 'cols', label: 'Steps per line (cols)', type: 'slider', default: 120, min: 10, max: 400, step: 1 },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 1.8, min: 0.05, max: 2, step: 0.05 },
      { key: 'overprint', label: 'Simulate overprint', type: 'toggle', default: true },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
  {
    id: 'noise',
    label: 'Noise (colour + warp)',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'scale', label: 'Scale (1/mm)', type: 'slider', default: 0.018, min: 0.002, max: 0.2, step: 0.001, randomize: true },
      { key: 'stretchX', label: 'Stretch X', type: 'slider', default: 0.6, min: 0.05, max: 5, step: 0.05, randomize: true },
      { key: 'stretchY', label: 'Stretch Y', type: 'slider', default: 1.8, min: 0.05, max: 5, step: 0.05, randomize: true },
      { key: 'contrast', label: 'Contrast', type: 'slider', default: 1, min: 0.1, max: 5, step: 0.1, randomize: true },
      { key: 'octaves', label: 'Octaves', type: 'slider', default: 2, min: 1, max: 6, step: 1, randomize: true },
      { key: 'lacunarity', label: 'Lacunarity', type: 'slider', default: 2.0, min: 1.2, max: 4.0, step: 0.1, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
      { key: 'persistence', label: 'Persistence', type: 'slider', default: 0.45, min: 0.1, max: 0.95, step: 0.05, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
    ]
  },
  {
    id: 'warp',
    label: 'Warp',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'warpAmpMm', label: 'Warp amp (mm)', type: 'slider', default: 2.4, min: 0, max: 30, step: 0.1 },
      { key: 'penOffset', label: 'Pen offset (noise)', type: 'slider', default: 72, min: 0, max: 300, step: 1 },
      { key: 'pinEdges', label: 'Pin edges', type: 'toggle', default: true },
      { key: 'pinFalloff', label: 'Pin falloff', type: 'slider', default: 20, min: 0, max: 80, step: 1, visibleWhenSelectKey: 'pinEdges', visibleWhenSelectValue: true },
    ]
  },
]

const WATER_LINES_02_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'lines',
    label: 'Lines',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'rows', label: 'Lines (rows)', type: 'slider', default: 210, min: 10, max: 300, step: 1 },
      { key: 'cols', label: 'Steps per line (cols)', type: 'slider', default: 270, min: 10, max: 400, step: 1 },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 0.45, min: 0.05, max: 2, step: 0.05 },
      { key: 'overprint', label: 'Simulate overprint', type: 'toggle', default: true },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
  {
    id: 'noise',
    label: 'Noise (colour + warp)',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'scale', label: 'Scale (1/mm)', type: 'slider', default: 0.015, min: 0.002, max: 0.2, step: 0.001, randomize: true },
      { key: 'stretchX', label: 'Stretch X', type: 'slider', default: 0.6, min: 0.05, max: 5, step: 0.05, randomize: true },
      { key: 'stretchY', label: 'Stretch Y', type: 'slider', default: 1.8, min: 0.05, max: 5, step: 0.05, randomize: true },
      { key: 'octaves', label: 'Octaves', type: 'slider', default: 2, min: 1, max: 6, step: 1, randomize: true },
      { key: 'lacunarity', label: 'Lacunarity', type: 'slider', default: 2.0, min: 1.2, max: 4.0, step: 0.1, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
      { key: 'persistence', label: 'Persistence', type: 'slider', default: 0.45, min: 0.1, max: 0.95, step: 0.05, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
    ]
  },
  {
    id: 'depth',
    label: 'Depth (top far → bottom near)',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'depthCurve', label: 'Depth curve', type: 'slider', default: 1, min: 0.2, max: 4, step: 0.05 },
      { key: 'contrastTop', label: 'Contrast top', type: 'slider', default: 1, min: 0.1, max: 5, step: 0.05, randomize: true },
      { key: 'contrastBottom', label: 'Contrast bottom', type: 'slider', default: 1, min: 0.1, max: 5, step: 0.05, randomize: true },
      { key: 'invertContrast', label: 'Invert contrast', type: 'toggle', default: false },
      { key: 'growTop', label: 'Band grow top', type: 'slider', default: 0, min: -0.15, max: 0.15, step: 0.005, randomize: true },
      { key: 'growBottom', label: 'Band grow bottom', type: 'slider', default: 0, min: -0.15, max: 0.15, step: 0.005, randomize: true },
      { key: 'invertGrow', label: 'Invert band grow', type: 'toggle', default: false },
    ]
  },
  {
    id: 'warp',
    label: 'Warp',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'warpAmpMm', label: 'Warp amp (mm)', type: 'slider', default: 1.5, min: 0, max: 30, step: 0.1 },
      { key: 'penOffset', label: 'Pen offset (noise)', type: 'slider', default: 12, min: 0, max: 300, step: 1 },
      { key: 'pinEdges', label: 'Pin edges', type: 'toggle', default: true },
      { key: 'pinFalloff', label: 'Pin falloff', type: 'slider', default: 20, min: 0, max: 80, step: 1, visibleWhenSelectKey: 'pinEdges', visibleWhenSelectValue: true },
    ]
  },
]

const WATER_LINES_03_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'lines',
    label: 'Lines',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'rows', label: 'Lines (rows)', type: 'slider', default: 130, min: 10, max: 300, step: 1 },
      { key: 'cols', label: 'Steps per line (cols)', type: 'slider', default: 270, min: 10, max: 400, step: 1 },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 2.2, min: 0.05, max: 3, step: 0.05 },
      { key: 'negative', label: 'Preview negative', type: 'toggle', default: true },
      { key: 'mono', label: 'Preview mono', type: 'toggle', default: false },
      { key: 'overprint', label: 'Simulate overprint', type: 'toggle', default: false },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
  {
    id: 'noise',
    label: 'Noise (density + warp)',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'scale', label: 'Scale (1/mm)', type: 'slider', default: 0.015, min: 0.002, max: 0.2, step: 0.001, randomize: true },
      { key: 'stretchX', label: 'Stretch X', type: 'slider', default: 0.6, min: 0.05, max: 5, step: 0.05, randomize: true },
      { key: 'stretchY', label: 'Stretch Y', type: 'slider', default: 1.8, min: 0.05, max: 5, step: 0.05, randomize: true },
      { key: 'octaves', label: 'Octaves', type: 'slider', default: 2, min: 1, max: 6, step: 1, randomize: true },
      { key: 'lacunarity', label: 'Lacunarity', type: 'slider', default: 2.0, min: 1.2, max: 4.0, step: 0.1, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
      { key: 'persistence', label: 'Persistence', type: 'slider', default: 0.45, min: 0.1, max: 0.95, step: 0.05, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
    ]
  },
  {
    id: 'depth',
    label: 'Depth (top far → bottom near)',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'depthCurve', label: 'Depth curve', type: 'slider', default: 1, min: 0.2, max: 4, step: 0.05 },
      { key: 'contrastTop', label: 'Contrast top', type: 'slider', default: 1, min: 0.1, max: 5, step: 0.05, randomize: true },
      { key: 'contrastBottom', label: 'Contrast bottom', type: 'slider', default: 1, min: 0.1, max: 5, step: 0.05, randomize: true },
      { key: 'invertContrast', label: 'Invert contrast', type: 'toggle', default: false },
      { key: 'growTop', label: 'Band grow top', type: 'slider', default: 0, min: -0.15, max: 0.15, step: 0.005, randomize: true },
      { key: 'growBottom', label: 'Band grow bottom', type: 'slider', default: 0, min: -0.15, max: 0.15, step: 0.005, randomize: true },
      { key: 'invertGrow', label: 'Invert band grow', type: 'toggle', default: false },
    ]
  },
  {
    id: 'warp',
    label: 'Warp',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'warpAmpMm', label: 'Warp amp (mm)', type: 'slider', default: 1.5, min: 0, max: 30, step: 0.1 },
      { key: 'penOffset', label: 'Pen offset (noise)', type: 'slider', default: 12, min: 0, max: 300, step: 1 },
      { key: 'pinEdges', label: 'Pin edges', type: 'toggle', default: true },
      { key: 'pinFalloff', label: 'Pin falloff', type: 'slider', default: 20, min: 0, max: 80, step: 1, visibleWhenSelectKey: 'pinEdges', visibleWhenSelectValue: true },
    ]
  },
]

const WATER_LINES_03_MONO_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'lines',
    label: 'Lines',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'rows', label: 'Lines (rows)', type: 'slider', default: 300, min: 10, max: 400, step: 1 },
      { key: 'cols', label: 'Steps per line (cols)', type: 'slider', default: 270, min: 10, max: 400, step: 1 },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 0.45, min: 0.05, max: 3, step: 0.05 },
      { key: 'negative', label: 'Preview negative', type: 'toggle', default: true },
      { key: 'mono', label: 'Preview mono', type: 'toggle', default: true },
      { key: 'overprint', label: 'Simulate overprint', type: 'toggle', default: false },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
  {
    id: 'noise',
    label: 'Noise (density + warp)',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'scale', label: 'Scale (1/mm)', type: 'slider', default: 0.02, min: 0.002, max: 0.2, step: 0.001, randomize: true },
      { key: 'stretchX', label: 'Stretch X', type: 'slider', default: 0.6, min: 0.05, max: 5, step: 0.05, randomize: true },
      { key: 'stretchY', label: 'Stretch Y', type: 'slider', default: 1.8, min: 0.05, max: 5, step: 0.05, randomize: true },
      { key: 'octaves', label: 'Octaves', type: 'slider', default: 2, min: 1, max: 6, step: 1, randomize: true },
      { key: 'lacunarity', label: 'Lacunarity', type: 'slider', default: 2.0, min: 1.2, max: 4.0, step: 0.1, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
      { key: 'persistence', label: 'Persistence', type: 'slider', default: 0.45, min: 0.1, max: 0.95, step: 0.05, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
    ]
  },
  {
    id: 'depth',
    label: 'Depth (top far → bottom near)',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'depthCurve', label: 'Depth curve', type: 'slider', default: 2.3, min: 0.2, max: 4, step: 0.05 },
      { key: 'contrastTop', label: 'Contrast top', type: 'slider', default: 1, min: 0.1, max: 5, step: 0.05, randomize: true },
      { key: 'contrastBottom', label: 'Contrast bottom', type: 'slider', default: 1.8, min: 0.1, max: 5, step: 0.05, randomize: true },
      { key: 'invertContrast', label: 'Invert contrast', type: 'toggle', default: false },
      { key: 'growTop', label: 'Band grow top', type: 'slider', default: 0, min: -0.15, max: 0.15, step: 0.005, randomize: true },
      { key: 'growBottom', label: 'Band grow bottom', type: 'slider', default: 0.15, min: -0.15, max: 0.15, step: 0.005, randomize: true },
      { key: 'invertGrow', label: 'Invert band grow', type: 'toggle', default: false },
    ]
  },
  {
    id: 'warp',
    label: 'Warp',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'warpAmpMm', label: 'Warp amp (mm)', type: 'slider', default: 1.5, min: 0, max: 30, step: 0.1 },
      { key: 'penOffset', label: 'Pen offset (noise)', type: 'slider', default: 12, min: 0, max: 300, step: 1 },
      { key: 'pinEdges', label: 'Pin edges', type: 'toggle', default: true },
      { key: 'pinFalloff', label: 'Pin falloff', type: 'slider', default: 20, min: 0, max: 80, step: 1, visibleWhenSelectKey: 'pinEdges', visibleWhenSelectValue: true },
    ]
  },
]

const HERSHEY_SPECIMEN_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'type',
    label: 'Type',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        default: 'specimen',
        options: [
          { label: 'Specimen (one font)', value: 'specimen' },
          { label: 'Catalog (all fonts)', value: 'catalog' },
        ]
      },
      {
        key: 'font',
        label: 'Font',
        type: 'select',
        default: 'EMSReadability',
        visibleWhenSelectKey: 'mode',
        visibleWhenSelectValue: 'specimen',
        options: FONT_NAMES.map(name => ({ label: fontLabel(name), value: name })),
      },
      {
        key: 'align',
        label: 'Paragraph align',
        type: 'select',
        default: 'left',
        visibleWhenSelectKey: 'mode',
        visibleWhenSelectValue: 'specimen',
        options: [
          { label: 'Left', value: 'left' },
          { label: 'Center', value: 'center' },
          { label: 'Right', value: 'right' },
        ]
      },
      { key: 'catalogSize', label: 'Size (mm, em)', type: 'slider', default: 4.2, min: 2, max: 8, step: 0.1, visibleWhenSelectKey: 'mode', visibleWhenSelectValue: 'catalog' },
    ]
  },
  {
    id: 'style',
    label: 'Style (all text)',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'slant', label: 'Slant (°)', type: 'slider', default: 0, min: -20, max: 30, step: 1 },
      { key: 'stretch', label: 'Stretch', type: 'slider', default: 1, min: 0.5, max: 2, step: 0.05 },
      { key: 'tracking', label: 'Tracking (em)', type: 'slider', default: 0, min: -0.1, max: 0.5, step: 0.01 },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 0.3, min: 0.05, max: 1.5, step: 0.05 },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
]

const FABRIC_01_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'grid',
    label: 'Grid',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'cols', label: 'Warps (cols)', type: 'slider', default: 30, min: 2, max: 200, step: 1 },
      { key: 'rows', label: 'Wefts (rows)', type: 'slider', default: 42, min: 2, max: 280, step: 1 },
    ]
  },
  {
    id: 'spacing',
    label: 'Spacing',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'tightBelow', label: 'Tight below (noise)', type: 'slider', default: 0.3, min: 0, max: 1, step: 0.01, randomize: true },
      { key: 'looseAbove', label: 'Loose above (noise)', type: 'slider', default: 0.7, min: 0, max: 1, step: 0.01, randomize: true },
      { key: 'stretchAbove', label: 'Stretched above (noise)', type: 'slider', default: 0.92, min: 0, max: 1, step: 0.01, randomize: true },
      { key: 'tightSize', label: 'Tight slot (× cell)', type: 'slider', default: 0.35, min: 0, max: 1, step: 0.01 },
      { key: 'looseSize', label: 'Loose slot (× cell)', type: 'slider', default: 2.5, min: 1, max: 8, step: 0.05 },
      { key: 'stretchSize', label: 'Stretched slot (× cell)', type: 'slider', default: 6, min: 1, max: 20, step: 0.1 },
      { key: 'freeEdges', label: 'Free edges', type: 'slider', default: 0.3, min: 0, max: 1, step: 0.01, randomize: true },
      { key: 'clearanceMm', label: 'Min clearance (mm)', type: 'slider', default: 0.15, min: 0, max: 2, step: 0.05 },
    ]
  },
  {
    id: 'noise',
    label: 'Noise',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'scaleX', label: 'Scale X / warps (1/mm)', type: 'slider', default: 0.04, min: 0.002, max: 0.2, step: 0.001, randomize: true },
      { key: 'bandsX', label: 'Stretch X (along warps)', type: 'slider', default: 6, min: 1, max: 12, step: 0.1, randomize: true },
      { key: 'scaleY', label: 'Scale Y / wefts (1/mm)', type: 'slider', default: 0.04, min: 0.002, max: 0.2, step: 0.001, randomize: true },
      { key: 'bandsY', label: 'Stretch Y (along wefts)', type: 'slider', default: 6, min: 1, max: 12, step: 0.1, randomize: true },
      { key: 'octaves', label: 'Octaves', type: 'slider', default: 1, min: 1, max: 6, step: 1 },
      { key: 'lacunarity', label: 'Lacunarity', type: 'slider', default: 2.0, min: 1.2, max: 4.0, step: 0.1, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
      { key: 'persistence', label: 'Persistence', type: 'slider', default: 0.5, min: 0.1, max: 0.95, step: 0.05, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
    ]
  },
  {
    id: 'lines',
    label: 'Lines',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'tension', label: 'Spline tension', type: 'slider', default: 0.1, min: 0, max: 0.5, step: 0.01 },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 0.45, min: 0.05, max: 1.5, step: 0.05 },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
]

const FABRIC_02_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'grid',
    label: 'Threads',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      // Locked by default. randomRange: unlocked, randomise only picks within
      // it (not the full slider range) — extremes plot as near-solid black or
      // a handful of threads. Dragging the slider still covers the full range.
      { key: 'cols', label: 'Warps (cols)', type: 'slider', default: 45, min: 3, max: 160, step: 1, randomize: true, locked: true, randomRange: { min: 25, max: 70 } },
      { key: 'rows', label: 'Wefts (rows)', type: 'slider', default: 81, min: 3, max: 220, step: 1, randomize: true, locked: true, randomRange: { min: 40, max: 120 } },
      { key: 'fringe', label: 'Fringe (max loose-end nodes)', type: 'slider', default: 3, min: 0, max: 12, step: 1, randomize: true },
    ]
  },
  {
    id: 'forces',
    label: 'Forces',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'flowXMm', label: 'Flow X / warps (mm)', type: 'slider', default: 5, min: 0, max: 30, step: 0.1, randomize: true },
      { key: 'flowYMm', label: 'Flow Y / wefts (mm)', type: 'slider', default: 5, min: 0, max: 30, step: 0.1, randomize: true },
      { key: 'scaleX', label: 'Scale X (1/mm)', type: 'slider', default: 0.05, min: 0.002, max: 0.2, step: 0.001, randomize: true },
      { key: 'bandsX', label: 'Stretch X (along warps)', type: 'slider', default: 2, min: 1, max: 12, step: 0.1, randomize: true },
      { key: 'scaleY', label: 'Scale Y (1/mm)', type: 'slider', default: 0.05, min: 0.002, max: 0.2, step: 0.001, randomize: true },
      { key: 'bandsY', label: 'Stretch Y (along wefts)', type: 'slider', default: 2, min: 1, max: 12, step: 0.1, randomize: true },
      { key: 'octaves', label: 'Octaves', type: 'slider', default: 2, min: 1, max: 6, step: 1 },
      { key: 'lacunarity', label: 'Lacunarity', type: 'slider', default: 2.0, min: 1.2, max: 4.0, step: 0.1, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
      { key: 'persistence', label: 'Persistence', type: 'slider', default: 0.5, min: 0.1, max: 0.95, step: 0.05, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
      { key: 'jitterMm', label: 'Jitter (mm)', type: 'slider', default: 0.3, min: 0, max: 3, step: 0.05, randomize: true },
    ]
  },
  {
    id: 'material',
    label: 'Material',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'slack', label: 'Slack (max stretch × rest)', type: 'slider', default: 1.5, min: 1, max: 4, step: 0.05, randomize: true },
      { key: 'stiffness', label: 'Stiffness (bending)', type: 'slider', default: 0.3, min: 0, max: 1, step: 0.01 },
      { key: 'clearanceMm', label: 'Min clearance (mm)', type: 'slider', default: 0.15, min: 0, max: 2, step: 0.05 },
    ]
  },
  {
    id: 'solver',
    label: 'Solver',
    type: 'group',
    collapsible: true,
    defaultOpen: false,
    controls: [
      { key: 'steps', label: 'Steps', type: 'slider', default: 150, min: 0, max: 600, step: 1 },
      { key: 'iterations', label: 'Iterations per step', type: 'slider', default: 4, min: 1, max: 12, step: 1 },
      { key: 'pull', label: 'Pull to target', type: 'slider', default: 0.1, min: 0.01, max: 1, step: 0.01 },
    ]
  },
  {
    id: 'lines',
    label: 'Lines',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'tension', label: 'Spline tension', type: 'slider', default: 0.1, min: 0, max: 0.5, step: 0.01 },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 0.45, min: 0.05, max: 1.5, step: 0.05 },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
]

const AB_VIA_C_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'lines',
    label: 'Lines',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'segments', label: 'Segments (per rail)', type: 'slider', default: 5, min: 1, max: 100, step: 1 },
      { key: 'cLength', label: 'Rail C length (× A/B)', type: 'slider', default: 0.75, min: 0.05, max: 1, step: 0.01, randomize: true },
      { key: 'linesMin', label: 'Lines per quad min', type: 'slider', default: 12, min: 0, max: 40, step: 1, randomize: true },
      { key: 'linesMax', label: 'Lines per quad max', type: 'slider', default: 39, min: 0, max: 40, step: 1, randomize: true },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 0.5, min: 0.05, max: 1.5, step: 0.05 },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
]

const TOTTEM_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'pillar',
    label: 'Pillar',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'segments', label: 'Segments', type: 'slider', default: 7, min: 3, max: 12, step: 1, randomize: true },
      { key: 'lineGapMm', label: 'Line gap, dense side (mm)', type: 'slider', default: 0.7, min: 0.3, max: 3, step: 0.05 },
      {
        key: 'denseSide',
        label: 'Dense side',
        type: 'select',
        default: 'random',
        options: [
          { label: 'Random', value: 'random' },
          { label: 'Left', value: 'left' },
          { label: 'Right', value: 'right' },
          { label: 'Alternate', value: 'alternate' },
        ]
      },
      { key: 'fade', label: 'Fade curve', type: 'slider', default: 1.5, min: 0.3, max: 4, step: 0.1, randomize: true },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 0.45, min: 0.05, max: 1.5, step: 0.05 },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
  {
    id: 'background',
    label: 'Background',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      {
        key: 'bgTexture',
        label: 'Texture',
        type: 'select',
        default: 'dots-grid',
        options: PRESETS.map(p => ({ label: p.label, value: p.id })),
      },
      { key: 'bgFade', label: 'Fade towards pillar', type: 'toggle', default: true },
      { key: 'bgGapMm', label: 'Gap to pillar (mm)', type: 'slider', default: 2, min: 0, max: 10, step: 0.5 },
      { key: 'bgScale', label: 'Scale', type: 'slider', default: 1, min: 0.4, max: 3, step: 0.05 },
      { key: 'bgOrganic', label: 'Organic', type: 'slider', default: 1, min: 0, max: 3, step: 0.05 },
      { key: 'bgPenMm', label: 'Pen width (mm)', type: 'slider', default: 0.3, min: 0.05, max: 1.5, step: 0.05 },
    ]
  },
]

/** One card line: font + pen width, keys prefixed `line<n>`. */
const cardLineControls = (n: number, font: string, penMm: number): ProjectControlDefinition => ({
  id: `line-${n}`,
  label: `Line ${n}`,
  type: 'group',
  collapsible: true,
  defaultOpen: n <= 3,
  controls: [
    {
      key: `line${n}Font`,
      label: 'Font',
      type: 'select',
      default: font,
      randomize: true,
      options: FONT_NAMES.map(name => ({ label: fontLabel(name), value: name })),
    },
    { key: `line${n}PenMm`, label: 'Pen width (mm)', type: 'slider', default: penMm, min: 0.05, max: 3, step: 0.05 },
  ]
})

const HERSHEY_CARD_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'layout',
    label: 'Layout',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'text', label: 'Text (one word per line)', type: 'text', multiline: true, default: 'Happy Birthday to you' },
      { key: 'capMm', label: 'Cap height (mm)', type: 'slider', default: 16, min: 4, max: 40, step: 0.5 },
      { key: 'leadingMm', label: 'Line step (mm)', type: 'slider', default: 24, min: 4, max: 60, step: 0.5 },
      { key: 'opticalMm', label: 'Optical lift (mm)', type: 'slider', default: 4, min: -20, max: 20, step: 0.5 },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
  cardLineControls(1, 'HersheyScript1', 0.8),
  cardLineControls(2, 'EMSHerculean', 1.2),
  cardLineControls(3, 'HersheySerifMedItalic', 0.5),
  cardLineControls(4, 'EMSLeague', 0.8),
  cardLineControls(5, 'HersheyGothEnglish', 0.5),
]

const LOG_01_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'log',
    label: 'Log',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'diameterMm', label: 'Diameter (mm)', type: 'slider', default: 111, min: 20, max: 124, step: 1 },
      { key: 'heightMm', label: 'Height (mm)', type: 'slider', default: 119, min: 0, max: 200, step: 1 },
      { key: 'view', label: 'View angle (°)', type: 'slider', default: 30, min: 5, max: 90, step: 1 },
      { key: 'barkMm', label: 'Bark (mm)', type: 'slider', default: 4, min: 0, max: 10, step: 0.25 },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
  {
    id: 'rings',
    label: 'Rings',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'rings', label: 'Rings', type: 'slider', default: 42, min: 3, max: 200, step: 1 },
      { key: 'growth', label: 'Growth variation', type: 'slider', default: 1, min: 0, max: 1, step: 0.01, randomize: true },
      { key: 'ecc', label: 'Eccentricity', type: 'slider', default: 0.15, min: 0, max: 0.9, step: 0.01, randomize: true },
      { key: 'wobble', label: 'Wobble', type: 'slider', default: 0.22, min: 0, max: 1.5, step: 0.01, randomize: true },
      { key: 'wobbleScale', label: 'Wobble scale (1/mm)', type: 'slider', default: 0.04, min: 0.005, max: 0.3, step: 0.005, randomize: true },
      { key: 'drift', label: 'Drift per year', type: 'slider', default: 0.29, min: 0, max: 0.3, step: 0.005, randomize: true },
      { key: 'ringPenMm', label: 'Pen width (mm)', type: 'slider', default: 0.3, min: 0.05, max: 1.5, step: 0.05 },
    ]
  },
  {
    id: 'side',
    label: 'Side',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'bandMm', label: 'Band spacing (mm)', type: 'slider', default: 0.4, min: 0.3, max: 6, step: 0.1 },
      { key: 'twistDeg', label: 'Twist (°)', type: 'slider', default: 6, min: 0, max: 60, step: 0.5, randomize: true },
      { key: 'breathe', label: 'Breathe', type: 'slider', default: 0.02, min: 0, max: 0.2, step: 0.005, randomize: true },
      { key: 'heightScale', label: 'Twist / breathe scale (1/mm)', type: 'slider', default: 0.02, min: 0.001, max: 0.3, step: 0.001, randomize: true },
      { key: 'slideDeg', label: 'Slide (°)', type: 'slider', default: 3, min: 0, max: 30, step: 0.5, randomize: true },
      { key: 'slideScaleX', label: 'Slide scale around (1/mm)', type: 'slider', default: 0.05, min: 0.005, max: 0.5, step: 0.005, randomize: true },
      { key: 'slideScaleY', label: 'Slide scale down (1/mm)', type: 'slider', default: 0.03, min: 0.001, max: 0.5, step: 0.001, randomize: true },
      { key: 'gaps', label: 'Gaps', type: 'slider', default: 0.1, min: 0, max: 1, step: 0.01, randomize: true },
      { key: 'gapScaleX', label: 'Gap scale X (1/mm)', type: 'slider', default: 0.83, min: 0.01, max: 2, step: 0.01, randomize: true },
      { key: 'gapScaleY', label: 'Gap scale Y (1/mm)', type: 'slider', default: 0.05, min: 0.005, max: 0.5, step: 0.005, randomize: true },
      { key: 'barkPenMm', label: 'Pen width (mm)', type: 'slider', default: 0.3, min: 0.05, max: 1.5, step: 0.05 },
    ]
  },
]

const CONTOURS_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'shape',
    label: 'Shape',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      {
        key: 'shape',
        label: 'Shape',
        type: 'select',
        default: 'rings',
        options: [
          { label: 'Noise (terrain)', value: 'noise' },
          { label: 'Rings (distance to centres)', value: 'rings' },
          { label: 'Bumps (around centres)', value: 'bumps' },
          { label: 'Flow (around centres)', value: 'flow' },
        ]
      },
      { key: 'centers', label: 'Centres', type: 'slider', default: 5, min: 1, max: 40, step: 1, randomize: true, visibleWhenSelectKey: 'shape', visibleWhenSelectValues: ['rings', 'bumps', 'flow'] },
      { key: 'blendMm', label: 'Blend (mm)', type: 'slider', default: 12, min: 0, max: 60, step: 0.5, randomize: true, visibleWhenSelectKey: 'shape', visibleWhenSelectValue: 'rings' },
      { key: 'radiusMm', label: 'Bump radius (mm)', type: 'slider', default: 14, min: 1, max: 80, step: 0.5, randomize: true, visibleWhenSelectKey: 'shape', visibleWhenSelectValues: ['bumps', 'flow'] },
      { key: 'heightMm', label: 'Bump height (mm)', type: 'slider', default: 20, min: -60, max: 60, step: 0.5, randomize: true, visibleWhenSelectKey: 'shape', visibleWhenSelectValues: ['bumps', 'flow'] },
      { key: 'angle', label: 'Angle (°)', type: 'slider', default: 0, min: -90, max: 90, step: 1, randomize: true, visibleWhenSelectKey: 'shape', visibleWhenSelectValues: ['rings', 'bumps', 'flow'] },
      { key: 'aspect', label: 'Aspect (along angle)', type: 'slider', default: 1, min: 0.2, max: 8, step: 0.05, randomize: true, visibleWhenSelectKey: 'shape', visibleWhenSelectValues: ['rings', 'bumps', 'flow'] },
    ]
  },
  {
    id: 'noise',
    label: 'Noise + warp',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'noiseMm', label: 'Noise amp (mm)', type: 'slider', default: 3, min: 0, max: 60, step: 0.5, randomize: true },
      { key: 'noiseScale', label: 'Noise scale (1/mm)', type: 'slider', default: 0.02, min: 0.002, max: 0.2, step: 0.001, randomize: true },
      { key: 'warpMm', label: 'Warp amp (mm)', type: 'slider', default: 6, min: 0, max: 80, step: 0.5, randomize: true },
      { key: 'warpScale', label: 'Warp scale (1/mm)', type: 'slider', default: 0.015, min: 0.002, max: 0.2, step: 0.001, randomize: true },
      { key: 'octaves', label: 'Octaves', type: 'slider', default: 2, min: 1, max: 6, step: 1, randomize: true },
      { key: 'lacunarity', label: 'Lacunarity', type: 'slider', default: 2.0, min: 1.2, max: 4.0, step: 0.1, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
      { key: 'persistence', label: 'Persistence', type: 'slider', default: 0.5, min: 0.1, max: 0.95, step: 0.05, visibleWhenSelectKey: 'octaves', visibleWhenSelectValues: [2, 3, 4, 5, 6] },
    ]
  },
  {
    id: 'lines',
    label: 'Lines',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'levelMm', label: 'Level spacing (mm)', type: 'slider', default: 2, min: 0.5, max: 20, step: 0.1 },
      { key: 'levelOffset', label: 'Level offset', type: 'slider', default: 0, min: 0, max: 1, step: 0.01, randomize: true },
      { key: 'contrast', label: 'Band contrast', type: 'slider', default: 1, min: 0.1, max: 5, step: 0.1, randomize: true },
      { key: 'minLenMm', label: 'Min line length (mm)', type: 'slider', default: 2, min: 0, max: 30, step: 0.5 },
      { key: 'resMm', label: 'Resolution (mm)', type: 'slider', default: 0.75, min: 0.4, max: 4, step: 0.05 },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 0.3, min: 0.05, max: 2, step: 0.05 },
      { key: 'overprint', label: 'Simulate overprint', type: 'toggle', default: true },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
]

const PINE_BRANCHES_CONTROLS: ProjectControlDefinition[] = [
  {
    id: 'branches',
    label: 'Branches',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'layers', label: 'Layers (back → front)', type: 'slider', default: 4, min: 1, max: 8, step: 1 },
      { key: 'branches', label: 'Branches per layer', type: 'slider', default: 9, min: 1, max: 40, step: 1, randomize: true },
      { key: 'lenMinMm', label: 'Length min (mm)', type: 'slider', default: 50, min: 10, max: 200, step: 1, randomize: true },
      { key: 'lenMaxMm', label: 'Length max (mm)', type: 'slider', default: 110, min: 10, max: 300, step: 1, randomize: true },
      { key: 'flowDeg', label: 'Main direction (°)', type: 'slider', default: -55, min: -180, max: 180, step: 1, randomize: true },
      { key: 'spreadDeg', label: 'Direction spread (±°)', type: 'slider', default: 50, min: 0, max: 180, step: 1, randomize: true },
      { key: 'bendDeg', label: 'Bend (° per cm)', type: 'slider', default: 8, min: 0, max: 60, step: 0.5, randomize: true },
      { key: 'bendScale', label: 'Bend noise scale (1/mm)', type: 'slider', default: 0.02, min: 0.002, max: 0.2, step: 0.001, randomize: true },
      { key: 'showStems', label: 'Draw stems', type: 'toggle', default: false },
    ]
  },
  {
    id: 'needles',
    label: 'Needles',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'needleMm', label: 'Length (mm)', type: 'slider', default: 16, min: 2, max: 60, step: 0.5, randomize: true },
      { key: 'lenJitter', label: 'Length jitter', type: 'slider', default: 0.2, min: 0, max: 0.8, step: 0.01, randomize: true },
      { key: 'tipTaper', label: 'Tip taper', type: 'slider', default: 0.6, min: 0, max: 1, step: 0.01, randomize: true },
      { key: 'nodeMm', label: 'Node spacing (mm)', type: 'slider', default: 1.4, min: 0.3, max: 6, step: 0.1 },
      { key: 'perNode', label: 'Needles per node', type: 'slider', default: 2, min: 1, max: 6, step: 1 },
      { key: 'sweepDeg', label: 'Sweep from stem (°)', type: 'slider', default: 38, min: 5, max: 90, step: 1, randomize: true },
      { key: 'sweepJitter', label: 'Sweep jitter', type: 'slider', default: 0.3, min: 0, max: 1, step: 0.01, randomize: true },
      { key: 'curveDeg', label: 'Curve (°)', type: 'slider', default: 10, min: 0, max: 45, step: 1, randomize: true },
    ]
  },
  {
    id: 'depth',
    label: 'Depth',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'occlude', label: 'Occlusion (front hides back)', type: 'toggle', default: true },
      { key: 'cover', label: 'Body cover', type: 'slider', default: 0.8, min: 0.1, max: 1.6, step: 0.01, visibleWhenSelectKey: 'occlude', visibleWhenSelectValue: true },
      { key: 'backThin', label: 'Thin back layers', type: 'slider', default: 0.3, min: 0, max: 0.95, step: 0.01, randomize: true },
    ]
  },
  {
    id: 'highlights',
    label: 'Highlights',
    type: 'group',
    collapsible: true,
    defaultOpen: true,
    controls: [
      { key: 'hlLayers', label: 'Lit layers (from front)', type: 'slider', default: 2, min: 0, max: 8, step: 1 },
      { key: 'hlAmount', label: 'Amount', type: 'slider', default: 0.3, min: 0, max: 1, step: 0.01, randomize: true },
      { key: 'hlScale', label: 'Light noise scale (1/mm)', type: 'slider', default: 0.03, min: 0.002, max: 0.2, step: 0.001, randomize: true },
      { key: 'hlPortion', label: 'Lit portion (tip → whole)', type: 'slider', default: 0.5, min: 0.1, max: 1, step: 0.05 },
      { key: 'whiteShare', label: 'White share (vs yellow)', type: 'slider', default: 0.35, min: 0, max: 1, step: 0.01, randomize: true },
    ]
  },
  {
    id: 'pens',
    label: 'Pens & paper',
    type: 'group',
    collapsible: true,
    defaultOpen: false,
    controls: [
      { key: 'greens', label: 'Greens (pens)', type: 'slider', default: 2, min: 1, max: 3, step: 1 },
      { key: 'penMm', label: 'Pen width (mm)', type: 'slider', default: 0.5, min: 0.05, max: 2, step: 0.05 },
      { key: 'paperColor', label: 'Paper', type: 'color', default: '#f4f1ea' },
      { key: 'colorDark', label: 'Pen: green dark', type: 'color', default: '#1f3d2b' },
      { key: 'colorMid', label: 'Pen: green mid', type: 'color', default: '#2e6b3c', visibleWhenSelectKey: 'greens', visibleWhenSelectValue: 3 },
      { key: 'colorLight', label: 'Pen: green light', type: 'color', default: '#6fa65a', visibleWhenSelectKey: 'greens', visibleWhenSelectValues: [2, 3] },
      { key: 'colorYellow', label: 'Pen: yellow', type: 'color', default: '#e3c93a' },
      { key: 'colorWhite', label: 'Pen: white', type: 'color', default: '#ffffff' },
      { key: 'overprint', label: 'Simulate overprint (Pitt)', type: 'toggle', default: false },
      { key: 'showTrim', label: 'Show trim', type: 'toggle', default: false },
    ]
  },
]

const metadata = {
  "id": "on-lines",
  "title": "On Lines",
  "description": "Pen plotter studies",
  "date": "2026-11",
  "tags": [
    "svg",
    "plotter"
  ],
  "prefersTheme": "light",
  "hidden": false
} satisfies Omit<ProjectDefinition, 'init' | 'controls' | 'actions' | 'container' | 'defaultTechnique' | 'sketches'>

const CONTAINER = { mode: 'full' as const }
const DEFAULT_TECHNIQUE = 'svg' as const
const CONTROLS: ProjectControlDefinition[] = []
const ACTIONS: ProjectActionDefinition[] = []

const SVG_ACTIONS: ProjectActionDefinition[] = [
  { key: 'download-svg', label: 'Download SVG' }
]

const SKETCHES: ProjectSketchDefinition[] = [
  {
    id: 'grid-lattice-svg',
    label: 'Grid & Lattice',
    technique: 'svg',
    container: {
      // dpi 25.4 + target svg → 1 viewBox unit = 1 mm
      print: { width: 210, height: 297, unit: 'mm', dpi: 25.4, bleed: 0, margin: [12, 12, 18, 12], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/grid-lattice-svg.js',
    controls: GRID_LATTICE_CONTROLS,
    actions: SVG_ACTIONS,
    defaultActive: true,
  },
  {
    id: 'water-lines-svg',
    label: 'Water Lines',
    technique: 'svg',
    container: {
      print: { width: 148, height: 210, unit: 'mm', dpi: 25.4, bleed: 0, margin: [12, 12, 18, 12], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/water-lines-svg.js',
    controls: WATER_LINES_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'water-lines-02',
    label: 'Water Lines 02',
    technique: 'svg',
    container: {
      print: { width: 105, height: 148, unit: 'mm', dpi: 25.4, bleed: 0, margin: [6, 6, 9, 6], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/water-lines-02.js',
    controls: WATER_LINES_02_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'water-lines-03',
    label: 'Water Lines 03',
    technique: 'svg',
    container: {
      print: { width: 297, height: 420, unit: 'mm', dpi: 25.4, bleed: 0, margin: [15, 15, 22, 15], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/water-lines-03.js',
    controls: WATER_LINES_03_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'water-lines-03-mono',
    label: 'Water Lines 03 Mono',
    technique: 'svg',
    container: {
      print: { width: 105, height: 148, unit: 'mm', dpi: 25.4, bleed: 0, margin: [6, 6, 9, 6], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/water-lines-03-mono.js',
    controls: WATER_LINES_03_MONO_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'lattice-moire-svg',
    label: 'Lattice Moiré',
    technique: 'svg',
    container: {
      print: { width: 148, height: 210, unit: 'mm', dpi: 25.4, bleed: 0, margin: [12, 12, 18, 12], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/lattice-moire-svg.js',
    controls: LATTICE_MOIRE_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'lattice-stipple-svg',
    label: 'Lattice Stipple',
    technique: 'svg',
    container: {
      print: { width: 148, height: 210, unit: 'mm', dpi: 25.4, bleed: 0, margin: [12, 12, 18, 12], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/lattice-stipple-svg.js',
    controls: LATTICE_STIPPLE_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'patchwork-lines-svg',
    label: 'Patchwork Lines',
    technique: 'svg',
    container: {
      print: { width: 148, height: 210, unit: 'mm', dpi: 25.4, bleed: 0, margin: [12, 12, 18, 12], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/patchwork-lines-svg.js',
    controls: PATCHWORK_LINES_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'patchwork-textures-svg',
    label: 'Patchwork Textures',
    technique: 'svg',
    container: {
      print: { width: 148, height: 210, unit: 'mm', dpi: 25.4, bleed: 0, margin: [12, 12, 18, 12], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/patchwork-textures-svg.js',
    controls: PATCHWORK_TEXTURES_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'weave-lines-svg',
    label: 'Weave Lines',
    technique: 'svg',
    container: {
      print: { width: 105, height: 148, unit: 'mm', dpi: 25.4, bleed: 0, margin: [6, 6, 9, 6], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/weave-lines-svg.js',
    controls: WEAVE_LINES_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'texture-sheet-svg',
    label: 'Texture Sheet',
    technique: 'svg',
    container: {
      print: { width: 210, height: 297, unit: 'mm', dpi: 25.4, bleed: 0, margin: [12, 12, 18, 12], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/texture-sheet-svg.js',
    controls: TEXTURE_SHEET_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'terrazzo',
    label: 'Terrazzo',
    technique: 'svg',
    container: {
      print: { width: 148, height: 210, unit: 'mm', dpi: 25.4, bleed: 0, margin: [12, 12, 18, 12], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/terrazzo.js',
    controls: TERRAZZO_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'hershey-specimen-svg',
    label: 'Hershey Specimen',
    technique: 'svg',
    container: {
      print: { width: 210, height: 297, unit: 'mm', dpi: 25.4, bleed: 0, margin: [15, 15, 18, 15], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/hershey-specimen-svg.js',
    controls: HERSHEY_SPECIMEN_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'fabric-01',
    label: 'Fabric 01',
    technique: 'svg',
    container: {
      print: { width: 105, height: 148, unit: 'mm', dpi: 25.4, bleed: 0, margin: [6, 6, 9, 6], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/fabric-01.js',
    controls: FABRIC_01_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'fabric-02',
    label: 'Fabric 02',
    technique: 'svg',
    container: {
      print: { width: 105, height: 148, unit: 'mm', dpi: 25.4, bleed: 0, margin: [6, 6, 9, 6], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/fabric-02.js',
    controls: FABRIC_02_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'ab-via-c',
    label: 'AB via C',
    technique: 'svg',
    container: {
      print: { width: 148, height: 210, unit: 'mm', dpi: 25.4, bleed: 0, margin: [12, 12, 18, 12], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/ab-via-c.js',
    controls: AB_VIA_C_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'tottem-svg',
    label: 'tOTTEm',
    technique: 'svg',
    container: {
      print: { width: 210, height: 297, unit: 'mm', dpi: 25.4, bleed: 0, margin: [9, 9, 15, 9], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/tottem-svg.js',
    controls: TOTTEM_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'hershey-card-svg',
    label: 'Hershey Card',
    technique: 'svg',
    container: {
      print: { width: 105, height: 148, unit: 'mm', dpi: 25.4, bleed: 0, margin: [8, 8, 8, 8], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/hershey-card-svg.js',
    controls: HERSHEY_CARD_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'log-01',
    label: 'Log 01',
    technique: 'svg',
    container: {
      print: { width: 148, height: 210, unit: 'mm', dpi: 25.4, bleed: 0, margin: [12, 12, 18, 12], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/log-01.js',
    controls: LOG_01_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'contours-svg',
    label: 'Contours',
    technique: 'svg',
    container: {
      print: { width: 148, height: 210, unit: 'mm', dpi: 25.4, bleed: 0, margin: [12, 12, 18, 12], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/contours-svg.js',
    controls: CONTOURS_CONTROLS,
    actions: SVG_ACTIONS,
  },
  {
    id: 'pine-branches-svg',
    label: 'Pine Branches',
    technique: 'svg',
    container: {
      print: { width: 105, height: 148, unit: 'mm', dpi: 25.4, bleed: 0, margin: [6, 6, 6, 6], target: 'svg' },
      padding: '3vmin',
    },
    module: './sketches/pine-branches-svg.js',
    controls: PINE_BRANCHES_CONTROLS,
    actions: SVG_ACTIONS,
  },
]

const definition: ProjectDefinition = {
  ...metadata,
  defaultTechnique: DEFAULT_TECHNIQUE,
  libraries: [],
  controls: CONTROLS,
  actions: ACTIONS,
  container: CONTAINER,
  sketches: SKETCHES
}

export default definition
