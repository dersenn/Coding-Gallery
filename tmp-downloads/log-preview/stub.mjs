import { createNoise2D, createNoise3D } from '../../node_modules/simplex-noise/dist/esm/simplex-noise.js'
let a = 12345
const rnd = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const n2 = createNoise2D(rnd), n3 = createNoise3D(rnd)
export const shortcuts = () => ({ lerp: (a, b, t) => a + (b - a) * t, rnd, simplex2: n2, simplex3: n3 })
