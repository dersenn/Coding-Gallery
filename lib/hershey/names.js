// Font file names only — cheap to import (e.g. in project.config.ts for a
// select control). The lazy glob creates loaders but never loads them here.
const files = import.meta.glob('./fonts/*.svg', { query: '?raw', import: 'default' })

export const FONT_NAMES = Object.keys(files).map(path => path.slice(path.lastIndexOf('/') + 1, -'.svg'.length))

/** 'EMSReadabilityItalic' → 'EMS Readability Italic', 'HersheySans1' → 'Hershey Sans 1' */
export const fontLabel = name => name
  .replace(/^EMS/, 'EMS ')
  .replace(/([a-z])([A-Z\d])/g, '$1 $2')
