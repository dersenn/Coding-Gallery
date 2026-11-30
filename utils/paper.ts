/**
 * Paper override
 *
 * Every sketch with a print contract gets a "Paper" control group, injected by
 * normalizeScopedProjectConfig(). The sketch's declared `print` config is the
 * default; the panel overrides format, orientation and (if declared) margins.
 * projectBootstrap resolves the effective print config from those controls and
 * rebuilds the runtime when it changes.
 *
 * Because these are regular (per-sketch scoped) controls, URL state, export
 * metadata, restore-from-file and "reset all" work without extra plumbing.
 */

import type { ControlGroupDefinition, ControlValues } from '~/types/project'
import { toMM, type PrintContractConfig } from '~/utils/print'

/**
 * Portrait sizes in mm. `margin` ([top, right, bottom, left], mm) is optional:
 * picking a format sets the margin sliders to it, or to the sketch's declared
 * margins if the format has none. Only applies to sketches that declare `margin`.
 */
export const PAPER_FORMATS: Record<string, { label: string, width: number, height: number, margin?: number[] }> = {
  a6: { label: 'A6', width: 105, height: 148, margin: [6, 6, 9, 6] },
  a5: { label: 'A5', width: 148, height: 210 },
  a4: { label: 'A4', width: 210, height: 297 },
  a3: { label: 'A3', width: 297, height: 420 },
}

const PRESET_IDS = Object.keys(PAPER_FORMATS)
const MARGIN_KEYS = ['paperMarginTop', 'paperMarginRight', 'paperMarginBottom', 'paperMarginLeft']

const fmt = (v: number) => String(Math.round(v * 10) / 10)

/** Declared print config in mm: width, height, margins [t, r, b, l] (null if not declared). */
function declaredMM(print: PrintContractConfig) {
  const unit = print.unit ?? 'mm'
  const m = print.margin
  return {
    width: toMM(print.width, unit),
    height: toMM(print.height, unit),
    margin: m === undefined
      ? null
      : (typeof m === 'number' ? [m, m, m, m] : m).map((v) => toMM(v, unit)),
  }
}

/** The Paper control group for a sketch's declared print config. */
export function paperControls(print: PrintContractConfig): ControlGroupDefinition {
  const d = declaredMM(print)

  // Picking a format (or "Sketch default") also sets the margins; Custom leaves them alone.
  const setsMargin = (margin?: number[]) => {
    const m = margin ?? d.margin
    if (!d.margin || !m) return undefined
    return Object.fromEntries(MARGIN_KEYS.map((key, i) => [key, m[i]!]))
  }

  const group: ControlGroupDefinition = {
    type: 'group',
    id: 'paper',
    label: 'Paper',
    collapsible: true,
    defaultOpen: false,
    controls: [
      {
        type: 'select',
        key: 'paperFormat',
        label: 'Format',
        default: 'sketch',
        options: [
          { value: 'sketch', label: `Sketch default (${fmt(d.width)} × ${fmt(d.height)})`, sets: setsMargin() },
          ...PRESET_IDS.map((id) => ({ value: id, label: PAPER_FORMATS[id]!.label, sets: setsMargin(PAPER_FORMATS[id]!.margin) })),
          { value: 'custom', label: 'Custom' },
        ],
      },
      {
        type: 'toggle',
        key: 'paperLandscape',
        label: 'Landscape',
        default: d.width > d.height,
        visibleWhenSelectKey: 'paperFormat',
        visibleWhenSelectValues: PRESET_IDS,
      },
      {
        type: 'slider',
        key: 'paperWidth',
        label: 'Width (mm)',
        default: d.width,
        min: 20, max: 500, step: 0.1,
        visibleWhenSelectKey: 'paperFormat',
        visibleWhenSelectValue: 'custom',
      },
      {
        type: 'slider',
        key: 'paperHeight',
        label: 'Height (mm)',
        default: d.height,
        min: 20, max: 500, step: 0.1,
        visibleWhenSelectKey: 'paperFormat',
        visibleWhenSelectValue: 'custom',
      },
    ],
  }

  if (d.margin) {
    const sides = ['Top', 'Right', 'Bottom', 'Left'] as const
    sides.forEach((side, i) => {
      group.controls.push({
        type: 'slider',
        key: MARGIN_KEYS[i]!,
        label: `Margin ${side.toLowerCase()} (mm)`,
        default: d.margin![i]!,
        min: 0, max: 60, step: 0.5,
      })
    })
  }

  return group
}

/** Effective print config: the declared one with the Paper controls applied. Always in mm. */
export function resolvePaperPrint(print: PrintContractConfig, c: ControlValues): PrintContractConfig {
  const d = declaredMM(print)
  let width = d.width
  let height = d.height

  const format = c.paperFormat as string
  if (format === 'custom') {
    width = c.paperWidth as number
    height = c.paperHeight as number
  } else if (format in PAPER_FORMATS) {
    const preset = PAPER_FORMATS[format]!
    const landscape = c.paperLandscape as boolean
    width = landscape ? preset.height : preset.width
    height = landscape ? preset.width : preset.height
  }

  return {
    ...print,
    unit: 'mm',
    width,
    height,
    bleed: toMM(print.bleed ?? 0, print.unit ?? 'mm'),
    margin: d.margin
      ? [c.paperMarginTop, c.paperMarginRight, c.paperMarginBottom, c.paperMarginLeft] as [number, number, number, number]
      : undefined,
  }
}
