import { svg } from 'lit'

export const EDIT_ICONS = {
  add: svg`<path d="M8 3v10M3 8h10"></path>`,
  rename: svg`<path d="M10.5 2.5l3 3-8 8H2.5v-3z"></path><path d="M9 4l3 3"></path>`,
  rowUp: svg`<path d="M8 13V3M4 7l4-4 4 4"></path>`,
  rowDown: svg`<path d="M8 3v10M4 9l4 4 4-4"></path>`,
  remove: svg`<path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.8 7v4M9.2 7v4"></path>`,
}
