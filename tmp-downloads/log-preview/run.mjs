import { draw } from './sketch.mjs'
import { writeFileSync } from 'fs'
const kids = []
const mk = () => { const el = { attrs: {}, children: [], setAttribute(k, v) { this.attrs[k] = v }, append(c) { this.children.push(c) } }; return el }
globalThis.document = { createElementNS: () => mk() }
const stage = mk(); stage.style = {}
const svg = { stage, print: { mm: x => x, trimWidth: 148, trimHeight: 210, margin: { top: 12, right: 12, bottom: 18, left: 12 } },
  path: (d, f, s, w) => ({ d, s, w }), drawTrimBox() {} }
const c = { diameterMm: 90, heightMm: 60, view: 35, barkMm: 3, showTrim: false, rings: 45, growth: 0.5, ecc: 0.25, wobble: 0.4, wobbleScale: 0.04, drift: 0.03, ringPenMm: 0.3, bandMm: 1.2, jitterMm: 0.5, jitterScale: 0.15, gaps: 0.35, gapScaleX: 0.4, gapScaleY: 0.03, barkPenMm: 0.3, ...JSON.parse(process.argv[2] || '{}') }
draw({ svg, theme: { white: '#fff', black: '#000' }, utils: {}, controls: c })
const body = stage.children.map(g => `<g id="${g.attrs.id}" fill="none" stroke-linecap="round">` + g.children.map(p => `<path d="${p.d}" stroke="#000" stroke-width="${p.w}"/>`).join('') + '</g>').join('')
writeFileSync(process.argv[3] || 'out.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 148 210" width="1480" height="2100"><rect width="148" height="210" fill="#fff"/>${body}</svg>`)
