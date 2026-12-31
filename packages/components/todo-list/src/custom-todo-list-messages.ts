import { defineMessages } from '@c2n/core/localize.js'

// The list icons' keys, as in `todoListIcons` (repeated here: the component imports this file).
type ListIcon =
  | 'work'
  | 'personal'
  | 'groceries'
  | 'shopping'
  | 'home'
  | 'chores'
  | 'health'
  | 'fitness'
  | 'travel'
  | 'study'
  | 'reading'
  | 'ideas'
  | 'projects'
  | 'finance'
  | 'family'
  | 'events'
  | 'meals'
  | 'errands'
  | 'schedule'
  | 'goals'

/** The name at a 1-based position of a list of default names, or `''` past its end. */
const at = (names: readonly string[]) => (position: number) => names[position - 1] ?? ''

const enListIcons: Record<ListIcon, string> = {
  work: 'Work',
  personal: 'Personal',
  groceries: 'Groceries',
  shopping: 'Shopping',
  home: 'Home',
  chores: 'Chores',
  health: 'Health',
  fitness: 'Fitness',
  travel: 'Travel',
  study: 'Study',
  reading: 'Reading',
  ideas: 'Ideas',
  projects: 'Projects',
  finance: 'Finance',
  family: 'Family',
  events: 'Events',
  meals: 'Meals',
  errands: 'Errands',
  schedule: 'Schedule',
  goals: 'Goals',
}

const en = {
  customizeLook: 'Customize look',
  customizeList: 'Customize the list',
  reset: 'Reset',
  panelHint: 'Applies to the whole list. Style one task from its ⋯ menu, or click its icon.',
  icon: 'Icon',
  listIconDialog: 'Icon of the list',
  empty: 'Empty',
  automatic: 'Automatic',
  fromHeading: (name: string) => `${name} · from the heading`,
  listIcon: (name: ListIcon) => enListIcons[name] ?? name,
  default: 'Default',
  background: 'Background',
  backgroundN: (position: number) => `Background ${position}`,
  palette: 'Palette',
  paletteN: (position: number) => `Palette ${position}`,
  fromTheme: 'From the theme',
  doneMark: 'Done mark',
  tick: 'Tick',
  cross: 'Cross',
  density: 'Density',
  cozy: 'Cozy',
  compact: 'Compact',
  progress: 'Progress',
  progressRing: 'Ring',
  progressBar: 'Bar',
  progressHero: 'Hero',
  progressNone: 'None',
  closePanel: 'Close',
  // The default colours, by position
  defaultBackground: at(['Paper', 'Mint', 'Sky', 'Blush', 'Sand', 'Night']),
  defaultPalette: at(['Classic', 'Soft', 'Earth', 'Ocean']),
}

/** The customize panel's text in English, next to `todoListMessages`, which holds the rest of the list's. */
export const customTodoListMessages = defineMessages('custom-todo-list', en)
