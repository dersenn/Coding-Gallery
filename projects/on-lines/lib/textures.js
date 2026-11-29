// ─── Plotter textures ────────────────────────────────────────────────────────
// Pure geometry for pen-plotter textures. No DOM, no framework imports, so
// this file can be lifted into ~/lib (or anywhere else) unchanged.
//
// Conventions
// - Units are whatever the caller uses (mm on our print sheets).
// - Points are plain { x, y }. Output is always polylines: Array<Array<{x,y}>>.
//   Closed shapes repeat their first point. A "dot" is a ~0 length polyline
//   (pen down / pen up).
// - Randomness comes in through `env`, the caller owns determinism:
//     env.rnd()       → [0, 1)   seeded random
//     env.noise(x, y) → [-1, 1]  seeded 2D noise (e.g. simplex)
//     env.frame       → optional rect; textures run continuously across it (see 1.)
// - A rect is { x, y, w, h }.
//
// Layers
//   1. distributions  → points           (gridPoints, poissonPoints)
//   2. marks          → polylines at a point (dot, blob, spiralBlob, tick)
//   3. strokes        → polylines along a line (along + profiles)
//   4. fields         → polylines over a rect (hatch, flowLines)
//   5. post           → clip, dashes, gate

export const TAU = Math.PI * 2

