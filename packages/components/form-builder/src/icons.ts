import { html, svg, type TemplateResult } from 'lit'

const PATHS = {
  'short-text': 'M4 7V5h16v2M12 5v14M9 19h6',
  'long-text': 'M4 6h16M4 10h16M4 14h16M4 18h10',
  email: 'M3 6h18v12H3zM3 7l9 6 9-6',
  number: 'M5 9h14M5 15h14M10 4L8 20M16 4l-2 16',
  date: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  'single-choice': 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 12h.01',
  'multiple-choice': 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 12l3 3 5-6',
  'yes-no': 'M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7zM8 12h.01',
  heading: 'M6 5v14M18 5v14M6 12h12',
  code: 'M8 8l-4 4 4 4M16 8l4 4-4 4',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  plus: 'M12 5v14M5 12h14',
  remove: 'M6 6l12 12M18 6L6 18',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  chevron: 'M6 9l6 6 6-6',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  warning: 'M12 4l9 16H3zM12 10v4M12 17v.01',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
} as const

export type IconName = keyof typeof PATHS

export const hasIcon = (name: string): name is IconName => Object.keys(PATHS).includes(name)

export function icon(name: IconName, slot?: string): TemplateResult {
  return html`<svg
    class="icon"
    slot=${slot ?? ''}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d=${PATHS[name]}></path>
  </svg>`
}

export const moreIcon = html`<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
  ${[5, 12, 19].map((x) => svg`<circle cx=${x} cy="12" r="1.5"></circle>`)}
</svg>`

export const gripIcon = html`<svg class="icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
  ${[4, 8, 12].flatMap((y) => [6, 10].map((x) => svg`<circle cx=${x} cy=${y} r="1.25"></circle>`))}
</svg>`
