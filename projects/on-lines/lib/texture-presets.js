// ─── Texture presets ─────────────────────────────────────────────────────────
// Named recipes built from ./textures.js. Each preset:
//   make(r, env, { s, irr, pen }) → polylines
//     r    rect to fill (caller clips to it)
//     env  { rnd, noise } — seeded, see textures.js
//     s    scale multiplier for spacing / sizes (1 = designed at ~1:1 mm)
//     irr  organic amount (0 = machine-perfect, 1 = designed, 2 = loose)
//     pen  pen width in mm (fills use it as spiral pitch)
//
// `group` is only used for labelling / filtering.

import {
  TAU, gridPoints, poissonPoints, dot, blob, spiralBlob, tick,
  along, wobble, wave, scallop, loops, zigzag, combine,
  hatch, flowLines, gate, rampDensity, rectCenter,
} from './textures.js'

const deg = d => (d * Math.PI) / 180

/** Shared halftone lattice: 45°, jitter scales with irr. */
const htPoints = (r, env, s, irr, spacing = 2.2) =>
  gridPoints(r, { spacing: spacing * s, angle: deg(45), jitter: 0.12 * s * irr, pad: spacing * s }, env)

export const PRESETS = [
  // ── dots ──
  {
    id: 'dots-grid', label: 'Dots · grid', group: 'dots',
    make: (r, env, { s, irr }) =>
      gridPoints(r, { spacing: 2 * s, jitter: 0.08 * s * irr }, env).map(dot),
  },
  {
    id: 'dots-stagger', label: 'Dots · staggered, tilted', group: 'dots',
    make: (r, env, { s, irr }) =>
      gridPoints(r, { spacing: 1.8 * s, rowSpacing: 1.6 * s, stagger: true, angle: deg(-12 * irr), jitter: 0.25 * s * irr }, env).map(dot),
  },
  {
    id: 'dots-poisson', label: 'Dots · scatter', group: 'dots',
    make: (r, env, { s }) => poissonPoints(r, { minDist: 1.5 * s }, env).map(dot),
  },
  {
    id: 'dots-pairs', label: 'Dots · double tap', group: 'dots',
    make: (r, env, { s, irr }) =>
      gridPoints(r, { spacing: 2.6 * s, stagger: true, jitter: 0.2 * s * irr }, env).flatMap(p => {
        const a = env.rnd() * TAU, d = 0.35 * s * (0.5 + irr * env.rnd())
        return [dot(p), dot({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d })]
      }),
  },

  // ── rings & blobs ──
  {
    id: 'rings-regular', label: 'Rings · regular', group: 'rings',
    make: (r, env, { s }) =>
      gridPoints(r, { spacing: 3 * s, stagger: true, rowSpacing: 2.6 * s }, env)
        .map(p => blob(p, { r: 0.9 * s, start: 0 }, env)),
  },
  {
    id: 'rings-hand', label: 'Rings · hand drawn', group: 'rings',
    make: (r, env, { s, irr }) =>
      gridPoints(r, { spacing: 3.2 * s, jitter: 0.3 * s * irr }, env)
        .map(p => blob(p, { r: 1 * s, irregular: 0.15 * irr, sweep: TAU * (1 + 0.12 * irr * env.rnd()), drift: 0.15 * irr }, env)),
  },
  {
    id: 'rings-scatter', label: 'Rings · scattered sizes', group: 'rings',
    make: (r, env, { s, irr }) =>
      poissonPoints(r, { minDist: 3 * s, pad: 2 * s }, env)
        .map(p => blob(p, { r: (0.5 + env.rnd() * 0.8) * s, irregular: 0.12 * irr, sweep: TAU * (1 + 0.1 * irr), drift: 0.1 * irr }, env)),
  },
  {
    id: 'blobs-filled', label: 'Blobs · filled', group: 'rings',
    make: (r, env, { s, irr, pen }) =>
      gridPoints(r, { spacing: 3.4 * s, stagger: true, rowSpacing: 3 * s, jitter: 0.35 * s * irr }, env)
        .flatMap(p => spiralBlob(p, { r: 0.8 * s, irregular: 0.25 * irr, freq: 1.6, pitch: pen }, env)),
  },
  {
    id: 'ovals-filled', label: 'Ovals · filled', group: 'rings',
    make: (r, env, { s, irr, pen }) =>
      gridPoints(r, { spacing: 3 * s, stagger: true, rowSpacing: 2.8 * s, jitter: 0.2 * s * irr }, env)
        .flatMap(p => spiralBlob(p, { rx: 0.45 * s, ry: 0.75 * s, angle: deg(20 + 15 * irr * (env.rnd() - 0.5)), irregular: 0.1 * irr, pitch: pen }, env)),
  },
  {
    id: 'arcs', label: 'Arcs · "n"', group: 'rings',
    make: (r, env, { s, irr }) =>
      gridPoints(r, { spacing: 3 * s, rowSpacing: 3 * s, stagger: true, jitter: 0.25 * s * irr }, env)
        .map(p => blob(p, { r: 0.9 * s, irregular: 0.12 * irr, start: Math.PI + 0.3 * irr * (env.rnd() - 0.5), sweep: Math.PI * (1 + 0.15 * irr * (env.rnd() - 0.5)) }, env)),
  },

  // ── halftone (diagonal ramp light → dark) ──
  {
    id: 'ht-circles', label: 'Halftone · circles', group: 'halftone',
    make: (r, env, { s }) => {
      const d = rampDensity(r)
      return htPoints(r, env, s, 0).filter(p => d(p.x, p.y) > 0.03)
        .map(p => blob(p, { r: 1.1 * s * Math.sqrt(d(p.x, p.y)), start: 0 }, env))
    },
  },
  {
    id: 'ht-blobs', label: 'Halftone · blobs', group: 'halftone',
    make: (r, env, { s, irr }) => {
      const d = rampDensity(r)
      return htPoints(r, env, s, irr).filter(p => d(p.x, p.y) > 0.03)
        .map(p => blob(p, { r: 1.2 * s * Math.sqrt(d(p.x, p.y)), irregular: 0.2 * irr, freq: 1.8 }, env))
    },
  },
  {
    id: 'ht-ellipses', label: 'Halftone · ellipses', group: 'halftone',
    make: (r, env, { s, irr }) => {
      const d = rampDensity(r)
      return htPoints(r, env, s, irr).filter(p => d(p.x, p.y) > 0.03).map(p => {
        const k = Math.sqrt(d(p.x, p.y))
        return blob(p, { rx: 1.4 * s * k, ry: 0.7 * s * k, angle: deg(45 + 12 * irr * (env.rnd() - 0.5)), irregular: 0.08 * irr }, env)
      })
    },
  },
  {
    id: 'ht-filled', label: 'Halftone · filled', group: 'halftone',
    make: (r, env, { s, irr, pen }) => {
      const d = rampDensity(r)
      return htPoints(r, env, s, irr).filter(p => d(p.x, p.y) > 0.05)
        .flatMap(p => spiralBlob(p, { r: 1.1 * s * Math.sqrt(d(p.x, p.y)), irregular: 0.15 * irr, pitch: pen }, env))
    },
  },
  {
    id: 'ht-concentric', label: 'Halftone · ring count', group: 'halftone',
    make: (r, env, { s, irr }) => {
      const d = rampDensity(r)
      return htPoints(r, env, s, irr, 2.6).flatMap(p => {
        const n = Math.round(d(p.x, p.y) * 4)
        return Array.from({ length: n }, (_, i) => blob(p, { r: (0.3 + i * 0.3) * s, irregular: 0.1 * irr, sweep: TAU * (1 + 0.08 * irr), drift: 0.1 * irr }, env))
      })
    },
  },
  {
    id: 'ht-stipple', label: 'Halftone · stipple', group: 'halftone',
    make: (r, env, { s }) => {
      const d = rampDensity(r)
      return poissonPoints(r, { minDist: 0.7 * s }, env).filter(p => env.rnd() < d(p.x, p.y) ** 1.3).map(dot)
    },
  },
  {
    id: 'ht-wave', label: 'Halftone · wave AM', group: 'halftone',
    make: (r, env, { s, irr }) => {
      const d = rampDensity(r)
      const am = ph => (sd, b) => {
        const k = d(b.x, b.y)
        const n = env.noise(b.x * 0.1 + ph, b.y * 0.1)
        return [0, Math.sin((sd / (0.9 * s)) * TAU) * 0.9 * s * k * (1 + 0.2 * irr * n)]
      }
      return hatch(r, { spacing: 1.8 * s, step: 0.1 * s, profile: am }, env)
    },
  },
  {
    id: 'ht-hatch', label: 'Halftone · tonal hatch', group: 'halftone',
    make: (r, env, { s, irr }) => {
      const d = rampDensity(r)
      const layer = (angle, thr) => gate(
        hatch(r, { angle: deg(angle), spacing: 1.4 * s, spacingJitter: 0.25 * irr, profile: ph => wobble({ amp: 0.25 * s * irr, ph }, env) }, env),
        (x, y) => d(x, y) + 0.08 * irr * env.noise(x * 0.3, y * 0.3) > thr,
      )
      return [...layer(45, 0.15), ...layer(-45, 0.4), ...layer(0, 0.65), ...layer(90, 0.85)]
    },
  },

  // ── hatching ──
  {
    id: 'hatch-ruled', label: 'Hatch · ruled', group: 'hatch',
    make: (r, env, { s }) => hatch(r, { spacing: 1.5 * s }, env),
  },
  {
    id: 'hatch-wobbly', label: 'Hatch · wobbly', group: 'hatch',
    make: (r, env, { s, irr }) =>
      hatch(r, { spacing: 2 * s, spacingJitter: 0.2 * irr, profile: ph => wobble({ amp: 0.35 * s * irr, freq: 0.06, ph }, env) }, env),
  },
  {
    id: 'hatch-inky', label: 'Hatch · inky bands', group: 'hatch',
    make: (r, env, { s, irr, pen }) =>
      hatch(r, { spacing: 3.2 * s, spacingJitter: 0.3 * irr, passes: Math.max(2, Math.round(1.2 * s / pen)), passGap: pen * 0.9, passJitter: 0.1 * irr, profile: ph => wobble({ amp: 0.4 * s * irr, freq: 0.05, ph }, env) }, env),
  },
  {
    id: 'hatch-vertical', label: 'Hatch · vertical, uneven', group: 'hatch',
    make: (r, env, { s, irr, pen }) =>
      hatch(r, { angle: deg(90), spacing: 2.6 * s, spacingJitter: 0.4 * irr, passes: 2, passGap: pen, passJitter: 0.15 * irr, profile: ph => combine(wobble({ amp: 0.4 * s * irr, freq: 0.04, ph }, env), wobble({ amp: 0.12 * s * irr, freq: 0.6, ph: ph + 7 }, env)) }, env),
  },
  {
    id: 'hatch-diagonal', label: 'Hatch · diagonal', group: 'hatch',
    make: (r, env, { s, irr }) =>
      hatch(r, { angle: deg(-45), spacing: 1.6 * s, spacingJitter: 0.25 * irr, profile: ph => wobble({ amp: 0.25 * s * irr, ph }, env) }, env),
  },
  {
    id: 'crosshatch', label: 'Crosshatch', group: 'hatch',
    make: (r, env, { s, irr }) => [45, -45].flatMap(a =>
      hatch(r, { angle: deg(a + 4 * irr * (env.rnd() - 0.5)), spacing: 1.8 * s, spacingJitter: 0.25 * irr, profile: ph => wobble({ amp: 0.25 * s * irr, ph }, env) }, env)),
  },
  {
    id: 'hatch-dashed', label: 'Hatch · dashed', group: 'hatch',
    make: (r, env, { s, irr }) =>
      hatch(r, { spacing: 2 * s, dash: { on: 2.2 * s, off: 0.8 * s, jitter: 0.5 * irr }, profile: ph => wobble({ amp: 0.2 * s * irr, ph }, env) }, env),
  },
  {
    id: 'brush-dashes', label: 'Brush dashes', group: 'hatch',
    make: (r, env, { s, irr, pen }) =>
      hatch(r, { spacing: 3 * s, passes: Math.max(2, Math.round(1 * s / pen)), passGap: pen * 0.9, passJitter: 0.1 * irr, dash: { on: 2.4 * s, off: 0.7 * s, jitter: 0.5 * irr }, profile: ph => wobble({ amp: 0.25 * s * irr, freq: 0.1, ph }, env) }, env),
  },

  // ── marks / ticks ──
  {
    id: 'ticks-diagonal', label: 'Ticks · diagonal', group: 'ticks',
    make: (r, env, { s, irr }) =>
      gridPoints(r, { spacing: 2.4 * s, rowSpacing: 2 * s, stagger: true, jitter: 0.3 * s * irr }, env)
        .map(p => tick(p, { len: 1.2 * s * (1 + 0.3 * irr * (env.rnd() - 0.5)), angle: deg(-60 + 15 * irr * (env.rnd() - 0.5)) })),
  },
  {
    id: 'ticks-curved', label: 'Ticks · curved', group: 'ticks',
    make: (r, env, { s, irr }) =>
      gridPoints(r, { spacing: 2 * s, rowSpacing: 2.2 * s, angle: deg(-25), jitter: 0.15 * s * irr }, env)
        .map(p => tick(p, { len: 1.6 * s, angle: deg(-70 + 10 * irr * (env.rnd() - 0.5)), bend: 0.12 + 0.08 * irr * env.rnd() })),
  },
  {
    id: 'ticks-vertical', label: 'Ticks · vertical scatter', group: 'ticks',
    make: (r, env, { s, irr }) =>
      poissonPoints(r, { minDist: 1.6 * s, pad: s }, env)
        .map(p => tick(p, { len: (1 + env.rnd() * 1.2) * s, angle: deg(90 + 10 * irr * (env.rnd() - 0.5)), bend: 0.05 * irr * (env.rnd() - 0.5) })),
  },
  {
    id: 'flecks', label: 'Flecks · random angle', group: 'ticks',
    make: (r, env, { s }) =>
      poissonPoints(r, { minDist: 1.5 * s, pad: s }, env)
        .map(p => tick(p, { len: 0.9 * s, angle: env.rnd() * Math.PI, bend: 0.1 * (env.rnd() - 0.5) })),
  },

  // ── waves & loops ──
  {
    id: 'waves', label: 'Waves', group: 'waves',
    make: (r, env, { s, irr }) =>
      hatch(r, { spacing: 2.4 * s, step: 0.15 * s, profile: ph => wave({ amp: 0.45 * s, wavelength: 3.2 * s, irr: 0.35 * irr, ph }, env) }, env),
  },
  {
    id: 'waves-choppy', label: 'Waves · choppy', group: 'waves',
    make: (r, env, { s, irr }) =>
      hatch(r, { spacing: 1.6 * s, step: 0.1 * s, profile: ph => combine(wave({ amp: 0.2 * s, wavelength: 0.9 * s, irr: 0.8 * irr, freq: 0.2, ph }, env), wobble({ amp: 0.3 * s * irr, ph }, env)) }, env),
  },
  {
    id: 'scallops', label: 'Scallops', group: 'waves',
    make: (r, env, { s, irr }) =>
      hatch(r, { spacing: 2.2 * s, step: 0.1 * s, profile: ph => combine(scallop({ amp: 0.6 * s, wavelength: 1.4 * s, irr: 0.4 * irr, ph }, env), wobble({ amp: 0.2 * s * irr, ph }, env)) }, env),
  },
  {
    id: 'loops', label: 'Loops · cursive', group: 'waves',
    make: (r, env, { s, irr }) =>
      hatch(r, { spacing: 2.4 * s, step: 0.08 * s, profile: ph => combine(loops({ r: 0.5 * s, wavelength: 1.3 * s, loop: 1.6, irr: 0.35 * irr, ph }, env), wobble({ amp: 0.2 * s * irr, ph }, env)) }, env),
  },
  {
    id: 'zigzag', label: 'Zigzag scribble', group: 'waves',
    make: (r, env, { s, irr }) =>
      hatch(r, { spacing: 2.8 * s, step: 0.08 * s, profile: ph => combine(zigzag({ amp: 0.8 * s, wavelength: 0.8 * s, irr: 0.5 * irr, ph }, env), wobble({ amp: 0.3 * s * irr, ph }, env)) }, env),
  },

  // ── fields ──
  {
    id: 'flow', label: 'Flow lines', group: 'fields',
    make: (r, env, { s }) =>
      flowLines(r, { seeds: poissonPoints(r, { minDist: 2.2 * s, pad: 3 * s }, env), length: 6 * s, freq: 0.05 / s }, env),
  },
]

export const PRESET_IDS = PRESETS.map(p => p.id)
export const presetById = id => PRESETS.find(p => p.id === id)
