// All bundled fonts, by file name (e.g. 'EMSReadability').
// Importing this pulls every font file (~2.7 MB raw) into the sketch's chunk —
// fine for a specimen or a font picker. For a single font, import the file
// directly with ?raw instead (see index.js).
import { parseFont } from './index.js'

const files = import.meta.glob('./fonts/*.svg', { query: '?raw', import: 'default', eager: true })

const RAW = Object.fromEntries(Object.entries(files).map(([path, raw]) => [path.slice(path.lastIndexOf('/') + 1, -'.svg'.length), raw]))
const cache = new Map()

/** Parsed font by file name, parsed once and cached. */
export function font(name) {
  if (!cache.has(name)) {
    if (!RAW[name]) throw new Error(`hershey: no font '${name}'`)
    cache.set(name, parseFont(RAW[name]))
  }
  return cache.get(name)
}