const P = (x, y) => ({ x, y })
const lerpP = (a, b, t) => P(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
const clamp01 = t => Math.max(0, Math.min(1, t))
/** symmetric random in [-1, 1], bell-ish (sum of 3 uniforms) */
const bell = rnd => (rnd() + rnd() + rnd() - 1.5) / 1.5
/** value ± fraction, never below `min` */
const vary = (rnd, value, jitter, min = 0.05) => Math.max(min, value * (1 + (rnd() * 2 - 1) * jitter))

export const rectInset = (r, d) => ({ x: r.x + d, y: r.y + d, w: r.w - 2 * d, h: r.h - 2 * d })
export const rectCenter = r => P(r.x + r.w / 2, r.y + r.h / 2)

/** Diagonal density ramp over a rect, 0 at top-left → 1 at bottom-right. */
export const rampDensity = r => (x, y) => clamp01(((x - r.x) / r.w + (y - r.y) / r.h) / 2)


// ─── 1. Distributions ────────────────────────────────────────────────────────

/** Is p inside r grown by `pad`? */
const inside = (p, r, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad

// Continuous textures across rects: pass `env.frame` (e.g. the page rect).
// Distributions are then laid out over the frame and each rect only gets
// the points whose centre falls inside it (no pad, no duplicates), so
// neighbouring rects with the same texture continue each other seamlessly.
// Without a frame every rect is its own little world (Texture Sheet).

/**
 * Lattice of points covering `r` (+ `pad`), optionally staggered (hex rows),
 * rotated around the rect centre (or the frame centre) and jittered (± `jitter`, in units).
 */
export function gridPoints(r, { spacing, rowSpacing = spacing, stagger = false, angle = 0, jitter = 0, pad = spacing }, { rnd, frame }) {
  const c = rectCenter(frame ?? r)
  const reach = frame ? 0 : pad
  const cos = Math.cos(angle), sin = Math.sin(angle)

  // rect corners in lattice coords → index range to walk
  const corners = [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].map(([x, y]) => {
    const dx = x - c.x, dy = y - c.y
    return { u: dx * cos + dy * sin, v: -dx * sin + dy * cos }
  })
  const us = corners.map(p => p.u), vs = corners.map(p => p.v)
  const i0 = Math.floor((Math.min(...us) - reach) / spacing) - 1, i1 = Math.ceil((Math.max(...us) + reach) / spacing) + 1
  const j0 = Math.floor((Math.min(...vs) - reach) / rowSpacing) - 1, j1 = Math.ceil((Math.max(...vs) + reach) / rowSpacing) + 1

  const out = []
  for (let j = j0; j <= j1; j++) {
    const shift = stagger && j % 2 ? spacing / 2 : 0
    for (let i = i0; i <= i1; i++) {
      const lx = i * spacing + shift + bell(rnd) * jitter
      const ly = j * rowSpacing + bell(rnd) * jitter
      const p = P(c.x + lx * cos - ly * sin, c.y + lx * sin + ly * cos)
      if (inside(p, r, reach)) out.push(p)
    }
  }
  return out
}

/** Bridson over the rect x0, y0, w, h. */
function bridson(x0, y0, w, h, minDist, tries, rnd) {
  const cell = minDist / Math.SQRT2
  const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell)
  const grid = new Array(gw * gh).fill(null)
  const out = [], active = []
  const put = p => {
    out.push(p); active.push(p)
    grid[Math.floor((p.y - y0) / cell) * gw + Math.floor((p.x - x0) / cell)] = p
  }
  const fits = p => {
    if (p.x < x0 || p.x >= x0 + w || p.y < y0 || p.y >= y0 + h) return false
    const gx = Math.floor((p.x - x0) / cell), gy = Math.floor((p.y - y0) / cell)
    for (let y = Math.max(0, gy - 2); y <= Math.min(gh - 1, gy + 2); y++) {
      for (let x = Math.max(0, gx - 2); x <= Math.min(gw - 1, gx + 2); x++) {
        const q = grid[y * gw + x]
        if (q && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < minDist * minDist) return false
      }
    }
    return true
  }
  put(P(x0 + rnd() * w, y0 + rnd() * h))
  while (active.length) {
    const i = Math.floor(rnd() * active.length)
    const a = active[i]
    let found = false
    for (let k = 0; k < tries; k++) {
      const ang = rnd() * TAU, d = minDist * (1 + rnd())
      const p = P(a.x + Math.cos(ang) * d, a.y + Math.sin(ang) * d)
      if (fits(p)) { put(p); found = true; break }
    }
    if (!found) active.splice(i, 1)
  }
  return out
}

// frame → (minDist, tries) → points; a new frame object per draw starts fresh
const poissonCache = new WeakMap()

/** Poisson-disc scatter (Bridson). Even but organic spacing. With a frame: one scatter over the frame, shared. */
export function poissonPoints(r, { minDist, tries = 20, pad = 0 }, { rnd, frame }) {
  if (!frame) return bridson(r.x - pad, r.y - pad, r.w + 2 * pad, r.h + 2 * pad, minDist, tries, rnd)

  if (!poissonCache.has(frame)) poissonCache.set(frame, new Map())
  const cache = poissonCache.get(frame)
  const key = `${minDist}|${tries}`
  if (!cache.has(key)) cache.set(key, bridson(frame.x, frame.y, frame.w, frame.h, minDist, tries, rnd))
  return cache.get(key).filter(p => inside(p, r))
}


// ─── 2. Marks (at a point) ───────────────────────────────────────────────────

/**
 * Dot as a tiny closed circle. Zero-length "pen taps" get filtered out by
 * most plotter tools (min segment length), so a dot needs real geometry.
 * With r ≈ pen / 2 the mark comes out ~2 × pen wide.
 */
export function dot(p, { r = 0.15, segments = 8 } = {}) {
  return Array.from({ length: segments + 1 }, (_, i) => {
    const a = (i / segments) * TAU
    return P(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r)
  })
}

/**
 * Circle / ellipse / arc with a hand-drawn radius wobble.
 * - irregular: radius modulation (0 = perfect, 0.3 = lumpy)
 * - freq: lumps per turn-ish (noise sampled on a circle, so it closes seamlessly)
 * - sweep: TAU = full shape; < TAU an open arc; > TAU overshoots like a drawn ring
 * - drift: radius change from start to end of the sweep (rings that don't meet)
 * - start: start angle (default random)
 */
export function blob(c, opts, { rnd, noise }) {
  const { r, rx = r, ry = r, angle = 0, irregular = 0, freq = 1.2, sweep = TAU, drift = 0, start = rnd() * TAU, step = 0.3 } = opts
  const ph = rnd() * 100
  const n = Math.max(8, Math.ceil((sweep * Math.max(rx, ry)) / step))
  const cos = Math.cos(angle), sin = Math.sin(angle)
  const pts = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const th = start + t * sweep
    const k = (1 + irregular * noise(Math.cos(th) * freq + ph, Math.sin(th) * freq - ph)) * (1 + drift * (t - 0.5))
    const lx = Math.cos(th) * rx * k, ly = Math.sin(th) * ry * k
    pts.push(P(c.x + lx * cos - ly * sin, c.y + lx * sin + ly * cos))
  }
  if (sweep === TAU && drift === 0) pts[n] = pts[0]
  return pts
}

/**
 * Filled blob for a pen: a spiral from the centre out, with `pitch` ≈ pen
 * width, plus the outline. Same shape options as blob().
 */
