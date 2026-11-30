const MM_PER_INCH = 25.4
const PT_PER_INCH = 72

export type PrintUnit = 'mm' | 'pt' | 'in'

/** Uniform value or [top, right, bottom, left], in the config's unit. */
export type PrintMarginConfig = number | [number, number, number, number]

export interface PrintMargin {
  top:    number
  right:  number
  bottom: number
  left:   number
}

export interface PrintContractConfig {
  width:  number
  height: number
  unit?:  PrintUnit
  dpi?:   number
  bleed?: number
  /** Page margins, inside the trim. Declaring this also adds margin fields to the Paper panel. */
  margin?: PrintMarginConfig
  target?: 'canvas' | 'svg'   // default 'canvas'
}

export interface TrimBoxOptions {
  color?: string
  lineWidth?: number
  dash?:  number[]
  width?: number
}

export interface PrintContract {
  // backing store (full bleed)
  canvasWidth:  number
  canvasHeight: number
  // trim area (your drawing space)
  trimWidth:  number
  trimHeight: number
  trimX: number       // = bleedPx
  trimY: number       // = bleedPx
  // measurements
  bleedPx: number
  bleedMM: number
  /** Page margins in logical units (mm for svg, px for canvas). All 0 if not declared. */
  margin: PrintMargin
  widthMM:  number
  heightMM: number
  svgViewBox: string
  dpi: number
  // unit converters → logical print pixels
  mm:   (v: number) => number
  pt:   (v: number) => number
  inch: (v: number) => number
  // helpers
  drawTrimBox: (ctx: CanvasRenderingContext2D, options?: TrimBoxOptions) => void
}

export function toMM(v: number, unit: PrintUnit): number {
  if (unit === 'mm') return v
  if (unit === 'in') return v * MM_PER_INCH
  return v / PT_PER_INCH * MM_PER_INCH   // 'pt'
}

/**
 * Standalone unit converters bound to a DPI.
 * For SVG in mm-viewBox space, pass dpi=25.4 so mm(v) === v.
 */
export function printUnits(dpi: number) {
  return {
    mm:   (v: number) => v / MM_PER_INCH * dpi,
    pt:   (v: number) => v / PT_PER_INCH * dpi,
    inch: (v: number) => v * dpi,
  }
}

export function createPrintContract(config: PrintContractConfig): PrintContract {
  const { width, height, unit = 'mm', dpi = 300, bleed = 0, margin = 0, target = 'canvas' } = config
  const unitDpi = target === 'svg' ? MM_PER_INCH : dpi   // 25.4 makes mm(v)===v
  const wMM  = toMM(width,  unit)
  const hMM  = toMM(height, unit)
  const bMM  = toMM(bleed,  unit)

  // SVG + 25.4 dpi: viewBox units are mm — keep fractional sizes (no pixel rounding).
  const svgMm = target === 'svg' && dpi === MM_PER_INCH
  const cw = svgMm ? wMM + bMM * 2 : Math.round((wMM + bMM * 2) / MM_PER_INCH * dpi)
  const ch = svgMm ? hMM + bMM * 2 : Math.round((hMM + bMM * 2) / MM_PER_INCH * dpi)
  const bPx = svgMm ? bMM : Math.round(bMM / MM_PER_INCH * dpi)
  const tw = cw - bPx * 2
  const th = ch - bPx * 2
  const units = printUnits(unitDpi)
  const [mt, mr, mb, ml] = (typeof margin === 'number' ? [margin, margin, margin, margin] : margin)
    .map((v) => units.mm(toMM(v, unit)))

  return {
    ...units,
    canvasWidth: cw, canvasHeight: ch,
    trimWidth: tw,   trimHeight: th,
    trimX: bPx,      trimY: bPx,
    bleedPx: bPx,    bleedMM: bMM,
    margin: { top: mt!, right: mr!, bottom: mb!, left: ml! },
    widthMM: wMM,    heightMM: hMM,
    svgViewBox: `-${bPx} -${bPx} ${cw} ${ch}`,
    dpi,
    drawTrimBox(ctx, { color = '#0f0', dash = [8, 4], lineWidth } = {}) {
      const lw = lineWidth ?? units.pt(0.6)
      ctx.save()
      ctx.setLineDash(dash)
      ctx.strokeStyle = color
      ctx.lineWidth = lw
      ctx.strokeRect(-bPx + lw/2, -bPx + lw/2, cw - lw, ch - lw)
      ctx.setLineDash([])
      ctx.strokeRect(lw/2, lw/2, tw - lw, th - lw)
      ctx.restore()
    },
  }
}