export function spiralBlob(c, opts, env) {
  const { r, rx = r, ry = r, angle = 0, irregular = 0, freq = 1.2, pitch = 0.3 } = opts
  const ph = env.rnd() * 100
  const shape = th => 1 + irregular * env.noise(Math.cos(th) * freq + ph, Math.sin(th) * freq - ph)
  const turns = Math.max(1, Math.max(rx, ry) / pitch)
  const n = Math.ceil(turns * 24)
  const cos = Math.cos(angle), sin = Math.sin(angle)
  const start = env.rnd() * TAU
  const spiral = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const th = start + t * turns * TAU
    const k = shape(th) * t
    const lx = Math.cos(th) * rx * k, ly = Math.sin(th) * ry * k
    spiral.push(P(c.x + lx * cos - ly * sin, c.y + lx * sin + ly * cos))
  }
  // outline closes the edge; sampled with the same shape function
  const outline = []
  const m = Math.max(12, Math.ceil(TAU * Math.max(rx, ry) / 0.3))
  for (let i = 0; i <= m; i++) {
    const th = start + (i / m) * TAU
    const k = shape(th)
    const lx = Math.cos(th) * rx * k, ly = Math.sin(th) * ry * k
    outline.push(P(c.x + lx * cos - ly * sin, c.y + lx * sin + ly * cos))
  }
  return [spiral, outline]
}

/** Short stroke centred on p, optionally bent (bend = sagitta / length). */
export function tick(p, { len, angle = 0, bend = 0, step = 0.3 }) {
  const ux = Math.cos(angle), uy = Math.sin(angle)
  const n = Math.max(1, Math.ceil(len / step))
  const pts = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const s = (t - 0.5) * len
    const off = bend * len * 4 * t * (1 - t) // parabola, peak = bend * len
    pts.push(P(p.x + ux * s - uy * off, p.y + uy * s + ux * off))
  }
  return pts
}


// ─── 3. Strokes (along a line) ───────────────────────────────────────────────

/**
 * Sample a → b every `step`; `profile(s, base, len)` returns [du, dv]:
 * displacement along / perpendicular to the line at arc length s.
 */
export function along(a, b, step, profile) {
  const dx = b.x - a.x, dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  const ux = dx / len, uy = dy / len, nx = -uy, ny = ux
  const n = Math.max(1, Math.ceil(len / step))
  const pts = []
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * len
    const base = P(a.x + ux * s, a.y + uy * s)
    const [du, dv] = profile ? profile(s, base, len) : [0, 0]
    pts.push(P(base.x + ux * du + nx * dv, base.y + uy * du + ny * dv))
  }
  return pts
}

// Profiles — factories returning (s, base, len) → [du, dv].
// `ph` decorrelates strokes that would otherwise sample the same noise.

/** Hand wobble: low-frequency noise offset. */
export const wobble = ({ amp, freq = 0.08, ph = 0 }, { noise }) =>
  (s, b) => [0, noise(b.x * freq + ph, b.y * freq - ph) * amp]

/** Sine wave, amplitude/wavelength modulated by noise (irr 0 = clean sine). */
export const wave = ({ amp, wavelength, irr = 0, freq = 0.05, ph = 0 }, { noise }) =>
  (s, b) => {
    const n = noise(b.x * freq + ph, b.y * freq - ph)
    const a = amp * (1 + irr * n)
    const phase = (s / wavelength) * TAU + irr * 2 * noise(b.y * freq - ph, b.x * freq + ph)
    return [0, Math.sin(phase) * a]
  }

/** Scallops (|sin|): chains of little arcs, "uuuu". */
export const scallop = ({ amp, wavelength, irr = 0, freq = 0.05, ph = 0 }, { noise }) =>
  (s, b) => {
    const n = noise(b.x * freq + ph, b.y * freq - ph)
    return [0, -Math.abs(Math.sin((s / wavelength) * Math.PI)) * amp * (1 + irr * n)]
  }

/** Cursive loops (trochoid). loop > 1 makes the loops cross over. */
export const loops = ({ r, wavelength, loop = 1.6, irr = 0, freq = 0.05, ph = 0 }, { noise }) =>
  (s, b) => {
    const n = noise(b.x * freq + ph, b.y * freq - ph)
    const th = (s / wavelength) * TAU
    const rr = r * (1 + irr * n)
    return [-Math.sin(th) * rr * loop, -Math.cos(th) * rr + rr]
  }

/** Zigzag (triangle wave) with noisy amplitude — scribble. */
export const zigzag = ({ amp, wavelength, irr = 0, freq = 0.15, ph = 0 }, { noise }) =>
  (s, b) => {
    const t = (s / wavelength) % 1
    const tri = 4 * Math.abs(t - 0.5) - 1
    return [0, tri * amp * (1 + irr * noise(b.x * freq + ph, b.y * freq - ph))]
  }

/** Sum of profiles. */
export const combine = (...profiles) => (s, b, len) =>
  profiles.reduce((acc, p) => { const [u, v] = p(s, b, len); return [acc[0] + u, acc[1] + v] }, [0, 0])


// ─── 4. Fields (over a rect) ─────────────────────────────────────────────────

/**
 * Parallel strokes across `r` at `angle`, clipped to `r`.
 * - spacingJitter: fraction of spacing varied per line
 * - profile(ph): factory → profile for each stroke (ph is a per-line phase)
 * - passes / passGap: repeat each line slightly offset (inky, thicker line)
 * - dash: { on, off, jitter } breaks lines into dashes
 * - minLength: drop clipped stubs shorter than this (default 0.4 × spacing)
 */
export function hatch(r, opts, env) {
  const { angle = 0, spacing, spacingJitter = 0, profile = null, step = 0.4, passes = 1, passGap = 0.25, passJitter = 0, dash = null, minLength = spacing * 0.4 } = opts
  const { rnd } = env
  const c = rectCenter(r)
  const R = Math.hypot(r.w, r.h) / 2 + spacing
  const ux = Math.cos(angle), uy = Math.sin(angle), nx = -uy, ny = ux
  const lines = []
  for (let o = -R + rnd() * spacing; o <= R; o += vary(rnd, spacing, spacingJitter)) {
    for (let k = 0; k < passes; k++) {
      const off = o + k * passGap + bell(rnd) * passJitter
      const a = P(c.x + nx * off - ux * R, c.y + ny * off - uy * R)
      const b = P(c.x + nx * off + ux * R, c.y + ny * off + uy * R)
      const pts = along(a, b, step, profile ? profile(rnd() * 100) : null)
      if (dash) lines.push(...dashes(pts, dash, env))
      else lines.push(pts)
    }
  }
  return clip(lines, r).filter(pts => polylineLength(pts) >= minLength)
}

/** Streamlines through a noise angle field, one per seed point. */
export function flowLines(r, { seeds, step = 0.4, length, freq = 0.04, turn = Math.PI }, { noise }) {
  const n = Math.ceil(length / step)
  return clip(seeds.map(p0 => {
    const pts = [p0]
    let p = p0
    for (let i = 0; i < n; i++) {
      const a = noise(p.x * freq, p.y * freq) * turn
      p = P(p.x + Math.cos(a) * step, p.y + Math.sin(a) * step)
      pts.push(p)
    }
    return pts
  }), r)
}


// ─── 5. Post ─────────────────────────────────────────────────────────────────

function clipSegment(a, b, r) {
  let t0 = 0, t1 = 1
  const dx = b.x - a.x, dy = b.y - a.y
  const p = [-dx, dx, -dy, dy]
  const q = [a.x - r.x, r.x + r.w - a.x, a.y - r.y, r.y + r.h - a.y]
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return null; continue }
    const t = q[i] / p[i]
    if (p[i] < 0) { if (t > t1) return null; if (t > t0) t0 = t }
    else { if (t < t0) return null; if (t < t1) t1 = t }
  }
  return [t0, t1]
}

/** Clip one polyline to an axis-aligned rect → runs inside it. */
export function clipPolyline(pts, r) {
  const runs = []
  let run = null
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1]
    const t = clipSegment(a, b, r)
    if (!t) { run = null; continue }
    if (!run || t[0] > 0) { run = [lerpP(a, b, t[0])]; runs.push(run) }
    run.push(lerpP(a, b, t[1]))
    if (t[1] < 1) run = null
  }
  return runs
}

export const polylineLength = pts => {
  let l = 0
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  return l
}

export const clip = (polylines, r) => polylines.flatMap(p => clipPolyline(p, r))

/** Break a polyline into dashes of length on ± jitter, gaps off ± jitter. */
export function dashes(pts, { on, off, jitter = 0 }, { rnd }) {
  const out = []
  let drawing = rnd() < on / (on + off)
  let left = (drawing ? on : off) * rnd()
  let cur = drawing ? [pts[0]] : null
  for (let i = 0; i < pts.length - 1; i++) {
    let a = pts[i]
    const b = pts[i + 1]
    let seg = Math.hypot(b.x - a.x, b.y - a.y)
    while (seg > left) {
      const p = lerpP(a, b, left / seg)
      if (drawing) { cur.push(p); out.push(cur); cur = null } else cur = [p]
      drawing = !drawing
      seg -= left
      a = p
      left = vary(rnd, drawing ? on : off, jitter)
    }
    left -= seg
    if (drawing) cur.push(b)
  }
  if (drawing && cur?.length > 1) out.push(cur)
  return out
}

/** Keep only the parts of polylines where test(midpoint of segment) is true. */
export function gate(polylines, test) {
  const out = []
  for (const pts of polylines) {
    let run = null
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1]
      if (test((a.x + b.x) / 2, (a.y + b.y) / 2)) {
        if (!run) { run = [a]; out.push(run) }
        run.push(b)
      } else run = null
    }
  }
  return out
}

/** Polylines → one SVG path `d` string (M/L subpaths). */
export const toPathData = (polylines, digits = 3) =>
  polylines.map(pts => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(digits)} ${p.y.toFixed(digits)}`).join('')).join(' ')
